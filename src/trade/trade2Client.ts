import fs from 'node:fs/promises';
import path from 'node:path';
import type { ExchangeRates, ParsedMod, ParsedPoeItem } from '../config/types.js';
import { DEFAULT_USER_AGENT, fetchJson } from '../market/httpClient.js';

export interface TradeStatEntry {
  id: string;
  text: string;
  type: string;
}

interface TradeStatsGroup {
  id: string;
  label: string;
  entries: TradeStatEntry[];
}

export interface MatchedTradeStat {
  id: string;
  text: string;
  type: string;
  parsedMod: ParsedMod;
  suggestedMin?: number;
}

export interface TradeListing {
  id: string;
  indexed: string;
  account: string;
  priceAmount: number;
  priceCurrency: string;
  itemName: string;
  itemType: string;
  ilvl: number;
  mods: string[];
}

export interface TradeSearchResult {
  searchId: string;
  total: number;
  tradeUrl: string;
  listings: TradeListing[];
  summary: {
    minByCurrency: Record<string, number>;
    medianByCurrency: Record<string, number>;
  };
}

export interface BasePriceQuote {
  baseType: string;
  rarity: string;
  minIlvl: number;
  total: number;
  sampleCount: number;
  minExalted: number | null;
  medianExalted: number | null;
  divineInExalted: number;
  chaosInExalted: number;
  tradeUrl: string;
  updatedAt: string;
}

function currencyAmountToExalted(amount: number, currency: string, rates: ExchangeRates): number | null {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const c = currency.trim().toLowerCase();
  if (c === 'exalted' || c === 'exalt' || c === 'ex') return amount;
  if (c === 'divine' || c === 'div') return amount * rates.divineInExalted;
  if (c === 'chaos' || c === 'c') return amount * rates.chaosInExalted;
  return null;
}

export class Trade2Client {
  private readonly cachePath: string;
  private readonly basePricesCachePath: string;
  private statsCache: { updatedAt: string; groups: TradeStatsGroup[] } | null = null;
  private normalizedMap: Map<string, TradeStatEntry[]> | null = null;
  private basePricesCache: Map<string, BasePriceQuote> | null = null;

  constructor(dataDir = path.resolve(process.cwd(), 'data')) {
    this.cachePath = path.join(dataDir, 'cache', 'trade2-stats.json');
    this.basePricesCachePath = path.join(dataDir, 'cache', 'base-prices.json');
  }

  private basePriceKey(baseType: string, rarity: string, minIlvl: number): string {
    return `${baseType.trim().toLowerCase()}|${rarity.trim().toLowerCase() || 'any'}|${minIlvl}`;
  }

