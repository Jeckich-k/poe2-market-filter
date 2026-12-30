import type {
  CustomItemStyle,
  ExchangeRates,
  FilterGroupKey,
  GroupRule,
  ItemOverrideRule,
  LevelStageRule,
  MarketItem,
  PriceUnit,
  TierConfig,
  TierId,
  UniqueBaseGroup
} from '../config/types.js';

const TIER_PRIORITY: TierId[] = ['S', 'A', 'B', 'C', 'D', 'HIDE'];

export const CORE_KEEP_CURRENCIES = new Set([
  'Divine Orb',
  'Mirror of Kalandra',
  'Exalted Orb',
  'Chaos Orb',
  'Regal Orb',
  'Orb of Alchemy'
]);

/**
 * Curated PoE 2 build-enabling, high-roll/corruption, and meta-leveling uniques that stay
 * highlighted in B-Tier even if bulk floor listings dip below 5 Exalted.
 */
export const GOOD_VALUE_UNIQUES = new Set([
  "Ventor's Gamble",
  "Thief's Torment",
  'Polcirkeln',
  'Call of the Brotherhood',
  'The Everlasting Gaze',
  'Darkness Enthroned',
  "Meginord's Girdle",
  'Midnight Braid',
  "Ming's Heart",
  "Doryani's Prototype",
  'Enfolding Dawn',
  "Voll's Protector",
  "Greed's Embrace",
  'The Covenant',
  'Foxshade',
  'Ghostmarch',
  'Darkray Vectors',
  'Gravebind',
  'Thunderfist',
  'The Celestial Brace',
  'Lochtonial Caress',
  "Doedre's Tenure",
  'Blueflame Bracers',
  'Leer Cast',
  'Mind of the Council',
  'Abyssus',
  "Atziri's Disdain",
  'The Devouring Diadem',
  'The Three Dragons',
  'Oaksworn',
  "Saffell's Frame",
  'Crest of Ardura',
  'Quill Rain',
  'Widowhail',
  "Death's Harp",
  'Lifesprig',
  'Pillar of the Caged God',
  'Tangletongue',
  'Mjölner',
  'The Searing Touch',
  "Taryn's Shiver",
  'Sire of Shards',
  "Atziri's Rule",
  'The Unborn Lich',
  'The Dark Defiler',
  'Prism of Belief'
]);

/**
 * Returns the first AreaLevel at which an item below the stage's market threshold should hide,
 * or null if it remains valuable at every level up to endgame.
 */
export function findHideStartAreaLevel(
  exaltedValue: number,
  stages: LevelStageRule[]
): number | null {
  const sorted = [...stages].sort((a, b) => a.minAreaLevel - b.minAreaLevel);
  for (const stage of sorted) {
    if (stage.minMarketExalted > 0 && exaltedValue < stage.minMarketExalted) {
      return stage.minAreaLevel;
    }
  }
  return null;
}

export function itemRuleKey(
  item: Pick<MarketItem, 'itemKind' | 'category' | 'name' | 'baseType' | 'gemLevel'>
): string {
  if (item.itemKind === 'unique') {
    return `unique:${item.name.trim()}`;
  }
  if (item.category === 'uncut_gems' && typeof item.gemLevel === 'number') {
    return `gem:${item.baseType.trim()}|${item.gemLevel}`;
  }
  return `base:${item.baseType.trim()}`;
}

export function higherPriorityTier(a: TierId, b: TierId): TierId {
  return TIER_PRIORITY.indexOf(a) <= TIER_PRIORITY.indexOf(b) ? a : b;
}

/**
 * Converts any price (Exalted, Chaos, or Divine) to Exalted Orbs using live market rates.
 */
export function convertPriceToExalted(
  value: number,
  unit: PriceUnit,
  rates: ExchangeRates
): number {
  if (unit === 'divine') {
    return value * rates.divineInExalted;
  }
  if (unit === 'chaos') {
    return value * rates.chaosInExalted;
  }
  return value;
}

/**
 * Computes the effective Exalted value taking into account Exalted, Chaos, and Divine equivalents.
 */
export function getEffectiveExaltedValue(
  item: Pick<MarketItem, 'exaltedValue' | 'chaosValue' | 'divineValue'>,
  rates: ExchangeRates
): number {
  const fromEx = Number.isFinite(item.exaltedValue) ? item.exaltedValue : 0;
  const fromChaos =
    Number.isFinite(item.chaosValue) && rates.chaosInExalted > 0
      ? item.chaosValue * rates.chaosInExalted
      : 0;
  const fromDiv =
    Number.isFinite(item.divineValue) && rates.divineInExalted > 0
      ? item.divineValue * rates.divineInExalted
      : 0;
  return Math.max(fromEx, fromChaos, fromDiv);
}

/**
 * Converts a tier threshold (configured in Divine, Chaos, or Exalted) to Exalted Orbs.
 */
export function getTierThresholdExalted(tier: TierConfig, rates: ExchangeRates): number {
  return convertPriceToExalted(tier.minValue, tier.unit, rates);
}

/**
 * Resolves the highest matching tier for an Exalted value.
 */
