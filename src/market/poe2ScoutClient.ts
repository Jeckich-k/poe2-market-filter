import type { ExchangeRates, MarketCategory, MarketItem } from '../config/types.js';
import { fetchJson } from './httpClient.js';

export interface Poe2ScoutLeague {
  Value: string;
  ShortName: string;
  IsCurrent: boolean;
  DivinePrice?: number;
  ChaosDivinePrice?: number;
}

interface Poe2ScoutReferenceCurrency {
  ApiId: string;
  Text: string;
  RelativePrice: number;
}

interface Poe2ScoutCategoryResponse {
  UniqueCategories?: Array<{ ApiId: string; Label: string }>;
  CurrencyCategories?: Array<{ ApiId: string; Label: string }>;
}

interface Poe2ScoutPaginatedResponse<T> {
  CurrentPage: number;
  Pages: number;
  Total: number;
  Items: T[];
}

interface Poe2ScoutItemRaw {
  ItemId: number;
  CategoryApiId: string;
  Text: string;
  Name: string | null;
  Type: string | null;
  ApiId?: string | null;
  BaseItemTypeId?: string | null;
  CurrentPrice: number | null;
  CurrentQuantity?: number | null;
  IconUrl: string | null;
  IsChanceable?: boolean;
  PriceLogs?: Array<{ Price?: number; Quantity?: number } | null>;
}

const DEFAULT_UNIQUE_CATEGORIES = [
  'accessory',
  'armour',
  'flask',
  'jewel',
  'map',
  'weapon',
  'sanctum'
];

const UNIQUE_CATEGORIES = new Set(DEFAULT_UNIQUE_CATEGORIES);

const CATEGORY_MAP: Record<string, { category: MarketCategory; itemKind: MarketItem['itemKind'] }> = {
  currency: { category: 'currency', itemKind: 'currency' },
  fragments: { category: 'fragments', itemKind: 'fragment' },
  runes: { category: 'runes', itemKind: 'currency' },
  essences: { category: 'essences', itemKind: 'currency' },
  ultimatum: { category: 'soul_cores', itemKind: 'currency' },
  expedition: { category: 'expedition', itemKind: 'currency' },
  ritual: { category: 'ritual', itemKind: 'currency' },
  vaultkeys: { category: 'fragments', itemKind: 'fragment' },
  breach: { category: 'breach', itemKind: 'currency' },
  abyss: { category: 'abyss', itemKind: 'currency' },
  uncutgems: { category: 'uncut_gems', itemKind: 'gem' },
  lineagesupportgems: { category: 'lineage_gems', itemKind: 'gem' },
  delirium: { category: 'delirium', itemKind: 'currency' },
  incursion: { category: 'other', itemKind: 'currency' },
  idol: { category: 'idols', itemKind: 'currency' },
  verisium: { category: 'other', itemKind: 'currency' },
  vaal: { category: 'other', itemKind: 'currency' }
};

export async function fetchPoe2ScoutLeagues(): Promise<Poe2ScoutLeague[]> {
  return fetchJson<Poe2ScoutLeague[]>('https://api.poe2scout.com/poe2/Leagues');
}

export async function fetchPoe2ScoutRates(league: string): Promise<ExchangeRates | null> {
  const enc = encodeURIComponent(league);
  const refs = await fetchJson<Poe2ScoutReferenceCurrency[]>(
    `https://api.poe2scout.com/poe2/Leagues/${enc}/ReferenceCurrencies`
  );

  const div = refs.find((r) => r.ApiId === 'divine')?.RelativePrice;
  const chaos = refs.find((r) => r.ApiId === 'chaos')?.RelativePrice;

  if (!div || div <= 0) {
    return null;
  }

  const chaosInEx = chaos && chaos > 0 ? chaos : div / 6;
  return {
    divineInExalted: div,
    divineInChaos: div / chaosInEx,
    chaosInExalted: chaosInEx
  };
}

function computePriceTrend(raw: Poe2ScoutItemRaw): { sparkline: number[]; change7d: number | null } {
  const prices = (raw.PriceLogs ?? [])
    .map((p) => p?.Price)
    .filter((p): p is number => typeof p === 'number' && p > 0)
    .reverse();

  if (prices.length < 2) {
    return { sparkline: prices, change7d: null };
  }

  const oldest = prices[0];
  const latest = typeof raw.CurrentPrice === 'number' && raw.CurrentPrice > 0 ? raw.CurrentPrice : prices[prices.length - 1];
  const change7d = oldest > 0 ? ((latest - oldest) / oldest) * 100 : null;
  return { sparkline: prices, change7d };
}