  private async loadBasePricesCache(): Promise<Map<string, BasePriceQuote>> {
    if (this.basePricesCache) return this.basePricesCache;
    const map = new Map<string, BasePriceQuote>();
    try {
      const raw = await fs.readFile(this.basePricesCachePath, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, BasePriceQuote>;
      for (const [k, v] of Object.entries(parsed)) {
        if (v && typeof v === 'object' && v.baseType) {
          map.set(k, v);
        }
      }
    } catch {
      // cache miss
    }
    this.basePricesCache = map;
    return map;
  }

  private async saveBasePricesCache(): Promise<void> {
    if (!this.basePricesCache) return;
    await fs.mkdir(path.dirname(this.basePricesCachePath), { recursive: true });
    const obj = Object.fromEntries(this.basePricesCache.entries());
    await fs.writeFile(this.basePricesCachePath, JSON.stringify(obj), 'utf8');
  }

  async getAllCachedBasePrices(): Promise<Map<string, BasePriceQuote>> {
    return this.loadBasePricesCache();
  }

  async getCachedBasePrice(
    baseType: string,
    rarity = 'normal',
    minIlvl = 81
  ): Promise<BasePriceQuote | null> {
    const cache = await this.loadBasePricesCache();
    return cache.get(this.basePriceKey(baseType, rarity, minIlvl)) ?? null;
  }

  async searchBasePrice(
    league: string,
    baseType: string,
    options: { rarity?: string; minIlvl?: number; force?: boolean; cacheTtlMinutes?: number },
    rates: ExchangeRates,
    poeSessId?: string
  ): Promise<BasePriceQuote> {
    const rarity = (options.rarity ?? 'normal').trim().toLowerCase() || 'normal';
    const minIlvl = Math.max(0, Math.min(100, Math.floor(options.minIlvl ?? 81)));
    const ttlMs = (options.cacheTtlMinutes ?? 30) * 60_000;
    const cache = await this.loadBasePricesCache();
    const key = this.basePriceKey(baseType, rarity, minIlvl);
    const cached = cache.get(key);

    if (!options.force && cached) {
      const ageMs = Date.now() - Date.parse(cached.updatedAt);
      if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < ttlMs) {
        return cached;
      }
    }

    const filters: Record<string, unknown> = {};
    if (rarity !== 'any') {
      filters.type_filters = { filters: { rarity: { option: rarity } } };
    }
    if (minIlvl > 0) {
      filters.misc_filters = { filters: { ilvl: { min: minIlvl } } };
    }

    const payload: Record<string, unknown> = {
      query: {
        status: { option: 'online' },
        type: baseType,
        ...(Object.keys(filters).length > 0 ? { filters } : {})
      },
      sort: { price: 'asc' }
    };

    const encLeague = encodeURIComponent(league);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': DEFAULT_USER_AGENT
    };
    if (poeSessId && poeSessId.trim().length > 0) {
      headers.Cookie = `POESESSID=${poeSessId.trim()}`;
    }