export function resolveTier(
  exaltedValue: number,
  tiers: TierConfig[],
  rates: ExchangeRates
): TierId {
  const byId = new Map(tiers.map((t) => [t.id, t]));

  for (const tierId of TIER_PRIORITY) {
    if (tierId === 'HIDE') continue;
    const tier = byId.get(tierId);
    if (!tier) continue;
    if (exaltedValue >= getTierThresholdExalted(tier, rates)) {
      return tier.id;
    }
  }

  return 'HIDE';
}

export interface ExtendedUniqueBaseGroup extends UniqueBaseGroup {
  customStyle?: CustomItemStyle;
  forceShow?: boolean;
  forceHide?: boolean;
  hasChanceable?: boolean;
}

/**
 * Groups Unique items by BaseType and takes max(price) so shared bases never hide chase uniques,
 * while respecting per-item and group visibility/color overrides.
 */
export function groupUniquesByBaseType(
  items: MarketItem[],
  tiers: TierConfig[],
  rates: ExchangeRates,
  itemRules: Record<string, ItemOverrideRule> = {},
  groupRules: Partial<Record<FilterGroupKey, GroupRule>> = {},
  promoteCuratedUniques = false
): ExtendedUniqueBaseGroup[] {
  const map = new Map<string, MarketItem[]>();

  for (const item of items) {
    if (item.verifiedInGame === false) continue;
    if (item.itemKind !== 'unique' || !item.baseType) continue;
    const key = item.baseType.trim();
    const list = map.get(key) ?? [];
    list.push(item);
    map.set(key, list);
  }

  const groupRule = groupRules.uniques;
  const groups: ExtendedUniqueBaseGroup[] = [];

  for (const [baseType, uniques] of map.entries()) {
    const sorted = [...uniques].sort(
      (a, b) => getEffectiveExaltedValue(b, rates) - getEffectiveExaltedValue(a, rates)
    );
    const maxItem = sorted[0];
    const maxExaltedValue = getEffectiveExaltedValue(maxItem, rates);
    const baseRule = itemRules[`base:${baseType}`];
    const baseMatchesUnique = baseRule && (!baseRule.rarity || baseRule.rarity === 'Any' || baseRule.rarity === 'Unique');
    const baseForceHide = Boolean(baseMatchesUnique && baseRule?.visibility === 'hide');

    let anyVisible = false;
    let forceShow = false;
    let hasChanceable = false;
    let resolvedTier: TierId = 'HIDE';
    let customStyle: CustomItemStyle | undefined;

    const distinctMarketTiers = new Set<TierId>();

    if (!baseForceHide) {
      for (const u of sorted) {
        const uRule = itemRules[itemRuleKey(u)] ?? (baseMatchesUnique ? baseRule : undefined);
        const effectiveEx = getEffectiveExaltedValue(u, rates);
        const marketTier = resolveTier(effectiveEx, tiers, rates);
        distinctMarketTiers.add(marketTier);

        const minPriceEx = uRule?.minPrice
          ? convertPriceToExalted(uRule.minPrice.value, uRule.minPrice.unit, rates)
          : null;
        const ruleMeetsPrice = minPriceEx === null || effectiveEx >= minPriceEx;

        const effectiveVis = uRule?.visibility && uRule.visibility !== 'auto'
          ? (ruleMeetsPrice || uRule.visibility === 'hide' ? uRule.visibility : groupRule?.visibility ?? 'auto')
          : groupRule?.visibility ?? 'auto';

        if (effectiveVis === 'hide') {
          continue;
        }

        anyVisible = true;
        if (u.isChanceable) {
          hasChanceable = true;
        }
        if (effectiveVis === 'show') {
          forceShow = true;
        }

        let candidateTier = (ruleMeetsPrice ? uRule?.tierOverride : undefined) ?? marketTier;
        if (promoteCuratedUniques && !(ruleMeetsPrice && uRule?.tierOverride) && GOOD_VALUE_UNIQUES.has(u.name.trim())) {
          candidateTier = higherPriorityTier(candidateTier, 'B');
        }
        if (effectiveVis === 'show' && candidateTier === 'HIDE') {
          candidateTier = 'D';
        }

        resolvedTier = higherPriorityTier(resolvedTier, candidateTier);

        if (!customStyle && ruleMeetsPrice && uRule?.customStyle) {
          customStyle = uRule.customStyle;
        }
      }
    }

    const assignedTier: TierId = anyVisible ? resolvedTier : 'HIDE';
    if (!customStyle && groupRule?.customStyle) {
      customStyle = groupRule.customStyle;
    }

    groups.push({
      baseType,
      ruBaseType: maxItem.ruBaseType,
      maxExaltedValue,
      maxDivineValue: rates.divineInExalted > 0 ? maxExaltedValue / rates.divineInExalted : maxItem.divineValue,
      assignedTier,
      isAmbiguous: sorted.length > 1 && distinctMarketTiers.size > 1,
      customStyle,
      forceShow,
      forceHide: !anyVisible,
      hasChanceable,
      uniques: sorted.map((u) => ({
        name: u.name,
        ruName: u.ruName,
        exaltedValue: u.exaltedValue,
        divineValue: u.divineValue,
        iconUrl: u.iconUrl
      }))
    });
  }

  return groups.sort((a, b) => b.maxExaltedValue - a.maxExaltedValue);
}
