import type { ExchangeRates, MarketCategory, MarketItem } from '../config/types.js';
import { fetchJson } from './httpClient.js';

export interface PoeNinjaLeague {
  id: string;
  name: string;
}

interface PoeNinjaExchangeOverview {
  core?: {
    rates?: {
      exalted?: number;
      chaos?: number;
    };
  };
  lines?: Array<{
    id: string;
    primaryValue: number;
    volumePrimaryValue?: number;
    sparkline?: {
      totalChange?: number;
      data?: Array<number | null>;
    };
  }>;
  items?: Array<{
    id: string;
    name: string;
    image?: string;
    category?: string;
    detailsId?: string;
  }>;
}

const EXCHANGE_TYPE_MAP: Array<{ apiType: string; category: MarketCategory; itemKind: MarketItem['itemKind'] }> = [
  { apiType: 'Currency', category: 'currency', itemKind: 'currency' },
  { apiType: 'Fragments', category: 'fragments', itemKind: 'fragment' },
  { apiType: 'Essences', category: 'essences', itemKind: 'currency' },
  { apiType: 'Runes', category: 'runes', itemKind: 'currency' },
  { apiType: 'SoulCores', category: 'soul_cores', itemKind: 'currency' },
  { apiType: 'UncutGems', category: 'uncut_gems', itemKind: 'gem' },
  { apiType: 'LineageSupportGems', category: 'lineage_gems', itemKind: 'gem' },
  { apiType: 'Forgemarks', category: 'other', itemKind: 'currency' },
  { apiType: 'Verisium', category: 'other', itemKind: 'currency' },
  { apiType: 'Idols', category: 'idols', itemKind: 'currency' },
  { apiType: 'Breach', category: 'breach', itemKind: 'currency' },
  { apiType: 'Expedition', category: 'expedition', itemKind: 'currency' },
  { apiType: 'Delirium', category: 'delirium', itemKind: 'currency' },
  { apiType: 'Ritual', category: 'ritual', itemKind: 'currency' },
  { apiType: 'Abyss', category: 'abyss', itemKind: 'currency' }
];

export function parseUncutGemName(name: string): { baseType: string; gemLevel?: number } {
  const match = /^(Uncut (?:Skill|Support|Spirit) Gem)\s*\(Level\s+(\d+)\)$/i.exec(name.trim());
  if (!match) {
    return { baseType: name.trim() };
  }
  return {
    baseType: match[1],
    gemLevel: Number.parseInt(match[2], 10)
  };
}

export function normalizeNinjaOverview(
  data: PoeNinjaExchangeOverview,
  category: MarketCategory,
  rawCategory: string,
  itemKind: MarketItem['itemKind'],
  rates: ExchangeRates
): MarketItem[] {
  const itemById = new Map((data.items ?? []).map((item) => [item.id, item]));
  const result: MarketItem[] = [];

  for (const line of data.lines ?? []) {
    const meta = itemById.get(line.id);
    if (!meta?.name || typeof line.primaryValue !== 'number') {
      continue;
    }

    const divineValue = line.primaryValue;
    const exaltedValue = divineValue * rates.divineInExalted;
    const chaosValue = divineValue * rates.divineInChaos;
    const parsedGem = category === 'uncut_gems' ? parseUncutGemName(meta.name) : { baseType: meta.name };
    const sparkline = (line.sparkline?.data ?? []).filter((n): n is number => typeof n === 'number');

    result.push({
      id: `ninja:${category}:${line.id}`,
      name: meta.name,
      baseType: parsedGem.baseType,
      category,
      rawCategory,
      itemKind,
      exaltedValue,
      divineValue,
      chaosValue,
      volume: typeof line.volumePrimaryValue === 'number' ? line.volumePrimaryValue : null,
      change7d: typeof line.sparkline?.totalChange === 'number' ? line.sparkline.totalChange : null,
      sparkline,
      iconUrl: meta.image ?? null,
      source: 'poe.ninja',
      gemLevel: parsedGem.gemLevel
    });
  }

  return result;
}

export async function fetchPoeNinjaLeagues(): Promise<PoeNinjaLeague[]> {
  return fetchJson<PoeNinjaLeague[]>('https://poe.ninja/poe2/api/economy/leagues');
}

export async function fetchPoeNinjaMarket(league: string): Promise<{
  rates: ExchangeRates | null;
  items: MarketItem[];
  warnings: string[];
}> {
  const warnings: string[] = [];
  const encodedLeague = encodeURIComponent(league);

  let rates: ExchangeRates | null = null;
  const items: MarketItem[] = [];

  const currencyOverview = await fetchJson<PoeNinjaExchangeOverview>(
    `https://poe.ninja/poe2/api/economy/exchange/current/overview?league=${encodedLeague}&type=Currency`
  );

  const divInEx = currencyOverview.core?.rates?.exalted;
  const divInChaos = currencyOverview.core?.rates?.chaos;

  if (typeof divInEx === 'number' && divInEx > 0) {
    const chaosVal = typeof divInChaos === 'number' && divInChaos > 0 ? divInChaos : divInEx / 6;
    rates = {
      divineInExalted: divInEx,
      divineInChaos: chaosVal,
      chaosInExalted: divInEx / chaosVal
    };
  }

  const effectiveRates: ExchangeRates = rates ?? {
    divineInExalted: 160,
    divineInChaos: 26,
    chaosInExalted: 160 / 26
  };

  items.push(
    ...normalizeNinjaOverview(currencyOverview, 'currency', 'Currency', 'currency', effectiveRates)
  );

  const restCategories = EXCHANGE_TYPE_MAP.filter((entry) => entry.apiType !== 'Currency');
  const responses = await Promise.allSettled(
    restCategories.map(async (entry) => {
      const overview = await fetchJson<PoeNinjaExchangeOverview>(
        `https://poe.ninja/poe2/api/economy/exchange/current/overview?league=${encodedLeague}&type=${encodeURIComponent(entry.apiType)}`
      );
      return { entry, overview };
    })
  );

  for (const res of responses) {
    if (res.status === 'fulfilled') {
      items.push(
        ...normalizeNinjaOverview(
          res.value.overview,
          res.value.entry.category,
          res.value.entry.apiType,
          res.value.entry.itemKind,
          effectiveRates
        )
      );
    } else {
      warnings.push(`poe.ninja category failed: ${String(res.reason)}`);
    }
  }

  return { rates, items, warnings };
}
