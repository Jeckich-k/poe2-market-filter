export type TierId = 'S' | 'A' | 'B' | 'C' | 'D' | 'HIDE';
export type ItemLanguage = 'en' | 'ru';
export type StrictnessPreset = 'soft' | 'semi-strict' | 'strict' | 'very-strict';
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

export type RgbaColor = [number, number, number, number];
export type RuleVisibility = 'auto' | 'show' | 'hide';

export type FilterGroupKey =
  | 'currency'
  | 'fragments'
  | 'runes'
  | 'soul_cores'
  | 'essences'
  | 'ritual'
  | 'breach'
  | 'delirium'
  | 'expedition'
  | 'abyss'
  | 'uncut_gems'
  | 'lineage_gems'
  | 'idols'
  | 'uniques'
  | 'other'
  | 'waystones'
  | 'tablets_keys'
  | 'relics'
  | 'jewels'
  | 'gold'
  | 'multi_socket'
  | 'high_quality'
  | 'crafting_bases'
  | 'rares'
  | 'normal_magic';

export interface MinimapIconConfig {
  size: 0 | 1 | 2;
  color: string;
  shape: string;
}

export interface AlertSoundConfig {
  id: number;
  volume: number;
}

export interface CustomItemStyle {
  textColor?: RgbaColor;
  borderColor?: RgbaColor;
  backgroundColor?: RgbaColor;
  fontSize?: number;
  playEffect?: string;
  minimapIcon?: MinimapIconConfig | null;
  alertSound?: AlertSoundConfig | null;
  disableDropSound?: boolean;
}

export interface GroupRule {
  visibility: RuleVisibility;
  customStyle?: CustomItemStyle;
}

export interface ItemOverrideRule {
  key: string;
  name: string;
  baseType: string;
  kind: 'currency' | 'unique' | 'gem' | 'fragment' | 'other';
  gemLevel?: number;
  rarity?: 'Any' | 'Unique' | 'Normal' | 'Magic' | 'Rare';
  visibility: RuleVisibility;
  tierOverride?: TierId;
  minItemLevel?: number;
  maxItemLevel?: number;
  minAreaLevel?: number;
  maxAreaLevel?: number;
  minStackSize?: number;
  minQuality?: number;
  minSockets?: number;
  minPrice?: {
    value: number;
    unit: PriceUnit;
  };
  customStyle?: CustomItemStyle;
}

export interface StylePreset {
  id: string;
  name: string;
  visibility?: RuleVisibility;
  tierOverride?: TierId;
  minPrice?: {
    value: number;
    unit: PriceUnit;
  };
  minItemLevel?: number;
  maxItemLevel?: number;
  minAreaLevel?: number;
  maxAreaLevel?: number;
  minStackSize?: number;
  minQuality?: number;
  minSockets?: number;
  customStyle: CustomItemStyle;
}

export type PriceUnit = 'divine' | 'chaos' | 'exalted';

export interface TierConfig {
  id: TierId;
  label: string;
  unit: PriceUnit;
  minValue: number;
  action: 'Show' | 'Hide';
  fontSize: number;
  textColor: RgbaColor;
  borderColor: RgbaColor;
  backgroundColor: RgbaColor;
  playEffect?: string;
  minimapIcon?: { size: 0 | 1 | 2; color: string; shape: string };
  alertSound?: { id: number; volume: number };
  disableDropSound?: boolean;
}

export interface LevelStageRule {
  id: string;
  label: string;
  minAreaLevel: number;
  maxAreaLevel: number | null;
  minMarketExalted: number;
  minWaystoneTier: number;
  minUncutGemLevel: number;
  minGoldStack: number;
  minRareItemLevel: number;
  minCraftingBaseIlvl: number;
  highlightRareModTier: number;
}

export type ItemSlotKey =
  | 'rings'
  | 'amulets'
  | 'belts'
  | 'helmets'
  | 'body_armours'
  | 'gloves'
  | 'boots'
  | 'weapons'
  | 'offhands'
  | 'flasks'
  | 'charms'
  | 'jewels';