    const searchRes = await fetchJson<{ id: string; total: number; result: string[] }>(
      `https://www.pathofexile.com/api/trade2/search/poe2/${encLeague}`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      }
    );

    const topIds = (searchRes.result ?? []).slice(0, 10);
    let exaltedSamples: number[] = [];

    if (topIds.length > 0) {
      const fetchRes = await fetchJson<{
        result: Array<{
          listing?: {
            price?: { amount?: number; currency?: string };
          };
        }>;
      }>(
        `https://www.pathofexile.com/api/trade2/fetch/${topIds.join(',')}?query=${encodeURIComponent(searchRes.id)}&realm=poe2`,
        { headers }
      );

      exaltedSamples = (fetchRes.result ?? [])
        .map((entry) => {
          const p = entry.listing?.price;
          if (!p || typeof p.amount !== 'number' || !p.currency) return null;
          return currencyAmountToExalted(p.amount, p.currency, rates);
        })
        .filter((v): v is number => v !== null && v > 0)
        .sort((a, b) => a - b);
    }

    let minExalted: number | null = null;
    let medianExalted: number | null = null;
    if (exaltedSamples.length > 0) {
      minExalted = exaltedSamples[0];
      const mid = Math.floor(exaltedSamples.length / 2);
      medianExalted =
        exaltedSamples.length % 2 === 0
          ? (exaltedSamples[mid - 1] + exaltedSamples[mid]) / 2
          : exaltedSamples[mid];
    }

    const quote: BasePriceQuote = {
      baseType,
      rarity,
      minIlvl,
      total: searchRes.total ?? exaltedSamples.length,
      sampleCount: exaltedSamples.length,
      minExalted,
      medianExalted,
      divineInExalted: rates.divineInExalted,
      chaosInExalted: rates.chaosInExalted,
      tradeUrl: this.buildWebSearchUrl(league, payload, searchRes.id),
      updatedAt: new Date().toISOString()
    };

    cache.set(key, quote);
    await this.saveBasePricesCache();
    return quote;
  }

  async getStatsGroups(): Promise<TradeStatsGroup[]> {
    if (this.statsCache) {
      return this.statsCache.groups;
    }

    try {
      const raw = await fs.readFile(this.cachePath, 'utf8');
      const cached = JSON.parse(raw) as { updatedAt: string; groups: TradeStatsGroup[] };
      const ageHours = (Date.now() - Date.parse(cached.updatedAt)) / 3_600_000;
      if (Number.isFinite(ageHours) && ageHours < 24 && cached.groups.length > 0) {
        this.statsCache = cached;
        return cached.groups;
      }
    } catch {
      // ignore cache miss
    }

    const res = await fetchJson<{ result: TradeStatsGroup[] }>(
      'https://www.pathofexile.com/api/trade2/data/stats'
    );
    this.statsCache = {
      updatedAt: new Date().toISOString(),
      groups: res.result
    };
    this.normalizedMap = null;

    await fs.mkdir(path.dirname(this.cachePath), { recursive: true });
    await fs.writeFile(this.cachePath, JSON.stringify(this.statsCache), 'utf8');
    return this.statsCache.groups;
  }

  private async getNormalizedStatsMap(): Promise<Map<string, TradeStatEntry[]>> {
    if (this.normalizedMap) return this.normalizedMap;

    const groups = await this.getStatsGroups();
    const map = new Map<string, TradeStatEntry[]>();

    for (const group of groups) {
      for (const entry of group.entries) {
        const key = entry.text.toLowerCase().replace(/\s+/g, ' ').trim();
        const existing = map.get(key) ?? [];
        existing.push(entry);
        map.set(key, existing);
      }
    }

    this.normalizedMap = map;
    return map;
  }

  async matchMods(mods: ParsedMod[]): Promise<MatchedTradeStat[]> {
    const map = await this.getNormalizedStatsMap();
    const matched: MatchedTradeStat[] = [];

    for (const mod of mods) {
      const candidates = [
        mod.normalizedTemplate.toLowerCase(),
        mod.normalizedTemplate.replace(/\+#/g, '#').toLowerCase()
      ];

      let entries: TradeStatEntry[] | undefined;
      for (const key of candidates) {
        entries = map.get(key);
        if (entries && entries.length > 0) break;
      }

      if (!entries || entries.length === 0) continue;

      const preferred =
        entries.find((e) => e.type === mod.section) ??
        entries.find((e) => e.type === 'explicit') ??
        entries[0];

      const avgValue =
        mod.numbers.length > 0
          ? mod.numbers.reduce((a, b) => a + b, 0) / mod.numbers.length
          : undefined;

      matched.push({
        id: preferred.id,
        text: preferred.text,
        type: preferred.type,
        parsedMod: mod,
        suggestedMin:
          typeof avgValue === 'number' && Number.isFinite(avgValue)
            ? Math.floor(avgValue * 0.85)
            : undefined
      });
    }

    return matched;
  }

  buildQueryPayload(
    parsed: ParsedPoeItem,
    statFilters: Array<{ id: string; min?: number; max?: number }>
  ): Record<string, unknown> {
    const query: Record<string, unknown> = {
      status: { option: 'online' },
      stats: [
        {
          type: 'and',
          filters: statFilters.map((f) => ({
            id: f.id,
            value: {
              ...(typeof f.min === 'number' ? { min: f.min } : {}),
              ...(typeof f.max === 'number' ? { max: f.max } : {})
            }
          }))
        }
      ]
    };

    if (parsed.rarity === 'Unique' && !parsed.unidentified && parsed.name) {
      query.name = parsed.name;
      query.type = parsed.baseType;
    } else if (parsed.rarity === 'Currency' || parsed.rarity === 'Unique') {
      query.type = parsed.baseType;
    }

    const typeFilters: Record<string, unknown> = {};
    if (parsed.rarity !== 'Unknown' && parsed.rarity !== 'Currency' && parsed.rarity !== 'Gem') {
      typeFilters.rarity = { option: parsed.rarity.toLowerCase() };
    }
    if (parsed.itemLevel && parsed.rarity === 'Rare' && parsed.itemLevel >= 80) {
      typeFilters.ilvl = { min: parsed.itemLevel };
    }

    if (Object.keys(typeFilters).length > 0) {
      query.filters = {
        type_filters: {
          filters: typeFilters
        }
      };
    }

    return {
      query,
      sort: { price: 'asc' }
    };
  }

  buildWebSearchUrl(league: string, queryPayload: Record<string, unknown>, searchId?: string): string {
    const encLeague = encodeURIComponent(league);
    if (searchId) {
      return `https://www.pathofexile.com/trade2/search/poe2/${encLeague}/${encodeURIComponent(searchId)}`;
    }
    const q = encodeURIComponent(JSON.stringify({ query: queryPayload.query }));
    return `https://www.pathofexile.com/trade2/search/poe2/${encLeague}?q=${q}`;
  }

  async searchLive(
    league: string,
    parsed: ParsedPoeItem,
    statFilters: Array<{ id: string; min?: number; max?: number }>,
    poeSessId?: string
  ): Promise<TradeSearchResult> {
    const payload = this.buildQueryPayload(parsed, statFilters);
    const encLeague = encodeURIComponent(league);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': DEFAULT_USER_AGENT
    };

    if (poeSessId && poeSessId.trim().length > 0) {
      headers.Cookie = `POESESSID=${poeSessId.trim()}`;
    }

    const searchRes = await fetchJson<{ id: string; total: number; result: string[] }>(
      `https://www.pathofexile.com/api/trade2/search/poe2/${encLeague}`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      }
    );

    const topIds = (searchRes.result ?? []).slice(0, 10);
    if (topIds.length === 0) {
      return {
        searchId: searchRes.id,
        total: searchRes.total ?? 0,
        tradeUrl: this.buildWebSearchUrl(league, payload, searchRes.id),
        listings: [],
        summary: { minByCurrency: {}, medianByCurrency: {} }
      };
    }

    const fetchRes = await fetchJson<{
      result: Array<{
        id: string;
        listing?: {
          indexed?: string;
          account?: { name?: string };
          price?: { amount?: number; currency?: string };
        };
        item?: {
          name?: string;
          typeLine?: string;
          ilvl?: number;
          explicitMods?: string[];
          implicitMods?: string[];
        };
      }>;
    }>(
      `https://www.pathofexile.com/api/trade2/fetch/${topIds.join(',')}?query=${encodeURIComponent(searchRes.id)}`,
      { headers }
    );

    const listings: TradeListing[] = (fetchRes.result ?? []).map((entry) => ({
      id: entry.id,
      indexed: entry.listing?.indexed ?? '',
      account: entry.listing?.account?.name ?? 'unknown',
      priceAmount: entry.listing?.price?.amount ?? 0,
      priceCurrency: entry.listing?.price?.currency ?? '',
      itemName: entry.item?.name || entry.item?.typeLine || '',
      itemType: entry.item?.typeLine ?? '',
      ilvl: entry.item?.ilvl ?? 0,
      mods: [...(entry.item?.implicitMods ?? []), ...(entry.item?.explicitMods ?? [])]
    }));

    const grouped = new Map<string, number[]>();
    for (const item of listings) {
      if (!item.priceCurrency || item.priceAmount <= 0) continue;
      const arr = grouped.get(item.priceCurrency) ?? [];
      arr.push(item.priceAmount);
      grouped.set(item.priceCurrency, arr);
    }

    const minByCurrency: Record<string, number> = {};
    const medianByCurrency: Record<string, number> = {};
    for (const [currency, prices] of grouped.entries()) {
      const sorted = [...prices].sort((a, b) => a - b);
      minByCurrency[currency] = sorted[0];
      const mid = Math.floor(sorted.length / 2);
      medianByCurrency[currency] =
        sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
    }

    return {
      searchId: searchRes.id,
      total: searchRes.total ?? listings.length,
      tradeUrl: this.buildWebSearchUrl(league, payload, searchRes.id),
      listings,
      summary: { minByCurrency, medianByCurrency }
    };
  }
}