export function normalizeScoutItems(
  rawItems: Poe2ScoutItemRaw[],
  rates: ExchangeRates
): MarketItem[] {
  const result: MarketItem[] = [];

  for (const raw of rawItems) {
    if (typeof raw.CurrentPrice !== 'number' || Number.isNaN(raw.CurrentPrice) || raw.CurrentPrice < 0) {
      continue;
    }

    const catLower = (raw.CategoryApiId || '').toLowerCase();
    const isUnique = UNIQUE_CATEGORIES.has(catLower);
    const mapped = CATEGORY_MAP[catLower];

    const category: MarketCategory = isUnique ? 'uniques' : mapped?.category ?? 'other';
    const itemKind: MarketItem['itemKind'] = isUnique ? 'unique' : mapped?.itemKind ?? 'other';

    const name = (raw.Name || raw.Text || '').trim();
    const baseType = (raw.Type || raw.Text || raw.Name || '').trim();
    if (!name || !baseType || /^(incomplete|placeholder|tbd|unknown|test)$/i.test(name)) {
      continue;
    }

    const exaltedValue = raw.CurrentPrice;
    const divineValue = rates.divineInExalted > 0 ? exaltedValue / rates.divineInExalted : 0;
    const chaosValue = rates.chaosInExalted > 0 ? exaltedValue / rates.chaosInExalted : 0;
    const trend = computePriceTrend(raw);

    result.push({
      id: `scout:${catLower}:${raw.ItemId}`,
      name,
      baseType,
      category,
      rawCategory: raw.CategoryApiId,
      itemKind,
      exaltedValue,
      divineValue,
      chaosValue,
      volume: typeof raw.CurrentQuantity === 'number' ? raw.CurrentQuantity : null,
      change7d: trend.change7d,
      sparkline: trend.sparkline,
      iconUrl: raw.IconUrl ?? null,
      source: 'poe2scout',
      isChanceable: raw.IsChanceable
    });
  }

  return result;
}

async function fetchCategoryPages(
  endpointPrefix: string,
  category: string
): Promise<Poe2ScoutItemRaw[]> {
  const perPage = 250;
  const first = await fetchJson<Poe2ScoutPaginatedResponse<Poe2ScoutItemRaw>>(
    `${endpointPrefix}?category=${encodeURIComponent(category)}&page=1&perPage=${perPage}`,
    { timeoutMs: 120000 }
  );

  const items = [...(first.Items ?? [])];
  if (first.Pages > 1) {
    const restPages: Array<Promise<Poe2ScoutPaginatedResponse<Poe2ScoutItemRaw>>> = [];
    for (let page = 2; page <= Math.min(first.Pages, 10); page += 1) {
      restPages.push(
        fetchJson<Poe2ScoutPaginatedResponse<Poe2ScoutItemRaw>>(
          `${endpointPrefix}?category=${encodeURIComponent(category)}&page=${page}&perPage=${perPage}`,
          { timeoutMs: 120000 }
        )
      );
    }
    const pages = await Promise.allSettled(restPages);
    for (const p of pages) {
      if (p.status === 'fulfilled') {
        items.push(...(p.value.Items ?? []));
      }
    }
  }
  return items;
}

export async function fetchPoe2ScoutMarket(
  league: string,
  fallbackRates?: ExchangeRates
): Promise<{ rates: ExchangeRates | null; items: MarketItem[]; missingCategories: string[] }> {
  const enc = encodeURIComponent(league);
  const baseUrl = `https://api.poe2scout.com/poe2/Leagues/${enc}`;

  const [rates, categoriesRes] = await Promise.all([
    fetchPoe2ScoutRates(league).catch(() => null),
    fetchJson<Poe2ScoutCategoryResponse>(`${baseUrl}/Items/Categories`, { timeoutMs: 15000 }).catch(() => null)
  ]);

  const effectiveRates = rates ?? fallbackRates ?? {
    divineInExalted: 160,
    divineInChaos: 26,
    chaosInExalted: 160 / 26
  };

  const uniqueCategoryIds =
    categoriesRes?.UniqueCategories?.map((c) => c.ApiId).filter(Boolean) ?? DEFAULT_UNIQUE_CATEGORIES;

  const rawItems: Poe2ScoutItemRaw[] = [];
  const missingCategories: string[] = [];

  const batches = await Promise.allSettled(
    uniqueCategoryIds.map((cat) => fetchCategoryPages(`${baseUrl}/Uniques/ByCategory`, cat))
  );
  batches.forEach((batch, idx) => {
    if (batch.status === 'fulfilled') {
      rawItems.push(...batch.value);
    } else {
      missingCategories.push(uniqueCategoryIds[idx]);
    }
  });

  if (rawItems.length === 0) {
    throw new Error('poe2scout Uniques/ByCategory returned no items');
  }

  return {
    rates,
    items: normalizeScoutItems(rawItems, effectiveRates),
    missingCategories
  };
}
