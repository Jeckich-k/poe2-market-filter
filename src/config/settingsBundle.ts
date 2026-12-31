import {
  createDefaultGearRules,
  createDefaultGearTiers,
  createDefaultLevelStages,
  createDefaultStylePresets
} from './sharedDefaults.js';
import type {
  AppConfig,
  BaseListCategory,
  BaseListOverride,
  CustomBaseLists,
  FilterGroupKey,
  FilterSettings,
  GearRulesSettings,
  GearTierConfig,
  GroupRule,
  HiddenItemsStyleConfig,
  ItemOverrideRule,
  LevelStageRule,
  PriceUnit,
  StrictnessPreset,
  StylePreset,
  TierConfig,
  TierId,
  TierListStylesConfig
} from './types.js';

export const SETTINGS_BUNDLE_FORMAT = 'poe2-market-filter-settings' as const;
export const SETTINGS_BUNDLE_VERSION = 1;

export const SHAREABLE_UI_STORAGE_KEYS = [
  'poe2_unique_tier_pins_v1',
  'poe2_unique_tier_styles_v1',
  'poe2_unique_thresholds_v1',
  'poe2_chance_base_pins_v1',
  'poe2_items_tab_pins_v1',
  'poe2_items_tab_mode_v1',
  'poe2_mod_tier_pins_v1'
] as const;

export type ShareableUiState = Partial<Record<(typeof SHAREABLE_UI_STORAGE_KEYS)[number], unknown>>;

export type ShareableFilterSettings = Omit<FilterSettings, 'outputDirectory' | 'patchSourcePath' | 'mode'>;

export interface ExportedSettingsBundle {
  format: typeof SETTINGS_BUNDLE_FORMAT;
  version: number;
  exportedAt: string;
  league?: string;
  filter: ShareableFilterSettings;
  uiState?: ShareableUiState;
}

export type SettingsImportMode = 'replace' | 'merge';

export interface SettingsBundleSummary {
  sourceFormat: 'bundle' | 'raw-config';
  version: number | null;
  exportedAt: string | null;
  league: string | null;
  filterName: string | null;
  strictness: StrictnessPreset | null;
  tiersCount: number;
  levelStagesCount: number;
  groupRulesCount: number;
  itemRulesCount: number;
  stylePresetsCount: number;
  baseListOverridesCount: number;
  hasGearRules: boolean;
  uiStateKeysCount?: number;
}

export interface NormalizedSettingsImport {
  league?: string;
  filter: Partial<ShareableFilterSettings>;
  uiState?: ShareableUiState;
}

