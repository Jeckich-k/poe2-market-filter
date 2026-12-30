import fs from 'node:fs/promises';
import path from 'node:path';
import type { ExchangeRates, MarketItem, MarketSnapshot } from '../config/types.js';
import { OfficialItemCatalogClient, reconcileWithOfficialCatalog } from './officialItemCatalog.js';
import { fetchPoe2ScoutLeagues, fetchPoe2ScoutMarket } from './poe2ScoutClient.js';
import { fetchPoeNinjaLeagues, fetchPoeNinjaMarket } from './poeNinjaClient.js';

function itemMergeKey(item: MarketItem): string {
  return `${item.itemKind}:${item.name.trim().toLowerCase()}`;
}

export function mergeMarketItems(
  ninjaItems: MarketItem[],
  scoutItems: MarketItem[],
  rates: ExchangeRates
): MarketItem[] {
  const merged = new Map<string, MarketItem>();

  for (const item of ninjaItems) {
    merged.set(itemMergeKey(item), {
      ...item,
      exaltedValue: item.divineValue * rates.divineInExalted,
      chaosValue: item.divineValue * rates.divineInChaos
    });
  }

  for (const scoutItem of scoutItems) {
    const key = itemMergeKey(scoutItem);
    const existing = merged.get(key);
    if (existing) {
      merged.set(key, {
        ...existing,
        secondarySource: 'poe2scout',
        iconUrl: existing.iconUrl ?? scoutItem.iconUrl
      });
    } else {
      merged.set(key, {
        ...scoutItem,
        divineValue: rates.divineInExalted > 0 ? scoutItem.exaltedValue / rates.divineInExalted : 0,
        chaosValue: rates.chaosInExalted > 0 ? scoutItem.exaltedValue / rates.chaosInExalted : 0
      });
    }
  }

  return Array.from(merged.values()).sort((a, b) => b.exaltedValue - a.exaltedValue);
}

export class MarketAggregator {
  private readonly cacheDir: string;
  private readonly catalogClient: OfficialItemCatalogClient;

  constructor(dataDir = path.resolve(process.cwd(), 'data')) {
    this.cacheDir = path.join(dataDir, 'cache');
    this.catalogClient = new OfficialItemCatalogClient(dataDir);
  }

  private getCachePath(league: string): string {
    const safeLeague = league.replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
    return path.join(this.cacheDir, `market-${safeLeague}.json`);
  }

  async getCachedSnapshot(league: string): Promise<MarketSnapshot | null> {
    try {
      const raw = await fs.readFile(this.getCachePath(league), 'utf8');
      return JSON.parse(raw) as MarketSnapshot;
    } catch {
      return null;
    }
  }

  async listLeagues(): Promise<string[]> {
    const [ninjaRes, scoutRes] = await Promise.allSettled([
      fetchPoeNinjaLeagues(),
      fetchPoe2ScoutLeagues()
    ]);

    const seen = new Set<string>();
    if (ninjaRes.status === 'fulfilled') {
      for (const l of ninjaRes.value) {
        if (l.name) seen.add(l.name);
      }
    }
    if (scoutRes.status === 'fulfilled') {
      for (const l of scoutRes.value) {
        if (l.Value) seen.add(l.Value);
      }
    }

    if (seen.size === 0) {
      return ['Conquerors of Wraeclast', 'HC Conquerors of Wraeclast', 'Standard', 'Hardcore'];
    }
    return Array.from(seen);
  }

  async getSnapshot(
    league: string,
    options: { forceRefresh?: boolean; cacheTtlMinutes?: number } = {}
  ): Promise<MarketSnapshot> {
    const ttlMs = (options.cacheTtlMinutes ?? 30) * 60_000;
    const cached = await this.getCachedSnapshot(league);

    if (!options.forceRefresh && cached) {
      const ageMs = Date.now() - Date.parse(cached.updatedAt);
      if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < ttlMs) {
        return cached;
      }
    }

    const warnings: string[] = [];
    let poeNinjaOk = false;
    let poe2ScoutOk = false;

    const ninjaPromise = fetchPoeNinjaMarket(league);
    const scoutPromise = fetchPoe2ScoutMarket(league);
    const catalogPromise = this.catalogClient.getCatalog(Boolean(options.forceRefresh));

    const [ninjaRes, scoutRes, catalogRes] = await Promise.allSettled([
      ninjaPromise,
      scoutPromise,
      catalogPromise
    ]);

    let ninjaItems: MarketItem[] = [];
    let ninjaRates: ExchangeRates | null = null;
    if (ninjaRes.status === 'fulfilled') {
      poeNinjaOk = true;
      ninjaItems = ninjaRes.value.items;
      ninjaRates = ninjaRes.value.rates;
      warnings.push(...ninjaRes.value.warnings);
    } else {
      warnings.push(`poe.ninja unavailable: ${String(ninjaRes.reason)}`);
    }

    let scoutItems: MarketItem[] = [];
    let scoutRates: ExchangeRates | null = null;
    if (scoutRes.status === 'fulfilled') {
      poe2ScoutOk = true;
      scoutItems = scoutRes.value.items;
      scoutRates = scoutRes.value.rates;
      if (scoutRes.value.missingCategories.length > 0) {
        const missingSet = new Set(scoutRes.value.missingCategories.map((c) => c.toLowerCase()));
        if (cached) {
          const fallbackCached = cached.items.filter(
            (i) => i.source === 'poe2scout' && missingSet.has(i.rawCategory.toLowerCase())
          );
          scoutItems = [...scoutItems, ...fallbackCached];
        }
        warnings.push(
          `poe2scout categories timed out (${scoutRes.value.missingCategories.join(', ')})`
        );
      }
    } else {
      warnings.push(`poe2scout unavailable: ${String(scoutRes.reason)}`);
      if (cached) {
        scoutItems = cached.items.filter((i) => i.source === 'poe2scout');
      }
    }

    if (!poeNinjaOk && !poe2ScoutOk) {
      if (cached) {
        return {
          ...cached,
          sourcesStatus: {
            poeNinjaOk: false,
            poe2ScoutOk: false,
            warnings: [...warnings, 'Serving stale cached market snapshot.']
          }
        };
      }
      throw new Error(`All market data sources failed: ${warnings.join('; ')}`);
    }

    const rates: ExchangeRates = ninjaRates ?? scoutRates ?? {
      divineInExalted: 160,
      divineInChaos: 26,
      chaosInExalted: 160 / 26
    };

    let items = mergeMarketItems(ninjaItems, scoutItems, rates);
    if (catalogRes.status === 'fulfilled' && catalogRes.value) {
      const reconciled = reconcileWithOfficialCatalog(items, catalogRes.value);
      items = reconciled.items;
      if (reconciled.removedLegacyCount > 0) {
        warnings.push(
          `Filtered ${reconciled.removedLegacyCount} legacy entries against live official Trade2 item catalog.`
        );
      }
    } else {
      warnings.push('Official Trade2 item catalog unavailable; using raw market base types.');
    }

    const snapshot: MarketSnapshot = {
      league,
      updatedAt: new Date().toISOString(),
      rates,
      items,
      sourcesStatus: {
        poeNinjaOk,
        poe2ScoutOk,
        warnings
      }
    };

    await fs.mkdir(this.cacheDir, { recursive: true });
    await fs.writeFile(this.getCachePath(league), JSON.stringify(snapshot), 'utf8');
    return snapshot;
  }
}