export type SlotRarityFilter = 'all' | 'normal' | 'magic' | 'rare' | 'magic_rare';

export interface SlotItemLevelRule {
  enabled: boolean;
  minItemLevel: number;
  rarity: SlotRarityFilter;
  onlyGoodBases?: boolean;
}

export interface SelectedBaseHighlightConfig {
  enabled: boolean;
  minItemLevel: number;
  onlySelectedBases?: boolean;
  customStyle: CustomItemStyle;
}

export interface CraftingHighlightConfig {
  enabled: boolean;
  minItemLevel: number;
  minDefencePercentile: number;
  onlySelectedBases: boolean;
  customStyle: CustomItemStyle;
}

export interface QuestItemsHighlightConfig {
  enabled: boolean;
  customStyle: CustomItemStyle;
}

export interface ChanceBasesHighlightConfig {
  enabled: boolean;
  minUniqueDivine: number;
  onlySelectedBases: boolean;
  customStyle: CustomItemStyle;
}

export interface ExceptionalHighlightConfig {
  enabled: boolean;
  minItemLevel: number;
  minQuality: number;
  onlySelectedBases: boolean;
  customStyle: CustomItemStyle;
}

export interface GearRulesSettings {
  minGearItemLevel: number;
  hideBelowItemLevel: boolean;
  minNormalItemLevel?: number;
  showAllNormal?: boolean;
  minMagicItemLevel?: number;
  showAllMagic?: boolean;
  minRareItemLevel: number;
  minRareTierHighlight: number;
  showAllRares: boolean;
  showMagicRareRings: boolean;
  minMagicRareRingIlvl: number;
  minTopCraftingBaseIlvl: number;
  minJewelleryCraftIlvl: number;
  minBreachRingIlvl: number;
  minSocketGearIlvl: number;
  minQualityPercent: number;
  minQualityIlvl: number;
  showFlasks: boolean;
  showLifeFlasks?: boolean;
  showManaFlasks?: boolean;
  minFlaskIlvl: number;
  minTrialIlvl: number;
  showChanceBases: boolean;
  minChanceUniqueDivine?: number;
  chanceBeltBases: string[];
  onlySelectedGearTiers?: boolean;
  selectedNormalBases?: string[];
  normalBaseHighlight?: SelectedBaseHighlightConfig;
  magicBaseHighlight?: SelectedBaseHighlightConfig;
  craftingHighlight?: CraftingHighlightConfig;
  questItemsHighlight?: QuestItemsHighlightConfig;
  chanceBasesHighlight?: ChanceBasesHighlightConfig;
  exceptionalHighlight?: ExceptionalHighlightConfig;
  slotRules?: Partial<Record<ItemSlotKey, SlotItemLevelRule>>;
}

export interface BaseListOverride {
  added: string[];
  removed: string[];
}

export type BaseListCategory = 'rings' | 'amuletsBelts' | 'weapons' | 'armour';

export type CustomBaseLists = Partial<Record<BaseListCategory, BaseListOverride>>;

export type GearTierId = 'T5' | 'T4' | 'T3' | 'T2';

export interface GearTierConfig {
  id: GearTierId;
  label: string;
  minUnidentifiedTier: 2 | 3 | 4 | 5;
  minItemLevel: number;
  action: 'Show' | 'Hide';
  onlyGoodBases: boolean;
  onlySelectedBases?: boolean;
  fontSize: number;
  textColor: RgbaColor;
  borderColor: RgbaColor;
  backgroundColor: RgbaColor;
  playEffect?: string;
  minimapIcon?: MinimapIconConfig | null;
  alertSound?: AlertSoundConfig | null;
}

export type BelowLevelMode = 'small_gray' | 'custom' | 'hide' | 'default';

