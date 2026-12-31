import {
  buildExportBundle,
  buildSettingsExportFilename,
  applySettingsImport,
  parseSettingsBundle,
  type SettingsBundleSummary,
  type SettingsImportMode
} from '../../src/config/settingsBundle';
import {
  createBaseDefaultConfig,
  createClassicHighlightTiers,
  createDefaultGearRules,
  createDefaultGearTiers,
  createDefaultLevelStages,
  createDefaultStylePresets,
  createDefaultTiers,
  createNeverSinkGroupRules,
  strictnessDefaults
} from '../../src/config/sharedDefaults';
import type {
  AppConfig,
  FilterGroupKey,
  GroupRule,
  ItemOverrideRule,
  MarketSnapshot,
  StrictnessPreset
} from '../../src/config/types';
import { buildMarketFilter } from '../../src/filter/filterGenerator';
import { DEFAULT_BASE_LISTS, resolveEffectiveBaseLists } from '../../src/filter/goodGearBases';
import { inspectActiveFilterHighlights } from '../../src/filter/highlightedInspector';
import {
  CORE_KEEP_CURRENCIES,
  findHideStartAreaLevel,
  getEffectiveExaltedValue,
  groupUniquesByBaseType,
  itemRuleKey,
  resolveTier
} from '../../src/filter/tierResolver';
import { matchesMarketSearch } from '../../src/market/searchMatcher';
import type {
  FilterDirectoryInfo,
  FilterResultSummary,
  ItemOverrideRule as WebItemOverrideRule,
  PublicAppConfig,
  SnapshotSummary
} from '../types';
import { applyLocalUiState, collectLocalUiState, downloadTextFile } from './uiState';

export const IS_STATIC_MODE = import.meta.env.VITE_STATIC_MODE === 'true';

const CONFIG_STORAGE_KEY = 'poe2_market_filter_config_v1';
const LAST_FILTER_META_KEY = 'poe2_last_filter_meta_v1';
const APPEND_DT_MIGRATION_KEY = 'poe2_append_dt_off_v1';

interface PagesManifestLeague {
  name: string;
  file: string;
  updatedAt: string;
  itemCount: number;
}

interface PagesManifest {
  generatedAt: string;
  defaultLeague: string;
  leagues: PagesManifestLeague[];
}

interface SerializedCatalog {
  updatedAt: string;
  validBaseTypes: string[];
  uniqueBasesByName: Record<string, string[]>;
  baseTypesByGroup?: Record<string, string[]>;
  ruBaseTypes?: Record<string, string>;
  ruUniqueNames?: Record<string, string>;
}

let manifestCache: PagesManifest | null = null;
let catalogCache: SerializedCatalog | null = null;
let leaguesCache: string[] | null = null;
const snapshotCache = new Map<string, MarketSnapshot>();

function toPublicConfig(config: AppConfig): PublicAppConfig {
  const { poeSessId, ...rest } = config;
  return {
    ...rest,
    hasPoeSessId: Boolean(poeSessId && poeSessId.trim().length > 0)
  } as PublicAppConfig;
}

function hydrateConfig(raw: Partial<AppConfig> | null): AppConfig {
  const defaults = createBaseDefaultConfig('');
  const parsed = raw ?? {};
  const strictness = parsed.filter?.strictness ?? defaults.filter.strictness;
  return {
    ...defaults,
    ...parsed,
    poeSessId: '',
    filter: {
      ...defaults.filter,
      ...(parsed.filter ?? {}),
      mode: 'standalone',
      outputDirectory: '',
      patchSourcePath: '',
      tiers:
        Array.isArray(parsed.filter?.tiers) && parsed.filter!.tiers.length > 0
          ? parsed.filter!.tiers
          : defaults.filter.tiers,
      appendDateTime: parsed.filter?.appendDateTime ?? defaults.filter.appendDateTime,
      useTierListMode: parsed.filter?.useTierListMode ?? false,
      tierListStyles: parsed.filter?.tierListStyles ?? {},
      autoLevelScaling: parsed.filter?.autoLevelScaling ?? defaults.filter.autoLevelScaling,
      promoteCuratedUniques: parsed.filter?.promoteCuratedUniques ?? defaults.filter.promoteCuratedUniques,
      hideUniquesBelowHighlight: parsed.filter?.hideUniquesBelowHighlight ?? defaults.filter.hideUniquesBelowHighlight,
      currencyHighlightThreshold:
        parsed.filter?.currencyHighlightThreshold ?? defaults.filter.currencyHighlightThreshold,
      highlightThreshold: parsed.filter?.highlightThreshold ?? defaults.filter.highlightThreshold,
      levelStages:
        Array.isArray(parsed.filter?.levelStages) && parsed.filter!.levelStages.length > 0
          ? parsed.filter!.levelStages
          : createDefaultLevelStages(strictness),
      groupRules: parsed.filter?.groupRules ?? {},
      itemRules: parsed.filter?.itemRules ?? {},
      gearRules: {
        ...createDefaultGearRules(),
        ...(parsed.filter?.gearRules ?? {})
      },
      gearTiers:
        Array.isArray(parsed.filter?.gearTiers) && parsed.filter!.gearTiers.length > 0
          ? parsed.filter!.gearTiers
          : createDefaultGearTiers(),
      baseLists: parsed.filter?.baseLists ?? {},
      hiddenItemsStyle: parsed.filter?.hiddenItemsStyle,
      stylePresets: Array.isArray(parsed.filter?.stylePresets)
        ? parsed.filter!.stylePresets
        : createDefaultStylePresets()
    }
  };
}