const VALID_STRICTNESS = new Set<StrictnessPreset>(['soft', 'semi-strict', 'strict', 'very-strict']);
const VALID_TIERS = new Set<TierId>(['S', 'A', 'B', 'C', 'D', 'HIDE']);
const VALID_UNITS = new Set<PriceUnit>(['divine', 'chaos', 'exalted']);
const VALID_BASE_CATEGORIES: BaseListCategory[] = ['rings', 'amuletsBelts', 'weapons', 'armour'];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function buildSettingsExportFilename(filterName?: string, now = new Date()): string {
  const cleanName = (filterName ?? 'PoE2MarketSync')
    .replace(/\.filter$/i, '')
    .replace(/[^a-z0-9_-]+/gi, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const stamp = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}_${pad2(now.getHours())}-${pad2(now.getMinutes())}`;
  return `poe2-settings_${cleanName || 'filter'}_${stamp}.json`;
}

/**
 * Builds a portable JSON bundle safe to share with other users.
 * Machine-specific paths, secrets (poeSessId), port, and local runtime flags are intentionally omitted.
 */
export function buildExportBundle(
  config: AppConfig,
  now = new Date(),
  uiState?: ShareableUiState
): ExportedSettingsBundle {
  const {
    outputDirectory: _outDir,
    patchSourcePath: _patchPath,
    mode: _mode,
    ...shareableFilter
  } = deepClone(config.filter);

  const sanitizedUi = sanitizeUiState(uiState);

  return {
    format: SETTINGS_BUNDLE_FORMAT,
    version: SETTINGS_BUNDLE_VERSION,
    exportedAt: now.toISOString(),
    league: config.league,
    filter: shareableFilter,
    ...(sanitizedUi && Object.keys(sanitizedUi).length > 0 ? { uiState: sanitizedUi } : {})
  };
}

function sanitizeUiState(value: unknown): ShareableUiState | undefined {
  if (!isPlainObject(value)) return undefined;
  const allowed = new Set<string>(SHAREABLE_UI_STORAGE_KEYS);
  const out: ShareableUiState = {};
  for (const [k, v] of Object.entries(value)) {
    if (!allowed.has(k) || v === undefined) continue;
    out[k as keyof ShareableUiState] = deepClone(v);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeThreshold(value: unknown): { value: number; unit: PriceUnit } | undefined {
  if (!isPlainObject(value)) return undefined;
  if (typeof value.value !== 'number' || !Number.isFinite(value.value) || value.value < 0) return undefined;
  if (typeof value.unit !== 'string' || !VALID_UNITS.has(value.unit as PriceUnit)) return undefined;
  return { value: value.value, unit: value.unit as PriceUnit };
}

function sanitizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

function sanitizeBaseLists(value: unknown): CustomBaseLists {
  if (!isPlainObject(value)) return {};
  const out: CustomBaseLists = {};
  for (const cat of VALID_BASE_CATEGORIES) {
    const entry = value[cat];
    if (!isPlainObject(entry)) continue;
    const added = sanitizeStringArray(entry.added);
    const removed = sanitizeStringArray(entry.removed);
    if (added.length > 0 || removed.length > 0) {
      out[cat] = { added, removed };
    }
  }
  return out;
}

function countBaseListOverrides(baseLists: CustomBaseLists | undefined): number {
  if (!baseLists) return 0;
  let total = 0;
  for (const cat of VALID_BASE_CATEGORIES) {
    const entry = baseLists[cat];
    if (entry) {
      total += entry.added.length + entry.removed.length;
    }
  }
  return total;
}

function sanitizeTiers(value: unknown): TierConfig[] | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  const result: TierConfig[] = [];
  for (const raw of value) {
    if (!isPlainObject(raw)) {
      throw new Error('Некорректный элемент в списке тиров (tiers).');
    }
    if (typeof raw.id !== 'string' || !VALID_TIERS.has(raw.id as TierId)) {
      throw new Error(`Неизвестный тир: ${String(raw.id)}`);
    }
    if (typeof raw.unit !== 'string' || !VALID_UNITS.has(raw.unit as PriceUnit)) {
      throw new Error(`Некорректная валюта в тире ${raw.id}: ${String(raw.unit)}`);
    }
    if (typeof raw.minValue !== 'number' || !Number.isFinite(raw.minValue)) {
      throw new Error(`Некорректный порог цены в тире ${raw.id}.`);
    }
    if (raw.action !== 'Show' && raw.action !== 'Hide') {
      throw new Error(`Некорректное действие в тире ${raw.id}: ${String(raw.action)}`);
    }
    result.push(deepClone(raw) as unknown as TierConfig);
  }
  return result;
}

/**
 * Validates and normalizes an uploaded settings file.
 * Supports both the exported settings bundle format and a raw config.json object.
 */
export function parseSettingsBundle(raw: unknown): {
  bundle: NormalizedSettingsImport;
  summary: SettingsBundleSummary;
} {
  if (!isPlainObject(raw)) {
    throw new Error('Файл настроек должен быть JSON-объектом.');
  }

  let sourceFormat: 'bundle' | 'raw-config';
  let version: number | null = null;
  let exportedAt: string | null = null;

  if (raw.format === SETTINGS_BUNDLE_FORMAT) {
    sourceFormat = 'bundle';
    if (typeof raw.version === 'number') version = raw.version;
    if (typeof raw.exportedAt === 'string') exportedAt = raw.exportedAt;
  } else if (isPlainObject(raw.filter)) {
    sourceFormat = 'raw-config';
  } else {
    throw new Error(
      'Файл не похож на настройки PoE 2 Market Filter (отсутствует поле "filter" или неверный формат).'
    );
  }

  const rawFilter = raw.filter;
  if (!isPlainObject(rawFilter)) {
    throw new Error('Поле "filter" должно быть JSON-объектом.');
  }

  const filter: Partial<ShareableFilterSettings> = {};

  if (typeof rawFilter.filterName === 'string' && rawFilter.filterName.trim()) {
    filter.filterName = rawFilter.filterName.trim();
  }
  if (typeof rawFilter.appendDateTime === 'boolean') {
    filter.appendDateTime = rawFilter.appendDateTime;
  }
  if (typeof rawFilter.useTierListMode === 'boolean') {
    filter.useTierListMode = rawFilter.useTierListMode;
  }
  if (typeof rawFilter.classicHighlightTheme === 'boolean') {
    filter.classicHighlightTheme = rawFilter.classicHighlightTheme;
  }
  if (typeof rawFilter.strictness === 'string' && VALID_STRICTNESS.has(rawFilter.strictness as StrictnessPreset)) {
    filter.strictness = rawFilter.strictness as StrictnessPreset;
  }
  if (typeof rawFilter.autoLevelScaling === 'boolean') {
    filter.autoLevelScaling = rawFilter.autoLevelScaling;
  }
  if (typeof rawFilter.promoteCuratedUniques === 'boolean') {
    filter.promoteCuratedUniques = rawFilter.promoteCuratedUniques;
  }
  if (typeof rawFilter.hideUniquesBelowHighlight === 'boolean') {
    filter.hideUniquesBelowHighlight = rawFilter.hideUniquesBelowHighlight;
  }

  const currHl = sanitizeThreshold(rawFilter.currencyHighlightThreshold);
  if (currHl) filter.currencyHighlightThreshold = currHl;

  const hl = sanitizeThreshold(rawFilter.highlightThreshold);
  if (hl) filter.highlightThreshold = hl;

  const numericKeys = [
    'minWaystoneTier',
    'minRareItemLevel',
    'minCraftingBaseItemLevel',
    'minUncutGemLevel',
    'minGoldStack'
  ] as const;
  for (const key of numericKeys) {
    const val = rawFilter[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      filter[key] = val;
    }
  }

  if (rawFilter.tiers !== undefined) {
    const tiers = sanitizeTiers(rawFilter.tiers);
    if (tiers) filter.tiers = tiers;
  }

  if (rawFilter.levelStages !== undefined) {
    if (!Array.isArray(rawFilter.levelStages)) {
      throw new Error('Поле "filter.levelStages" должно быть массивом.');
    }
    filter.levelStages = deepClone(rawFilter.levelStages.filter(isPlainObject)) as unknown as LevelStageRule[];
  }

  if (rawFilter.groupRules !== undefined) {
    if (!isPlainObject(rawFilter.groupRules)) {
      throw new Error('Поле "filter.groupRules" должно быть объектом.');
    }
    const cleanGroups: Partial<Record<FilterGroupKey, GroupRule>> = {};
    for (const [k, v] of Object.entries(rawFilter.groupRules)) {
      if (isPlainObject(v)) {
        cleanGroups[k as FilterGroupKey] = deepClone(v) as unknown as GroupRule;
      }
    }
    filter.groupRules = cleanGroups;
  }

  if (rawFilter.itemRules !== undefined) {
    if (!isPlainObject(rawFilter.itemRules)) {
      throw new Error('Поле "filter.itemRules" должно быть объектом.');
    }
    const cleanItems: Record<string, ItemOverrideRule> = {};
    for (const [k, v] of Object.entries(rawFilter.itemRules)) {
      if (isPlainObject(v) && typeof v.key === 'string') {
        cleanItems[k] = deepClone(v) as unknown as ItemOverrideRule;
      }
    }
    filter.itemRules = cleanItems;
  }

  if (rawFilter.stylePresets !== undefined) {
    if (!Array.isArray(rawFilter.stylePresets)) {
      throw new Error('Поле "filter.stylePresets" должно быть массивом.');
    }
    filter.stylePresets = deepClone(
      rawFilter.stylePresets.filter(
        (p) => isPlainObject(p) && typeof p.id === 'string' && typeof p.name === 'string' && isPlainObject(p.customStyle)
      )
    ) as unknown as StylePreset[];
  }

  if (rawFilter.gearRules !== undefined) {
    if (!isPlainObject(rawFilter.gearRules)) {
      throw new Error('Поле "filter.gearRules" должно быть объектом.');
    }
    filter.gearRules = deepClone(rawFilter.gearRules) as unknown as GearRulesSettings;
  }

  if (rawFilter.gearTiers !== undefined) {
    if (!Array.isArray(rawFilter.gearTiers)) {
      throw new Error('Поле "filter.gearTiers" должно быть массивом.');
    }
    filter.gearTiers = deepClone(rawFilter.gearTiers.filter(isPlainObject)) as unknown as GearTierConfig[];
  }

  if (rawFilter.tierListStyles !== undefined) {
    if (!isPlainObject(rawFilter.tierListStyles)) {
      throw new Error('Поле "filter.tierListStyles" должно быть объектом.');
    }
    filter.tierListStyles = deepClone(rawFilter.tierListStyles) as unknown as TierListStylesConfig;
  }

  if (rawFilter.baseLists !== undefined) {
    if (!isPlainObject(rawFilter.baseLists)) {
      throw new Error('Поле "filter.baseLists" должно быть объектом.');
    }
    filter.baseLists = sanitizeBaseLists(rawFilter.baseLists);
  }

  if (rawFilter.hiddenItemsStyle !== undefined) {
    if (!isPlainObject(rawFilter.hiddenItemsStyle)) {
      throw new Error('Поле "filter.hiddenItemsStyle" должно быть объектом.');
    }
    filter.hiddenItemsStyle = deepClone(rawFilter.hiddenItemsStyle) as unknown as HiddenItemsStyleConfig;
  }

  if (Object.keys(filter).length === 0) {
    throw new Error('В файле не найдено ни одной настройки фильтра.');
  }

  const league = typeof raw.league === 'string' && raw.league.trim() ? raw.league.trim() : undefined;
  const uiState = sanitizeUiState(raw.uiState);

  const summary: SettingsBundleSummary = {
    sourceFormat,
    version,
    exportedAt,
    league: league ?? null,
    filterName: filter.filterName ?? null,
    strictness: filter.strictness ?? null,
    tiersCount: filter.tiers?.length ?? 0,
    levelStagesCount: filter.levelStages?.length ?? 0,
    groupRulesCount: Object.keys(filter.groupRules ?? {}).length,
    itemRulesCount: Object.keys(filter.itemRules ?? {}).length,
    stylePresetsCount: filter.stylePresets?.length ?? 0,
    baseListOverridesCount: countBaseListOverrides(filter.baseLists),
    hasGearRules: Boolean(filter.gearRules),
    uiStateKeysCount: uiState ? Object.keys(uiState).length : 0
    // Note: poeSessId, outputDirectory, patchSourcePath, port, mode are never imported.
  };

  return {
    bundle: { league, filter, ...(uiState ? { uiState } : {}) },
    summary
  };
}

function mergeBaseListOverride(
  existing: BaseListOverride | undefined,
  incoming: BaseListOverride | undefined
): BaseListOverride | undefined {
  if (!incoming) return existing ? deepClone(existing) : undefined;
  const incomingAdded = new Set(incoming.added);
  const incomingRemoved = new Set(incoming.removed);

  const added = new Set<string>(existing?.added ?? []);
  const removed = new Set<string>(existing?.removed ?? []);

  for (const item of incomingAdded) {
    removed.delete(item);
    added.add(item);
  }
  for (const item of incomingRemoved) {
    added.delete(item);
    removed.add(item);
  }

  if (added.size === 0 && removed.size === 0) return undefined;
  return {
    added: Array.from(added),
    removed: Array.from(removed)
  };
}

function mergeBaseLists(
  existing: CustomBaseLists | undefined,
  incoming: CustomBaseLists | undefined
): CustomBaseLists {
  if (!incoming) return deepClone(existing ?? {});
  const merged: CustomBaseLists = {};
  for (const cat of VALID_BASE_CATEGORIES) {
    const entry = mergeBaseListOverride(existing?.[cat], incoming[cat]);
    if (entry) {
      merged[cat] = entry;
    }
  }
  return merged;
}

function mergeStylePresets(
  existing: StylePreset[] | undefined,
  incoming: StylePreset[] | undefined
): StylePreset[] {
  const base = deepClone(Array.isArray(existing) ? existing : createDefaultStylePresets());
  if (!incoming || incoming.length === 0) return base;

  const indexById = new Map(base.map((p, idx) => [p.id, idx]));
  for (const preset of incoming) {
    const copy = deepClone(preset);
    const existingIdx = indexById.get(copy.id);
    if (existingIdx !== undefined) {
      base[existingIdx] = copy;
    } else {
      indexById.set(copy.id, base.length);
      base.push(copy);
    }
  }
  return base;
}

/**
 * Produces a ConfigManager.update() patch applying an imported settings bundle
 * while strictly preserving local secrets and machine-specific paths/settings.
 */
export function applySettingsImport(
  current: AppConfig,
  imported: NormalizedSettingsImport,
  options: { mode: SettingsImportMode; applyLeague: boolean }
): Partial<AppConfig> {
  const incoming = imported.filter;
  const isReplace = options.mode === 'replace';

  const nextStrictness = incoming.strictness ?? current.filter.strictness;

  const nextFilter: FilterSettings = {
    ...current.filter,
    ...incoming,
    // Always preserve machine-specific output settings
    mode: current.filter.mode,
    outputDirectory: current.filter.outputDirectory,
    patchSourcePath: current.filter.patchSourcePath,
    strictness: nextStrictness,
    tiers: incoming.tiers ? deepClone(incoming.tiers) : current.filter.tiers,
    levelStages:
      incoming.levelStages && incoming.levelStages.length > 0
        ? deepClone(incoming.levelStages)
        : current.filter.levelStages.length > 0
          ? current.filter.levelStages
          : createDefaultLevelStages(nextStrictness),
    gearRules: incoming.gearRules
      ? {
          ...createDefaultGearRules(),
          ...(isReplace ? {} : (current.filter.gearRules ?? {})),
          ...deepClone(incoming.gearRules)
        }
      : (current.filter.gearRules ?? createDefaultGearRules()),
    gearTiers:
      incoming.gearTiers && incoming.gearTiers.length > 0
        ? deepClone(incoming.gearTiers)
        : current.filter.gearTiers && current.filter.gearTiers.length > 0
          ? current.filter.gearTiers
          : createDefaultGearTiers(),
    tierListStyles: incoming.tierListStyles
      ? isReplace
        ? deepClone(incoming.tierListStyles)
        : {
            ...(current.filter.tierListStyles ?? {}),
            ...deepClone(incoming.tierListStyles),
            special: {
              ...current.filter.tierListStyles?.special,
              ...deepClone(incoming.tierListStyles.special ?? {})
            }
          }
      : current.filter.tierListStyles,
    groupRules: isReplace
      ? deepClone(incoming.groupRules ?? {})
      : {
          ...(current.filter.groupRules ?? {}),
          ...deepClone(incoming.groupRules ?? {})
        },
    itemRules: isReplace
      ? deepClone(incoming.itemRules ?? {})
      : {
          ...(current.filter.itemRules ?? {}),
          ...deepClone(incoming.itemRules ?? {})
        },
    baseLists: isReplace
      ? deepClone(incoming.baseLists ?? {})
      : mergeBaseLists(current.filter.baseLists, incoming.baseLists),
    hiddenItemsStyle: incoming.hiddenItemsStyle
      ? deepClone(incoming.hiddenItemsStyle)
      : isReplace
        ? undefined
        : current.filter.hiddenItemsStyle,
    stylePresets: isReplace
      ? Array.isArray(incoming.stylePresets)
        ? deepClone(incoming.stylePresets)
        : createDefaultStylePresets()
      : mergeStylePresets(current.filter.stylePresets, incoming.stylePresets)
  };

  const patch: Partial<AppConfig> = {
    filter: nextFilter
  };

  if (options.applyLeague && imported.league) {
    patch.league = imported.league;
  }

  return patch;
}