export interface TierListStyleEntry {
  hidden: boolean;
  customStyle: CustomItemStyle;
  minItemLevel?: number;
  maxItemLevel?: number;
  minAreaLevel?: number;
  maxAreaLevel?: number;
  belowLevelMode?: BelowLevelMode;
  belowLevelStyle?: CustomItemStyle;
}

export interface UnknownItemsFallbackConfig {
  enabled?: boolean;
  includeUnlistedGear?: boolean;
  customStyle?: CustomItemStyle;
}

export interface HiddenItemsStyleConfig {
  enabled: boolean;
  fontSize: number;
  keepNativeTextColor?: boolean;
  textOpacity?: number;
  borderOpacity: number;
  backgroundOpacity: number;
  textColor?: RgbaColor;
  borderColor?: RgbaColor;
  backgroundColor?: RgbaColor;
}

export interface FilterDirectoryInfo {
  defaultDir: string;
  defaultDirExists: boolean;
  outputDirectory: string;
  outputDirectoryExists: boolean;
}

export interface TierListStylesConfig {
  special?: import('../src/config/specialStyles').SpecialStyles;
  gemsByTier?: boolean;
  uniques?: Partial<Record<'excellent' | 'good' | 'class_specific' | 'potential' | 'restricted' | 'other', TierListStyleEntry>>;
  chanceBases?: Partial<Record<'favourite' | 'potential' | 'potential_class' | 'other', TierListStyleEntry>>;
  gearBases?: Partial<Record<'master' | 'elite' | 'expert' | 'advanced' | 'basic', TierListStyleEntry>>;
  jewelleryBases?: Partial<Record<'excellent' | 'good' | 'special' | 'other', TierListStyleEntry>>;
  items?: Partial<Record<'S' | 'A' | 'B' | 'C' | 'D' | 'E', TierListStyleEntry>>;
  unknownFallback?: UnknownItemsFallbackConfig;
}

export interface PublicAppConfig {
  league: string;
  port: number;
  autoSyncMinutes: number;
  cacheTtlMinutes: number;
  clipboardWatcherEnabled: boolean;
  toastNotificationsEnabled: boolean;
  hasPoeSessId: boolean;
  filter: {
    filterName: string;
    appendDateTime?: boolean;
    useTierListMode?: boolean;
    tierListStyles?: TierListStylesConfig;
    mode: 'standalone' | 'patch';
    outputDirectory: string;
    patchSourcePath: string;
    strictness: StrictnessPreset;
    classicHighlightTheme?: boolean;
    autoLevelScaling: boolean;
    promoteCuratedUniques?: boolean;
    hideUniquesBelowHighlight?: boolean;
    currencyHighlightThreshold?: {
      value: number;
      unit: PriceUnit;
    };
    highlightThreshold: {
      value: number;
      unit: PriceUnit;
    };
    levelStages: LevelStageRule[];
    minWaystoneTier: number;
    minRareItemLevel: number;
    minCraftingBaseItemLevel: number;
    minUncutGemLevel: number;
    minGoldStack: number;
    hiddenItemsStyle?: HiddenItemsStyleConfig;
    gearRules?: GearRulesSettings;
    gearTiers?: GearTierConfig[];
    baseLists?: CustomBaseLists;
    tiers: TierConfig[];
    stylePresets?: StylePreset[];
    groupRules: Partial<Record<FilterGroupKey, GroupRule>>;
    itemRules: Record<string, ItemOverrideRule>;
  };
}

export interface ExchangeRates {
  divineInExalted: number;
  divineInChaos: number;
  chaosInExalted: number;
}

export interface SnapshotSummary {
  league: string;
  updatedAt: string;
  rates: ExchangeRates;
  itemCount: number;
  sourcesStatus: {
    poeNinjaOk: boolean;
    poe2ScoutOk: boolean;
    warnings: string[];
  };
}

