export type TierId = 'S' | 'A' | 'B' | 'C' | 'D' | 'HIDE';

export type PriceUnit = 'divine' | 'chaos' | 'exalted';

export type StrictnessPreset = 'soft' | 'semi-strict' | 'strict' | 'very-strict';

export type RgbaColor = [number, number, number, number];

export type FilterEffectColor =
  | 'Red'
  | 'Green'
  | 'Blue'
  | 'Brown'
  | 'White'
  | 'Yellow'
  | 'Cyan'
  | 'Grey'
  | 'Orange'
  | 'Pink'
  | 'Purple';

export type MinimapShape =
  | 'Circle'
  | 'Diamond'
  | 'Hexagon'
  | 'Pentagon'
  | 'Square'
  | 'Star'
  | 'Triangle'
  | 'Cross'
  | 'Moon'
  | 'Kite'
  | 'Raindrop'
  | 'UpsideDownHouse';

export interface MinimapIconConfig {
  size: 0 | 1 | 2;
  color: FilterEffectColor;
  shape: MinimapShape;
}

export interface AlertSoundConfig {
  id: number;
  volume: number;
}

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
  minimapIcon?: MinimapIconConfig;
  alertSound?: AlertSoundConfig;
  disableDropSound?: boolean;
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

export type RuleVisibility = 'auto' | 'show' | 'hide';

export type FilterGroupKey =
  | MarketCategory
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
  highlightRareModTier: number; // 0 = off, 3/4/5 = UnidentifiedItemTier >= N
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
  minRareTierHighlight: number; // 0 = off, 3/4/5 = UnidentifiedItemTier >= N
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

export interface TierListStylesConfig {
  special?: import('./specialStyles.js').SpecialStyles;
  gemsByTier?: boolean;
  uniques?: Partial<Record<'excellent' | 'good' | 'class_specific' | 'potential' | 'restricted' | 'other', TierListStyleEntry>>;
  chanceBases?: Partial<Record<'favourite' | 'potential' | 'potential_class' | 'other', TierListStyleEntry>>;
  gearBases?: Partial<Record<'master' | 'elite' | 'expert' | 'advanced' | 'basic', TierListStyleEntry>>;
  jewelleryBases?: Partial<Record<'excellent' | 'good' | 'special' | 'other', TierListStyleEntry>>;
  items?: Partial<Record<'S' | 'A' | 'B' | 'C' | 'D' | 'E', TierListStyleEntry>>;
  unknownFallback?: UnknownItemsFallbackConfig;
}

export interface FilterSettings {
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
}

export interface AppConfig {
  league: string;
  port: number;
  autoSyncMinutes: number;
  cacheTtlMinutes: number;
  clipboardWatcherEnabled: boolean;
  toastNotificationsEnabled: boolean;
  poeSessId: string;
  filter: FilterSettings;
}

export type MarketSource = 'poe.ninja' | 'poe2scout';

export type MarketCategory =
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
  | 'other';

export interface MarketItem {
  id: string;
  name: string;
  ruName?: string;
  baseType: string;
  ruBaseType?: string;
  category: MarketCategory;
  rawCategory: string;
  itemKind: 'currency' | 'unique' | 'gem' | 'fragment' | 'other';
  exaltedValue: number;
  divineValue: number;
  chaosValue: number;
  volume: number | null;
  change7d: number | null;
  sparkline: number[];
  iconUrl: string | null;
  source: MarketSource;
  secondarySource?: MarketSource;
  gemLevel?: number;
  isChanceable?: boolean;
  verifiedInGame?: boolean;
}

export interface ExchangeRates {
  divineInExalted: number;
  divineInChaos: number;
  chaosInExalted: number;
}

export interface MarketSnapshot {
  league: string;
  updatedAt: string;
  rates: ExchangeRates;
  items: MarketItem[];
  sourcesStatus: {
    poeNinjaOk: boolean;
    poe2ScoutOk: boolean;
    warnings: string[];
  };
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

export interface FilterGenerationResult {
  writtenPaths: string[];
  backupPath?: string;
  generatedAt: string;
  filterText: string;
  stats: {
    totalMarketItems: number;
    tierCounts: Record<TierId, number>;
    ambiguousUniqueBases: number;
    blockCount: number;
    validationErrors: string[];
  };
  ambiguousUniques: UniqueBaseGroup[];
}

export interface ParsedMod {
  raw: string;
  section: 'implicit' | 'explicit' | 'rune' | 'enchant' | 'fractured' | 'desecrated';
  normalizedTemplate: string;
  numbers: number[];
}

export interface ParsedPoeItem {
  rawText: string;
  itemClass: string;
  rarity: 'Normal' | 'Magic' | 'Rare' | 'Unique' | 'Currency' | 'Gem' | 'Unknown';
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
  mods: ParsedMod[];
}

export interface MarketComparisonMatch {
  item: MarketItem;
  matchType: 'exact_name' | 'base_type_unique' | 'uncut_gem_level';
  stackTotalExalted?: number;
  stackTotalDivine?: number;
}

export interface PriceCheckResult {
  id: string;
  checkedAt: string;
  source: 'clipboard' | 'manual';
  parsed: ParsedPoeItem;
  marketMatches: MarketComparisonMatch[];
  ambiguousUniqueGroup?: UniqueBaseGroup;
  tradeSearchUrl: string;
  assignedFilterTier?: TierId;
  notes: string[];
}