function hasSavedBrowserConfig(): boolean {
  try {
    return window.localStorage.getItem(CONFIG_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

function loadBrowserConfig(): AppConfig {
  try {
    const raw = window.localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return createBaseDefaultConfig('');
    const cfg = hydrateConfig(JSON.parse(raw) as Partial<AppConfig>);
    // One-time migration: previous builds defaulted appendDateTime to true,
    // leaving timestamped duplicates on every save in existing browser storage.
    if (!window.localStorage.getItem(APPEND_DT_MIGRATION_KEY)) {
      window.localStorage.setItem(APPEND_DT_MIGRATION_KEY, '1');
      if (cfg.filter.appendDateTime === true) {
        cfg.filter.appendDateTime = false;
        saveBrowserConfig(cfg);
      }
    }
    return cfg;
  } catch {
    return createBaseDefaultConfig('');
  }
}

function saveBrowserConfig(config: AppConfig): void {
  try {
    window.localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

function loadLastFilterMeta(): FilterResultSummary | null {
  try {
    const raw = window.localStorage.getItem(LAST_FILTER_META_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as FilterResultSummary;
  } catch {
    return null;
  }
}

function saveLastFilterMeta(summary: FilterResultSummary): void {
  try {
    window.localStorage.setItem(LAST_FILTER_META_KEY, JSON.stringify(summary));
  } catch {
    // ignore
  }
}

function buildFilterFilename(filterName: string, appendDateTime?: boolean): string {
  const rawSafeName = (filterName.replace(/[^a-z0-9_ -]/gi, '').trim() || 'PoE2MarketSync')
    .replace(/\.filter$/i, '')
    .replace(/_\d{4}-\d{2}-\d{2}(?:_\d{2}-\d{2})?$/, '');
  if (appendDateTime !== true) return `${rawSafeName}.filter`;
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}-${String(d.getMinutes()).padStart(2, '0')}`;
  return `${rawSafeName}_${stamp}.filter`;
}

function toSnapshotSummary(snapshot: MarketSnapshot | null): SnapshotSummary | null {
  if (!snapshot) return null;
  return {
    league: snapshot.league,
    updatedAt: snapshot.updatedAt,
    rates: snapshot.rates,
    itemCount: snapshot.items.length,
    sourcesStatus: snapshot.sourcesStatus
  };
}

function dataUrl(relativePath: string, forceRefresh = false): string {
  const clean = relativePath.replace(/^\/+/, '');
  const base = `./data/${clean}`;
  return forceRefresh ? `${base}?t=${Date.now()}` : base;
}

async function loadManifest(forceRefresh = false): Promise<PagesManifest | null> {
  if (!forceRefresh && manifestCache) return manifestCache;
  try {
    const res = await fetch(dataUrl('manifest.json', forceRefresh), {
      cache: forceRefresh ? 'no-store' : 'default'
    });
    if (!res.ok) return null;
    manifestCache = (await res.json()) as PagesManifest;
    return manifestCache;
  } catch {
    return null;
  }
}

async function loadCatalog(forceRefresh = false): Promise<SerializedCatalog | null> {
  if (!forceRefresh && catalogCache) return catalogCache;
  try {
    const res = await fetch(dataUrl('catalog.json', forceRefresh), {
      cache: forceRefresh ? 'no-store' : 'default'
    });
    if (!res.ok) return null;
    catalogCache = (await res.json()) as SerializedCatalog;
    return catalogCache;
  } catch {
    return null;
  }
}

async function loadSnapshot(league: string, forceRefresh = false): Promise<MarketSnapshot | null> {
  const key = league.trim().toLowerCase();
  if (!forceRefresh && snapshotCache.has(key)) {
    return snapshotCache.get(key) ?? null;
  }

  const manifest = await loadManifest(forceRefresh);
  let targetEntry = manifest?.leagues.find((l) => l.name.toLowerCase() === key);
  if (!targetEntry && manifest && manifest.leagues.length > 0) {
    targetEntry =
      manifest.leagues.find((l) => l.name === manifest.defaultLeague) ?? manifest.leagues[0];
  }

  if (!targetEntry) return null;

  try {
    const res = await fetch(dataUrl(targetEntry.file, forceRefresh), {
      cache: forceRefresh ? 'no-store' : 'default'
    });
    if (!res.ok) return null;
    const snap = (await res.json()) as MarketSnapshot;
    snapshotCache.set(key, snap);
    snapshotCache.set(snap.league.trim().toLowerCase(), snap);
    return snap;
  } catch {
    return null;
  }
}

function dedupeDisplayItems<
  T extends {
    itemKind: string;
    category: string;
    name: string;
    baseType: string;
    gemLevel?: number;
    exaltedValue: number;
    inGame?: { action: 'Show' | 'Hide'; isHighlighted: boolean } | null;
  }
>(items: T[]): T[] {
  const byKey = new Map<string, { primary: T; bases: string[] }>();
  const order: string[] = [];

  for (const item of items) {
    const key =
      item.category === 'uncut_gems' && typeof item.gemLevel === 'number'
        ? `gem:${item.name.trim().toLowerCase()}|${item.gemLevel}`
        : `${item.itemKind}:${item.name.trim().toLowerCase()}`;

    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { primary: item, bases: [item.baseType] });
      order.push(key);
      continue;
    }

    if (!existing.bases.includes(item.baseType)) {
      existing.bases.push(item.baseType);
    }

    const curIsVariant = /^rune(?:mastered|forged)\s+/i.test(existing.primary.baseType);
    const nextIsVariant = /^rune(?:mastered|forged)\s+/i.test(item.baseType);
    const nextBetterHighlight = Boolean(item.inGame?.isHighlighted && !existing.primary.inGame?.isHighlighted);
    const nextHigherPrice = item.exaltedValue > existing.primary.exaltedValue;

    if (nextBetterHighlight || nextHigherPrice || (curIsVariant && !nextIsVariant)) {
      existing.primary = item;
    }
  }

  return order.map((key) => {
    const entry = byKey.get(key)!;
    if (entry.bases.length > 1) {
      const sortedBases = [...entry.bases].sort((a, b) => {
        const av = /^rune(?:mastered|forged)\s+/i.test(a) ? 1 : 0;
        const bv = /^rune(?:mastered|forged)\s+/i.test(b) ? 1 : 0;
        return av - bv;
      });
      return { ...entry.primary, baseType: sortedBases[0] };
    }
    return entry.primary;
  });
}

function buildFilterSummary(config: AppConfig, snapshot: MarketSnapshot): {
  filterText: string;
  summary: FilterResultSummary;
} {
  const built = buildMarketFilter(config, snapshot);
  const fileName = buildFilterFilename(config.filter.filterName, config.filter.appendDateTime);
  const summary: FilterResultSummary = {
    writtenPaths: [fileName],
    generatedAt: new Date().toISOString(),
    stats: {
      totalMarketItems: snapshot.items.length,
      tierCounts: built.tierCounts,
      ambiguousUniqueBases: built.ambiguousUniques.length,
      blockCount: built.blockCount,
      validationErrors: built.validationErrors
    },
    ambiguousUniques: built.ambiguousUniques
  };
  return { filterText: built.filterText, summary };
}

function mergeConfigPatch(current: AppConfig, patch: Record<string, unknown>): AppConfig {
  const filterPatch = (patch.filter ?? {}) as Partial<AppConfig['filter']>;
  const nextStrictness = filterPatch.strictness ?? current.filter.strictness;
  const merged: AppConfig = {
    ...current,
    ...(patch as Partial<AppConfig>),
    poeSessId: '',
    filter: {
      ...current.filter,
      ...filterPatch,
      mode: 'standalone',
      outputDirectory: '',
      patchSourcePath: '',
      tiers: filterPatch.tiers ?? current.filter.tiers,
      levelStages:
        Array.isArray(filterPatch.levelStages) && filterPatch.levelStages.length > 0
          ? filterPatch.levelStages
          : current.filter.levelStages.length > 0
            ? current.filter.levelStages
            : createDefaultLevelStages(nextStrictness),
      groupRules: filterPatch.groupRules ?? current.filter.groupRules,
      itemRules: filterPatch.itemRules ?? current.filter.itemRules,
      gearRules: filterPatch.gearRules
        ? {
            ...createDefaultGearRules(),
            ...(current.filter.gearRules ?? {}),
            ...filterPatch.gearRules
          }
        : (current.filter.gearRules ?? createDefaultGearRules()),
      gearTiers:
        Array.isArray(filterPatch.gearTiers) && filterPatch.gearTiers.length > 0
          ? filterPatch.gearTiers
          : (current.filter.gearTiers ?? createDefaultGearTiers()),
      baseLists: filterPatch.baseLists ?? current.filter.baseLists ?? {},
      hiddenItemsStyle:
        'hiddenItemsStyle' in filterPatch
          ? filterPatch.hiddenItemsStyle
          : current.filter.hiddenItemsStyle,
      stylePresets:
        filterPatch.stylePresets ?? current.filter.stylePresets ?? createDefaultStylePresets(),
      useTierListMode:
        filterPatch.useTierListMode ?? current.filter.useTierListMode ?? false,
      tierListStyles:
        filterPatch.tierListStyles ?? current.filter.tierListStyles ?? {}
    }
  };
  return merged;
}

export const runtime = {
  isStatic: IS_STATIC_MODE,

  async getState(): Promise<{
    config: PublicAppConfig;
    watcherRunning: boolean;
    nextAutoSyncAt: string | null;
    lastAutoSyncError: string | null;
    filterDirectoryInfo?: FilterDirectoryInfo | null;
    snapshotSummary: SnapshotSummary | null;
    lastFilterResult: FilterResultSummary | null;
  }> {
    if (!IS_STATIC_MODE) {
      const res = await fetch('/api/state');
      return res.json();
    }

    let config = loadBrowserConfig();
    const manifest = await loadManifest(false);
    if (!hasSavedBrowserConfig() && manifest?.defaultLeague) {
      config = { ...config, league: manifest.defaultLeague };
      saveBrowserConfig(config);
    }
    const snapshot = await loadSnapshot(config.league, false);
    if (snapshot && snapshot.league !== config.league && !hasSavedBrowserConfig()) {
      config = { ...config, league: snapshot.league };
      saveBrowserConfig(config);
    }

    return {
      config: toPublicConfig(config),
      watcherRunning: false,
      nextAutoSyncAt: null,
      lastAutoSyncError: null,
      filterDirectoryInfo: null,
      snapshotSummary: toSnapshotSummary(snapshot),
      lastFilterResult: loadLastFilterMeta()
    };
  },

  async getLeagues(): Promise<string[]> {
    if (!IS_STATIC_MODE) {
      const res = await fetch('/api/leagues');
      const d = await res.json();
      return d.leagues ?? [];
    }

    if (leaguesCache) return leaguesCache;
    try {
      const res = await fetch(dataUrl('leagues.json', false));
      if (res.ok) {
        const d = (await res.json()) as { leagues?: string[] };
        if (Array.isArray(d.leagues) && d.leagues.length > 0) {
          leaguesCache = d.leagues;
          return d.leagues;
        }
      }
    } catch {
      // fallback to manifest
    }
    const manifest = await loadManifest(false);
    const list = manifest?.leagues.map((l) => l.name) ?? [];
    leaguesCache = list.length > 0 ? list : [loadBrowserConfig().league];
    return leaguesCache;
  },

  async saveConfig(patch: Record<string, unknown>): Promise<{
    config: PublicAppConfig;
    watcherRunning: boolean;
  }> {
    if (!IS_STATIC_MODE) {
      const res = await fetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update config');
      return data;
    }

    const current = loadBrowserConfig();
    const updated = mergeConfigPatch(current, patch);
    saveBrowserConfig(updated);
    return {
      config: toPublicConfig(updated),
      watcherRunning: false
    };
  },

  async applyPreset(strictness: StrictnessPreset): Promise<{ config: PublicAppConfig }> {
    if (!IS_STATIC_MODE) {
      const res = await fetch('/api/config/preset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ strictness })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to apply preset');
      return data;
    }

    const current = loadBrowserConfig();
    const nextTiers = createDefaultTiers(strictness);
    const bTier = nextTiers.find((t) => t.id === 'B');
    const updated: AppConfig = {
      ...current,
      filter: {
        ...current.filter,
        strictness,
        ...strictnessDefaults(strictness),
        highlightThreshold: { value: bTier?.minValue ?? 5, unit: 'exalted' },
        levelStages: createDefaultLevelStages(strictness),
        tiers: nextTiers
      }
    };
    saveBrowserConfig(updated);
    return { config: toPublicConfig(updated) };
  },

  async applyDefaultHighlights(): Promise<{
    config: PublicAppConfig;
    filterResult?: FilterResultSummary;
  }> {
    if (!IS_STATIC_MODE) {
      const res = await fetch('/api/config/default-highlights', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Не удалось применить дефолтную подсветку');
      return data;
    }

    const current = loadBrowserConfig();
    const nsDefaults = strictnessDefaults('semi-strict');
    const nsGroupRules = createNeverSinkGroupRules();
    const nextGroupRules: Partial<Record<FilterGroupKey, GroupRule>> = {
      ...(current.filter.groupRules ?? {})
    };
    for (const k of ['currency', 'uniques'] as const) {
      const rule = nextGroupRules[k];
      if (rule?.customStyle) {
        if (rule.visibility === 'auto') {
          delete nextGroupRules[k];
        } else {
          nextGroupRules[k] = { visibility: rule.visibility };
        }
      }
    }
    for (const [k, nsRule] of Object.entries(nsGroupRules)) {
      const key = k as FilterGroupKey;
      const prev = nextGroupRules[key];
      nextGroupRules[key] = {
        visibility: prev?.visibility ?? nsRule!.visibility,
        customStyle: nsRule!.customStyle
      };
    }

    const updated: AppConfig = {
      ...current,
      filter: {
        ...current.filter,
        strictness: 'semi-strict',
        ...nsDefaults,
        classicHighlightTheme: true,
        tiers: createClassicHighlightTiers('semi-strict'),
        gearTiers: createDefaultGearTiers(),
        groupRules: nextGroupRules
      }
    };
    saveBrowserConfig(updated);

    const snapshot = await loadSnapshot(updated.league, false);
    let filterResult: FilterResultSummary | undefined;
    if (snapshot) {
      const built = buildFilterSummary(updated, snapshot);
      filterResult = built.summary;
      saveLastFilterMeta(filterResult);
    }

    return { config: toPublicConfig(updated), filterResult };
  },

  async syncMarket(options: { downloadFilter?: boolean } = {}): Promise<{
    snapshotSummary: SnapshotSummary | null;
    filterResult: FilterResultSummary | null;
  }> {
    if (!IS_STATIC_MODE) {
      const res = await fetch('/api/market/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceRefresh: true, generateFilter: true })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sync failed');
      return {
        snapshotSummary: data.snapshotSummary ?? null,
        filterResult: data.filterResult ?? null
      };
    }

    const config = loadBrowserConfig();
    leaguesCache = null;
    const [snapshot] = await Promise.all([
      loadSnapshot(config.league, true),
      loadCatalog(true)
    ]);
    if (!snapshot) {
      throw new Error('Не удалось загрузить данные рынка. Попробуйте позже.');
    }

    const built = buildFilterSummary(config, snapshot);
    saveLastFilterMeta(built.summary);
    if (options.downloadFilter) {
      const filename = built.summary.writtenPaths[0] || 'PoE2MarketSync.filter';
      downloadTextFile(filename, built.filterText, 'text/plain;charset=utf-8');
    }

    return {
      snapshotSummary: toSnapshotSummary(snapshot),
      filterResult: built.summary
    };
  },

  async generateFilter(options: { download?: boolean } = { download: true }): Promise<{
    filterResult: FilterResultSummary;
    filterText?: string;
  }> {
    if (!IS_STATIC_MODE) {
      const res = await fetch('/api/filter/generate', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Filter generation failed');
      return { filterResult: data.filterResult };
    }

    const config = loadBrowserConfig();
    const snapshot = await loadSnapshot(config.league, false);
    if (!snapshot) {
      throw new Error('Данные рынка ещё не загружены. Нажмите «Обновить цены».');
    }

    const built = buildFilterSummary(config, snapshot);
    saveLastFilterMeta(built.summary);
    if (options.download !== false) {
      const filename = built.summary.writtenPaths[0] || 'PoE2MarketSync.filter';
      downloadTextFile(filename, built.filterText, 'text/plain;charset=utf-8');
    }

    return { filterResult: built.summary, filterText: built.filterText };
  },

  async previewFilter(): Promise<{
    filterText: string;
    stats: FilterResultSummary['stats'];
  }> {
    if (!IS_STATIC_MODE) {
      const res = await fetch('/api/filter/preview', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to preview filter');
      return { filterText: data.filterText ?? '', stats: data.stats };
    }

    const config = loadBrowserConfig();
    const snapshot = await loadSnapshot(config.league, false);
    if (!snapshot) {
      throw new Error('Данные рынка ещё не загружены.');
    }

    const built = buildFilterSummary(config, snapshot);
    return { filterText: built.filterText, stats: built.summary.stats };
  },

  async saveItemRule(
    rule: WebItemOverrideRule,
    remove = false,
    applyNow = false
  ): Promise<{
    config: PublicAppConfig;
    filterResult?: FilterResultSummary;
  }> {
    if (!IS_STATIC_MODE) {
      const res = await fetch('/api/filter/item-rule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rule, remove, applyNow })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save item rule');
      return data;
    }

    const current = loadBrowserConfig();
    const nextRules = { ...(current.filter.itemRules ?? {}) };
    if (!rule || !rule.key) throw new Error('rule.key is required');

    const isEmptyRule =
      remove ||
      (rule.visibility === 'auto' &&
        !rule.customStyle &&
        !rule.tierOverride &&
        !rule.minPrice &&
        rule.minItemLevel === undefined &&
        rule.maxItemLevel === undefined &&
        rule.minAreaLevel === undefined &&
        rule.maxAreaLevel === undefined &&
        rule.minStackSize === undefined &&
        rule.minQuality === undefined &&
        rule.minSockets === undefined &&
        !rule.rarity);

    if (isEmptyRule) {
      delete nextRules[rule.key];
    } else {
      nextRules[rule.key] = rule as unknown as ItemOverrideRule;
    }

    const updated: AppConfig = {
      ...current,
      filter: {
        ...current.filter,
        itemRules: nextRules
      }
    };
    saveBrowserConfig(updated);

    let filterResult: FilterResultSummary | undefined;
    if (applyNow) {
      const snapshot = await loadSnapshot(updated.league, false);
      if (snapshot) {
        const built = buildFilterSummary(updated, snapshot);
        filterResult = built.summary;
        saveLastFilterMeta(filterResult);
      }
    }

    return { config: toPublicConfig(updated), filterResult };
  },

  async getMarket(params: {
    q?: string;
    category?: string;
    tier?: string;
    ruleFilter?: string;
    areaLevel?: number;
    limit?: number;
    signal?: AbortSignal;
  } = {}): Promise<{
    league: string | null;
    updatedAt: string | null;
    rates: MarketSnapshot['rates'] | null;
    items: any[];
    orbIcons?: Record<'exalted' | 'divine' | 'chaos', string | null>;
    ambiguousUniques: any[];
    categoryCounts?: Record<string, number>;
    categoryIcons?: Record<string, string | null>;
    totalMatching?: number;
  }> {
    if (!IS_STATIC_MODE) {
      const sp = new URLSearchParams();
      if (params.q) sp.set('q', params.q);
      sp.set('category', params.category ?? 'all');
      sp.set('tier', params.tier ?? 'all');
      sp.set('ruleFilter', params.ruleFilter ?? 'all');
      if (params.areaLevel) sp.set('areaLevel', String(params.areaLevel));
      sp.set('limit', String(params.limit ?? 2000));
      const res = await fetch(`/api/market?${sp.toString()}`, { signal: params.signal });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      return data;
    }

    const config = loadBrowserConfig();
    const snapshot = await loadSnapshot(config.league, false);
    if (!snapshot) {
      return {
        league: config.league,
        updatedAt: null,
        rates: null,
        items: [],
        ambiguousUniques: []
      };
    }

    const q = (params.q ?? '').trim().toLowerCase();
    const category = params.category ?? 'all';
    const tierFilter = params.tier ?? 'all';
    const ruleFilter = params.ruleFilter ?? 'all';
    const areaLevel = Math.min(100, Math.max(1, params.areaLevel ?? 80));
    const limit = Math.min(2000, Math.max(10, params.limit ?? 2000));

    const itemRules = config.filter.itemRules ?? {};
    const groupRules = config.filter.groupRules ?? {};
    const highlightInspection = inspectActiveFilterHighlights(config, snapshot, areaLevel);

    const categoryIcons: Record<string, string | null> = {};
    const categoryCounts: Record<string, number> = { all: 0 };
    const orbIcons: Record<'exalted' | 'divine' | 'chaos', string | null> = {
      exalted: null,
      divine: null,
      chaos: null
    };

    const uniqueByBase = new Map<string, Array<{ name: string; ruName?: string; exaltedValue: number }>>();
    for (const it of snapshot.items) {
      if (it.itemKind !== 'unique') continue;
      const bKey = it.baseType.trim().toLowerCase();
      const list = uniqueByBase.get(bKey) ?? [];
      if (!list.some((x) => x.name.toLowerCase() === it.name.toLowerCase())) {
        list.push({ name: it.name, ruName: it.ruName, exaltedValue: getEffectiveExaltedValue(it, snapshot.rates) });
      }
      uniqueByBase.set(bKey, list);
    }

    const allEnriched = snapshot.items.map((item) => {
      const nameLower = item.name.trim().toLowerCase();
      if (nameLower === 'exalted orb' && item.iconUrl) orbIcons.exalted = item.iconUrl;
      if (nameLower === 'divine orb' && item.iconUrl) orbIcons.divine = item.iconUrl;
      if (nameLower === 'chaos orb' && item.iconUrl) orbIcons.chaos = item.iconUrl;

      const ruleKey = itemRuleKey(item);
      const itemRule = itemRules[ruleKey] ?? null;
      const groupRule = groupRules[item.category] ?? null;
      const baseRule = item.itemKind === 'unique' ? itemRules[`base:${item.baseType.trim()}`] : undefined;
      const baseHidden = Boolean(
        baseRule &&
          (!baseRule.rarity || baseRule.rarity === 'Any' || baseRule.rarity === 'Unique') &&
          baseRule.visibility === 'hide'
      );
      const sharedBaseSiblings =
        item.itemKind === 'unique'
          ? (uniqueByBase.get(item.baseType.trim().toLowerCase()) ?? [])
              .filter((x) => x.name.toLowerCase() !== item.name.toLowerCase())
              .sort((a, b) => b.exaltedValue - a.exaltedValue)
          : [];
      const effectiveEx = getEffectiveExaltedValue(item, snapshot.rates);
      const baseTier = resolveTier(effectiveEx, config.filter.tiers, snapshot.rates);
      const tier = itemRule?.tierOverride ?? baseTier;
      const inGame = highlightInspection.evaluations.get(item.id) ?? null;
      const hideAtAreaLevel =
        config.filter.autoLevelScaling &&
        !CORE_KEEP_CURRENCIES.has(item.baseType) &&
        (!itemRule || itemRule.visibility === 'auto') &&
        (!groupRule || groupRule.visibility === 'auto')
          ? findHideStartAreaLevel(effectiveEx, config.filter.levelStages ?? [])
          : null;

      if (!categoryIcons[item.category] && item.iconUrl) {
        categoryIcons[item.category] = item.iconUrl;
      }
      if (item.category === 'uniques' && item.rawCategory) {
        const subKey = `unique:${item.rawCategory.toLowerCase()}`;
        if (!categoryIcons[subKey] && item.iconUrl) categoryIcons[subKey] = item.iconUrl;
      }

      return {
        ...item,
        exaltedValue: effectiveEx,
        divineValue:
          snapshot.rates.divineInExalted > 0
            ? effectiveEx / snapshot.rates.divineInExalted
            : item.divineValue,
        chaosValue:
          snapshot.rates.chaosInExalted > 0
            ? effectiveEx / snapshot.rates.chaosInExalted
            : item.chaosValue,
        ruleKey,
        itemRule,
        groupRule,
        tier,
        inGame,
        baseHidden,
        sharedBaseSiblings,
        hideAtAreaLevel
      };
    });

    const matchingWithoutCategoryRaw = allEnriched.filter((item) => {
      if (tierFilter !== 'all' && item.tier !== tierFilter) return false;
      if (ruleFilter === 'highlighted' && !item.inGame?.isHighlighted) return false;
      if (ruleFilter === 'overridden' && !item.itemRule) return false;
      if (
        ruleFilter === 'hidden' &&
        item.itemRule?.visibility !== 'hide' &&
        item.groupRule?.visibility !== 'hide' &&
        item.inGame?.action !== 'Hide'
      ) {
        return false;
      }
      if (ruleFilter === 'shown' && item.itemRule?.visibility !== 'show') return false;
      if (ruleFilter === 'custom_color' && !item.itemRule?.customStyle) return false;
      if (q && !matchesMarketSearch(item, q)) return false;
      return true;
    });

    const matchingWithoutCategory = dedupeDisplayItems(matchingWithoutCategoryRaw);
    categoryCounts.all = matchingWithoutCategory.length;
    for (const item of matchingWithoutCategory) {
      categoryCounts[item.category] = (categoryCounts[item.category] ?? 0) + 1;
      if (item.category === 'uniques' && item.rawCategory) {
        const subKey = `unique:${item.rawCategory.toLowerCase()}`;
        categoryCounts[subKey] = (categoryCounts[subKey] ?? 0) + 1;
      }
    }

    const enriched =
      category === 'all'
        ? matchingWithoutCategory
        : category.startsWith('unique:')
          ? matchingWithoutCategory.filter(
              (item) =>
                item.category === 'uniques' &&
                item.rawCategory.toLowerCase() === category.slice('unique:'.length).toLowerCase()
            )
          : matchingWithoutCategory.filter((item) => item.category === category);

    const ambiguousUniques = groupUniquesByBaseType(
      snapshot.items,
      config.filter.tiers,
      snapshot.rates,
      itemRules,
      groupRules
    ).filter((g) => g.isAmbiguous);

    return {
      league: snapshot.league,
      updatedAt: snapshot.updatedAt,
      rates: snapshot.rates,
      categoryCounts,
      categoryIcons,
      orbIcons,
      totalMatching: enriched.length,
      items: enriched.slice(0, limit),
      ambiguousUniques
    };
  },

  async getCatalogBases(params: { group?: string; limit?: number } = {}): Promise<{
    bases: string[];
    ruNames?: Record<string, string>;
    items?: Array<{ baseType: string; ruName?: string; group: string }>;
    counts?: Record<string, number>;
  }> {
    if (!IS_STATIC_MODE) {
      const sp = new URLSearchParams();
      if (params.group) sp.set('group', params.group);
      if (params.limit) sp.set('limit', String(params.limit));
      const qs = sp.toString();
      const res = await fetch(qs ? `/api/catalog/bases?${qs}` : '/api/catalog/bases');
      return res.json();
    }

    const catalog = await loadCatalog(false);
    const config = loadBrowserConfig();
    const trackedGroups = ['weapon', 'armour', 'accessory', 'flask', 'jewel'];
    const counts: Record<string, number> = {};

    if (!catalog) return { bases: [], ruNames: {}, items: [], counts };

    let totalBases = 0;
    for (const gId of trackedGroups) {
      const cnt = catalog.baseTypesByGroup?.[gId]?.length ?? 0;
      counts[`base:${gId}`] = cnt;
      totalBases += cnt;
    }
    counts['base:all'] = totalBases;

    const ruMap = new Map(Object.entries(catalog.ruBaseTypes ?? {}).map(([en, ru]) => [en.toLowerCase(), ru]));
    const groupParam = (params.group ?? '').trim().toLowerCase();
    const limit = Math.min(2000, Math.max(1, params.limit ?? 1200));

    if (!groupParam) {
      const bases = [...catalog.validBaseTypes].sort();
      const ruNames: Record<string, string> = {};
      for (const b of bases) {
        const ru = ruMap.get(b.toLowerCase());
        if (ru) ruNames[b] = ru;
      }
      const snapshot = await loadSnapshot(config.league, false);
      if (snapshot) {
        for (const it of snapshot.items) {
          if (it.ruName && !(it.name in ruNames)) ruNames[it.name] = it.ruName;
        }
      }
      return { bases, ruNames, counts };
    }

    const sourceGroups =
      groupParam === 'all' ? trackedGroups : trackedGroups.includes(groupParam) ? [groupParam] : [];
    const items: Array<{ baseType: string; ruName?: string; group: string }> = [];
    for (const gId of sourceGroups) {
      for (const baseType of catalog.baseTypesByGroup?.[gId] ?? []) {
        items.push({
          baseType,
          ruName: ruMap.get(baseType.toLowerCase()),
          group: gId
        });
      }
    }
    const sliced = items.slice(0, limit);
    return {
      bases: sliced.map((r) => r.baseType),
      items: sliced,
      counts
    };
  },

  async getBases() {
    if (!IS_STATIC_MODE) {
      const res = await fetch('/api/bases');
      return res.json();
    }

    const config = loadBrowserConfig();
    const effective = resolveEffectiveBaseLists(config.filter.baseLists);
    return {
      defaults: DEFAULT_BASE_LISTS,
      overrides: config.filter.baseLists ?? {},
      effective: {
        rings: effective.rings,
        amuletsBelts: effective.amuletsBelts,
        weapons: effective.weapons,
        armour: effective.armour
      }
    };
  },

  async exportSettings(): Promise<string> {
    const uiState = collectLocalUiState();

    if (!IS_STATIC_MODE) {
      const res = await fetch('/api/config/export');
      if (!res.ok) throw new Error('Не удалось экспортировать настройки');
      const disposition = res.headers.get('Content-Disposition') ?? '';
      const match = /filename="([^"]+)"/.exec(disposition);
      const filename = match?.[1] || 'poe2-filter-settings.json';
      const data = await res.json();
      if (Object.keys(uiState).length > 0) {
        data.uiState = uiState;
      }
      downloadTextFile(filename, JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
      return filename;
    }

    const config = loadBrowserConfig();
    const bundle = buildExportBundle(config, new Date(), uiState);
    const filename = buildSettingsExportFilename(config.filter.filterName);
    downloadTextFile(filename, JSON.stringify(bundle, null, 2), 'application/json;charset=utf-8');
    return filename;
  },

  async inspectSettingsBundle(data: unknown): Promise<SettingsBundleSummary> {
    if (!IS_STATIC_MODE) {
      const res = await fetch('/api/config/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data, dryRun: true })
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Не удалось проверить файл настроек.');
      return payload.summary as SettingsBundleSummary;
    }

    const { summary } = parseSettingsBundle(data);
    return summary;
  },

  async importSettings(
    data: unknown,
    mode: SettingsImportMode,
    applyLeague: boolean
  ): Promise<{
    config: PublicAppConfig;
    filterResult?: FilterResultSummary;
    uiStateApplied: boolean;
  }> {
    const { bundle } = parseSettingsBundle(data);
    const hasUiState = Boolean(bundle.uiState && Object.keys(bundle.uiState).length > 0);

    if (!IS_STATIC_MODE) {
      const res = await fetch('/api/config/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data, mode, applyLeague })
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Не удалось импортировать настройки');
      if (hasUiState) {
        applyLocalUiState(bundle.uiState, mode);
      }
      return {
        config: payload.config,
        filterResult: payload.filterResult,
        uiStateApplied: hasUiState
      };
    }

    const current = loadBrowserConfig();
    const patch = applySettingsImport(current, bundle, { mode, applyLeague });
    const updated = mergeConfigPatch(current, patch as Record<string, unknown>);
    saveBrowserConfig(updated);

    if (hasUiState) {
      applyLocalUiState(bundle.uiState, mode);
    }

    const snapshot = await loadSnapshot(updated.league, false);
    let filterResult: FilterResultSummary | undefined;
    if (snapshot) {
      const built = buildFilterSummary(updated, snapshot);
      filterResult = built.summary;
      saveLastFilterMeta(filterResult);
    }

    return {
      config: toPublicConfig(updated),
      filterResult,
      uiStateApplied: hasUiState
    };
  }
};