export interface FilterResultSummary {
  writtenPaths: string[];
  backupPath?: string;
  generatedAt: string;
  stats: {
    totalMarketItems: number;
    tierCounts: Record<TierId, number>;
    ambiguousUniqueBases: number;
    blockCount: number;
    validationErrors: string[];
  };
  ambiguousUniques: UniqueBaseGroup[];
}

export interface ParsedFilterStyle {
  fontSize: number;
  textColor: RgbaColor;
  borderColor: RgbaColor;
  backgroundColor: RgbaColor;
  playEffect?: string;
  minimapIcon?: { size: 0 | 1 | 2; color: string; shape: string };
  alertSound?: { id: number; volume: number };
  disableDropSound?: boolean;
}

export interface ItemInGameEvaluation {
  action: 'Show' | 'Hide';
  isHighlighted: boolean;
  reason: string;
  style: ParsedFilterStyle;
}

export interface StaticHighlightRule {
  section: string;
  comment: string;
  conditions: string[];
  style: ParsedFilterStyle;
}

export interface MarketItemRow {
  id: string;
  name: string;
  ruName?: string;
  baseType: string;
  ruBaseType?: string;
  category: string;
  rawCategory: string;
  itemKind: 'currency' | 'unique' | 'gem' | 'fragment' | 'other';
  gemLevel?: number;
  exaltedValue: number;
  divineValue: number;
  chaosValue: number;
  volume: number | null;
  change7d: number | null;
  sparkline?: number[];
  iconUrl: string | null;
  source: string;
  secondarySource?: string;
  tier: TierId;
  ruleKey: string;
  itemRule: ItemOverrideRule | null;
  groupRule: GroupRule | null;
  inGame?: ItemInGameEvaluation | null;
  baseHidden?: boolean;
  sharedBaseSiblings?: Array<{ name: string; ruName?: string; exaltedValue: number }>;
  hideAtAreaLevel?: number | null;
}

export interface UniqueBaseGroup {
  baseType: string;
  ruBaseType?: string;
  maxExaltedValue: number;
  maxDivineValue: number;
  assignedTier: TierId;
  isAmbiguous: boolean;
  uniques: Array<{
    name: string;
    ruName?: string;
    exaltedValue: number;
    divineValue: number;
    iconUrl: string | null;
  }>;
}

export interface MatchedTradeStat {
  id: string;
  text: string;
  type: string;
  parsedMod: {
    raw: string;
    section: string;
    normalizedTemplate: string;
    numbers: number[];
  };
  suggestedMin?: number;
}

export interface PriceCheckResult {
  id: string;
  checkedAt: string;
  source: 'clipboard' | 'manual';
  parsed: {
    rawText: string;
    itemClass: string;
    rarity: string;
    name: string;
    baseType: string;
    itemLevel: number | null;
    quality: number | null;
    sockets: string | null;
    stackSize: { current: number; max: number } | null;
    gemLevel: number | null;
    waystoneTier: number | null;
    corrupted: boolean;
    mirrored: boolean;
    unidentified: boolean;
    mods: Array<{
      raw: string;
      section: string;
      normalizedTemplate: string;
      numbers: number[];
    }>;
  };
  marketMatches: Array<{
    item: MarketItemRow;
    matchType: string;
    stackTotalExalted?: number;
    stackTotalDivine?: number;
  }>;
  ambiguousUniqueGroup?: UniqueBaseGroup;
  tradeSearchUrl: string;
  assignedFilterTier?: TierId;
  notes: string[];
  matchedStats: MatchedTradeStat[];
}

export interface TradeSearchResult {
  searchId: string;
  total: number;
  tradeUrl: string;
  listings: Array<{
    id: string;
    indexed: string;
    account: string;
    priceAmount: number;
    priceCurrency: string;
    itemName: string;
    itemType: string;
    ilvl: number;
    mods: string[];
  }>;
  summary: {
    minByCurrency: Record<string, number>;
    medianByCurrency: Record<string, number>;
  };
}
