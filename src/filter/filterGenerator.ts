import type {
  AppConfig,
  CustomItemStyle,
  FilterGroupKey,
  GroupRule,
  ItemOverrideRule,
  ItemSlotKey,
  LevelStageRule,
  MarketItem,
  MarketSnapshot,
  TierConfig,
  TierId,
  UniqueBaseGroup
} from '../config/types.js';
import { createCurrencyHighlightTier, createDefaultGearRules } from '../config/sharedDefaults.js';
import { validateFilterText } from './filterValidator.js';
import { ALL_GEAR_BASES_BY_TIER } from './gearBaseTiersData.js';
import { resolveEffectiveBaseLists } from './goodGearBases.js';
import {
  CORE_KEEP_CURRENCIES,
  type ExtendedUniqueBaseGroup,
  convertPriceToExalted,
  findHideStartAreaLevel,
  getEffectiveExaltedValue,
  groupUniquesByBaseType,
  itemRuleKey,
  resolveTier
} from './tierResolver.js';

const TIER_ORDER: TierId[] = ['S', 'A', 'B', 'C', 'D', 'HIDE'];
const MAX_BASETYPES_PER_BLOCK = 24;

function escapeQuoted(value: string): string {
  return `"${value.replace(/"/g, '').trim()}"`;
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

function formatRgba(rgba: [number, number, number, number]): string {
  return `${rgba[0]} ${rgba[1]} ${rgba[2]} ${rgba[3]}`;
}

function applyCustomStyle(
  baseTier: TierConfig,
  custom?: CustomItemStyle,
  forcedAction?: 'Show' | 'Hide'
): TierConfig {
  const action = forcedAction ?? baseTier.action;
  const minimapIcon =
    custom?.minimapIcon === null
      ? undefined
      : custom?.minimapIcon !== undefined
        ? custom.minimapIcon
        : baseTier.minimapIcon;
  const alertSound =
    custom?.alertSound === null
      ? undefined
      : custom?.alertSound !== undefined
        ? custom.alertSound
        : action === 'Show'
          ? (baseTier.alertSound ?? { id: 2, volume: 210 })
          : baseTier.alertSound;
  return {
    ...baseTier,
    action,
    fontSize: custom?.fontSize ?? baseTier.fontSize,
    textColor: custom?.textColor ?? baseTier.textColor,
    borderColor: custom?.borderColor ?? baseTier.borderColor,
    backgroundColor: custom?.backgroundColor ?? baseTier.backgroundColor,
    playEffect:
      custom?.playEffect !== undefined
        ? custom.playEffect || undefined
        : baseTier.playEffect,
    minimapIcon,
    alertSound,
    disableDropSound:
      custom?.disableDropSound !== undefined
        ? custom.disableDropSound
        : baseTier.disableDropSound
  };
}

function buildRuleExtraConditions(rule?: ItemOverrideRule): string[] {
  if (!rule) return [];
  const conds: string[] = [];
  if (typeof rule.minItemLevel === 'number' && Number.isFinite(rule.minItemLevel) && rule.minItemLevel > 0) {
    conds.push(`ItemLevel >= ${Math.max(1, Math.min(86, Math.round(rule.minItemLevel)))}`);
  }
  if (typeof rule.maxItemLevel === 'number' && Number.isFinite(rule.maxItemLevel) && rule.maxItemLevel > 0) {
    conds.push(`ItemLevel <= ${Math.max(1, Math.min(86, Math.round(rule.maxItemLevel)))}`);
  }
  if (typeof rule.minAreaLevel === 'number' && Number.isFinite(rule.minAreaLevel) && rule.minAreaLevel > 0) {
    conds.push(`AreaLevel >= ${Math.max(1, Math.min(100, Math.round(rule.minAreaLevel)))}`);
  }
  if (typeof rule.maxAreaLevel === 'number' && Number.isFinite(rule.maxAreaLevel) && rule.maxAreaLevel > 0) {
    conds.push(`AreaLevel <= ${Math.max(1, Math.min(100, Math.round(rule.maxAreaLevel)))}`);
  }
  if (typeof rule.minStackSize === 'number' && Number.isFinite(rule.minStackSize) && rule.minStackSize > 1) {
    conds.push(`StackSize >= ${Math.round(rule.minStackSize)}`);
  }
  if (typeof rule.minQuality === 'number' && Number.isFinite(rule.minQuality) && rule.minQuality > 0) {
    conds.push(`Quality >= ${Math.max(1, Math.min(30, Math.round(rule.minQuality)))}`);
  }
  if (typeof rule.minSockets === 'number' && Number.isFinite(rule.minSockets) && rule.minSockets > 0) {
    conds.push(`Sockets >= ${Math.max(1, Math.min(6, Math.round(rule.minSockets)))}`);
  }
  return conds;
}

function withDefaultAlertSound(
  tier: TierConfig,
  fallbackSound: { id: number; volume: number } = { id: 2, volume: 210 }
): TierConfig {
  if (tier.action !== 'Show' || tier.alertSound) return tier;
  return { ...tier, alertSound: fallbackSound };
}

function renderTierStyling(tier: TierConfig): string[] {
  if (tier.action === 'Hide') {
    // Omit style overrides on Hide blocks so holding Alt shows items in PoE 2's clean native rarity colors
    // (white normal, blue magic, yellow rare, orange unique, cream currency) instead of tiny invisible text or loud boxes.
    return [];
  }

  const lines: string[] = [
    `    SetFontSize ${Math.min(45, Math.max(18, Math.round(tier.fontSize)))}`,
    `    SetTextColor ${formatRgba(tier.textColor)}`,
    `    SetBorderColor ${formatRgba(tier.borderColor)}`,
    `    SetBackgroundColor ${formatRgba(tier.backgroundColor)}`
  ];

  if (tier.playEffect) {
    lines.push(`    PlayEffect ${tier.playEffect}`);
  }
  if (tier.minimapIcon) {
    lines.push(
      `    MinimapIcon ${tier.minimapIcon.size} ${tier.minimapIcon.color} ${tier.minimapIcon.shape}`
    );
  }
  if (tier.alertSound) {
    lines.push(`    PlayAlertSound ${tier.alertSound.id} ${tier.alertSound.volume}`);
  }
  if (tier.disableDropSound) {
    lines.push('    DisableDropSound');
  }

  return lines;
}

function renderBlock(
  action: 'Show' | 'Hide',
  conditions: string[],
  tier: TierConfig,
  comment?: string
): string {
  const effectiveTier = tier.action === action ? tier : { ...tier, action };
  const out: string[] = [];
  if (comment) out.push(`# ${comment}`);
  out.push(action);
  for (const cond of conditions) {
    out.push(`    ${cond}`);
  }
  out.push(...renderTierStyling(effectiveTier));
  return out.join('\n');
}

function buildCurrencyAndConsumableBlocks(
  items: MarketItem[],
  tierMap: Map<TierId, TierConfig>,
  snapshot: MarketSnapshot,
  itemRules: Record<string, ItemOverrideRule>,
  groupRules: Partial<Record<FilterGroupKey, GroupRule>>,
  autoLevelScaling: boolean,
  levelStages: LevelStageRule[],
  currencyHighlightMinEx: number,
  tierCounts: Record<TierId, number>,
  emittedRuleKeys: Set<string>,
  useTierListMode = false
): string[] {
  const blocks: string[] = [];
  const byTier = new Map<TierId, string[]>();
  const byHideLevel = new Map<number, Map<TierId, string[]>>();
  const highlightedCurrencyBases: string[] = [];
  const highlightedEssenceBases: string[] = [];
  const highlightedFragmentBases: string[] = [];
  const highlightedDeliriumLowBases: string[] = [];
  const highlightedBreachLowBases: string[] = [];
  const highlightedRuneLowBases: string[] = [];
  const customStyledBlocks: string[] = [];
  for (const t of TIER_ORDER) byTier.set(t, []);

  const seenBases = new Set<string>();
  const tiersList = Array.from(tierMap.values());

  for (const item of items) {
    if (item.verifiedInGame === false) continue;
    if (item.itemKind === 'unique' || item.category === 'uncut_gems') continue;
    const base = item.baseType.trim();
    if (!base || base === 'Gold' || /^Waystone \(Tier \d+\)$/i.test(base) || seenBases.has(base.toLowerCase())) {
      continue;
    }
    seenBases.add(base.toLowerCase());

    const key = itemRuleKey(item);
    const rule = itemRules[key];
    if (rule) emittedRuleKeys.add(key);

    const groupRule = groupRules[item.category];
    const effectiveVis = rule && rule.visibility !== 'auto'
      ? rule.visibility
      : groupRule?.visibility ?? 'auto';

    const effectiveEx = getEffectiveExaltedValue(item, snapshot.rates);
    const minPriceEx = rule?.minPrice
      ? convertPriceToExalted(rule.minPrice.value, rule.minPrice.unit, snapshot.rates)
      : null;
    const ruleMeetsPrice = minPriceEx === null || effectiveEx >= minPriceEx;
    let tierId = (ruleMeetsPrice ? rule?.tierOverride : undefined) ?? resolveTier(effectiveEx, tiersList, snapshot.rates);

    if (
      !useTierListMode &&
      (item.category === 'delirium' || item.category === 'breach' || item.category === 'runes') &&
      !(ruleMeetsPrice && rule?.tierOverride) &&
      effectiveVis !== 'hide' &&
      effectiveEx >= 3 &&
      tierId !== 'S' &&
      tierId !== 'A'
    ) {
      tierId = 'B';
    }

    if (effectiveVis === 'hide') {
      tierId = 'HIDE';
    } else if (!ruleMeetsPrice) {
      tierId = tierId === 'S' || tierId === 'A' || tierId === 'B' ? tierId : 'D';
    } else if (effectiveVis === 'show' && tierId === 'HIDE') {
      tierId = 'D';
    } else if (effectiveVis === 'auto' && tierId === 'HIDE' && CORE_KEEP_CURRENCIES.has(base)) {
      tierId = 'D';
    }

    const tier = tierMap.get(tierId) ?? tierMap.get('D')!;
    const forcedAction: 'Show' | 'Hide' =
      effectiveVis === 'hide'
        ? 'Hide'
        : !ruleMeetsPrice
          ? tier.action
          : effectiveVis === 'show'
            ? 'Show'
            : tier.action;
    const mergedStyle = (ruleMeetsPrice ? rule?.customStyle : undefined) ?? groupRule?.customStyle;

    tierCounts[tierId] += 1;

    const extraConds = buildRuleExtraConditions(rule);
    if (mergedStyle || (rule && ruleMeetsPrice && (effectiveVis !== 'auto' || extraConds.length > 0 || rule.tierOverride))) {
      const styled = applyCustomStyle(tier, mergedStyle, forcedAction);
      customStyledBlocks.push(
        renderBlock(
          forcedAction,
          [`BaseType == ${escapeQuoted(base)}`, ...extraConds],
          styled,
          `Custom Rule: ${base} [${tier.id}]${minPriceEx !== null ? ` (>= ${minPriceEx.toFixed(1)} Ex)` : ''}`
        )
      );
      continue;
    }

    if (
      !useTierListMode &&
      item.category === 'currency' &&
      effectiveVis !== 'hide' &&
      effectiveEx >= currencyHighlightMinEx &&
      tierId !== 'S' &&
      tierId !== 'A' &&
      tierId !== 'B'
    ) {
      highlightedCurrencyBases.push(base);
      continue;
    }

    if (
      !useTierListMode &&
      item.category === 'essences' &&
      effectiveVis !== 'hide' &&
      tierId !== 'S' &&
      tierId !== 'A' &&
      tierId !== 'B'
    ) {
      highlightedEssenceBases.push(base);
      continue;
    }

    if (
      !useTierListMode &&
      item.category === 'fragments' &&
      effectiveVis !== 'hide' &&
      tierId !== 'S' &&
      tierId !== 'A' &&
      tierId !== 'B'
    ) {
      highlightedFragmentBases.push(base);
      continue;
    }

    if (
      !useTierListMode &&
      item.category === 'delirium' &&
      effectiveVis !== 'hide' &&
      tierId !== 'S' &&
      tierId !== 'A' &&
      tierId !== 'B'
    ) {
      highlightedDeliriumLowBases.push(base);
      continue;
    }

    if (
      !useTierListMode &&
      item.category === 'breach' &&
      effectiveVis !== 'hide' &&
      tierId !== 'S' &&
      tierId !== 'A' &&
      tierId !== 'B'
    ) {
      highlightedBreachLowBases.push(base);
      continue;
    }

    if (
      !useTierListMode &&
      item.category === 'runes' &&
      effectiveVis !== 'hide' &&
      tierId !== 'S' &&
      tierId !== 'A' &&
      tierId !== 'B'
    ) {
      highlightedRuneLowBases.push(base);
      continue;
    }

    if (
      autoLevelScaling &&
      effectiveVis === 'auto' &&
      !CORE_KEEP_CURRENCIES.has(base) &&
      tierId !== 'S' &&
      tierId !== 'A' &&
      tierId !== 'B' &&
      levelStages.length > 0
    ) {
      const hideAt = findHideStartAreaLevel(effectiveEx, levelStages);
      if (hideAt !== null) {
        const showTierId: TierId = tierId === 'HIDE' ? 'D' : tierId;
        if (!byHideLevel.has(hideAt)) {
          byHideLevel.set(hideAt, new Map());
        }
        const tierBucket = byHideLevel.get(hideAt)!;
        const arr = tierBucket.get(showTierId) ?? [];
        arr.push(base);
        tierBucket.set(showTierId, arr);
        continue;
      }
    }

    byTier.get(tierId)!.push(base);
  }

  blocks.push(...customStyledBlocks);

  const currencyHighlightTier = createCurrencyHighlightTier();
  const essenceHighlightTier: TierConfig = {
    id: 'C',
    label: 'Essences (< 5 Ex, All Highlighted)',
    unit: 'exalted',
    minValue: 0,
    action: 'Show',
    fontSize: 36,
    textColor: [235, 205, 255, 255],
    borderColor: [175, 95, 255, 255],
    backgroundColor: [48, 20, 82, 240],
    playEffect: 'Purple',
    minimapIcon: { size: 2, color: 'Purple', shape: 'Hexagon' },
    alertSound: { id: 2, volume: 210 }
  };
  const fragmentHighlightTier: TierConfig = {
    id: 'C',
    label: 'Fragments (< 5 Ex, All Highlighted)',
    unit: 'exalted',
    minValue: 0,
    action: 'Show',
    fontSize: 38,
    textColor: [255, 225, 185, 255],
    borderColor: [255, 130, 60, 255],
    backgroundColor: [75, 22, 18, 240],
    playEffect: 'Orange',
    minimapIcon: { size: 1, color: 'Orange', shape: 'Diamond' },
    alertSound: { id: 2, volume: 220 }
  };
  const deliriumLowHighlightTier: TierConfig = {
    id: 'C',
    label: 'Delirium (< 3 Ex, Silver-Grey)',
    unit: 'exalted',
    minValue: 0,
    action: 'Show',
    fontSize: 36,
    textColor: [220, 225, 235, 255],
    borderColor: [160, 170, 190, 245],
    backgroundColor: [36, 40, 52, 235],
    playEffect: 'Grey',
    minimapIcon: { size: 2, color: 'Grey', shape: 'Circle' },
    alertSound: { id: 2, volume: 200 }
  };
  const breachLowHighlightTier: TierConfig = {
    id: 'C',
    label: 'Breach (< 3 Ex, Violet)',
    unit: 'exalted',
    minValue: 0,
    action: 'Show',
    fontSize: 36,
    textColor: [245, 195, 255, 255],
    borderColor: [185, 75, 235, 245],
    backgroundColor: [58, 18, 76, 235],
    playEffect: 'Purple',
    minimapIcon: { size: 2, color: 'Purple', shape: 'Circle' },
    alertSound: { id: 2, volume: 200 }
  };
  const runeLowHighlightTier: TierConfig = {
    id: 'C',
    label: 'Runes (< 3 Ex, Blue-Indigo)',
    unit: 'exalted',
    minValue: 0,
    action: 'Show',
    fontSize: 36,
    textColor: [195, 225, 255, 255],
    borderColor: [80, 145, 255, 245],
    backgroundColor: [18, 38, 82, 235],
    playEffect: 'Blue',
    minimapIcon: { size: 2, color: 'Blue', shape: 'Circle' },
    alertSound: { id: 2, volume: 200 }
  };

  for (const tierId of TIER_ORDER) {
    if (tierId === 'C' && highlightedCurrencyBases.length > 0) {
      for (const chunk of chunkArray(highlightedCurrencyBases, MAX_BASETYPES_PER_BLOCK)) {
        const quoted = chunk.map(escapeQuoted).join(' ');
        blocks.push(
          renderBlock(
            'Show',
            [`BaseType == ${quoted}`],
            currencyHighlightTier,
            `Highlighted Currency (>= ${currencyHighlightMinEx.toFixed(1)} Ex)`
          )
        );
      }
    }

    if (tierId === 'C' && highlightedEssenceBases.length > 0) {
      for (const chunk of chunkArray(highlightedEssenceBases, MAX_BASETYPES_PER_BLOCK)) {
        const quoted = chunk.map(escapeQuoted).join(' ');
        blocks.push(
          renderBlock(
            'Show',
            [`BaseType == ${quoted}`],
            essenceHighlightTier,
            'Highlighted Essences (< 5 Ex, Purple)'
          )
        );
      }
    }

    if (tierId === 'C' && highlightedFragmentBases.length > 0) {
      for (const chunk of chunkArray(highlightedFragmentBases, MAX_BASETYPES_PER_BLOCK)) {
        const quoted = chunk.map(escapeQuoted).join(' ');
        blocks.push(
          renderBlock(
            'Show',
            [`BaseType == ${quoted}`],
            fragmentHighlightTier,
            'Highlighted Fragments (< 5 Ex, Orange Diamond)'
          )
        );
      }
    }

    if (tierId === 'C' && highlightedDeliriumLowBases.length > 0) {
      for (const chunk of chunkArray(highlightedDeliriumLowBases, MAX_BASETYPES_PER_BLOCK)) {
        const quoted = chunk.map(escapeQuoted).join(' ');
        blocks.push(
          renderBlock(
            'Show',
            [`BaseType == ${quoted}`],
            deliriumLowHighlightTier,
            'Highlighted Delirium (< 3 Ex, Silver-Grey)'
          )
        );
      }
    }

    if (tierId === 'C' && highlightedBreachLowBases.length > 0) {
      for (const chunk of chunkArray(highlightedBreachLowBases, MAX_BASETYPES_PER_BLOCK)) {
        const quoted = chunk.map(escapeQuoted).join(' ');
        blocks.push(
          renderBlock(
            'Show',
            [`BaseType == ${quoted}`],
            breachLowHighlightTier,
            'Highlighted Breach (< 3 Ex, Violet)'
          )
        );
      }
    }

    if (tierId === 'C' && highlightedRuneLowBases.length > 0) {
      for (const chunk of chunkArray(highlightedRuneLowBases, MAX_BASETYPES_PER_BLOCK)) {
        const quoted = chunk.map(escapeQuoted).join(' ');
        blocks.push(
          renderBlock(
            'Show',
            [`BaseType == ${quoted}`],
            runeLowHighlightTier,
            'Highlighted Runes (< 3 Ex, Blue-Indigo)'
          )
        );
      }
    }

    const tier = tierMap.get(tierId);
    const bases = byTier.get(tierId) ?? [];
    if (!tier || bases.length === 0) continue;

    for (const chunk of chunkArray(bases, MAX_BASETYPES_PER_BLOCK)) {
      const quoted = chunk.map(escapeQuoted).join(' ');
      blocks.push(
        renderBlock(
          tier.action,
          [`BaseType == ${quoted}`],
          withDefaultAlertSound(tier),
          `Market Currency / Consumables [${tier.label}]`
        )
      );
    }
  }

  if (byHideLevel.size > 0) {
    const hideTier = tierMap.get('HIDE')!;
    const tierC = tierMap.get('C')!;
    const sortedLevels = Array.from(byHideLevel.keys()).sort((a, b) => a - b);

    for (const hideAt of sortedLevels) {
      const tierBucket = byHideLevel.get(hideAt)!;
      const allBasesAtLevel: string[] = [];
      for (const [showTierId, bases] of tierBucket.entries()) {
        allBasesAtLevel.push(...bases);
        const showTier = tierMap.get(showTierId) ?? tierMap.get('D')!;
        for (const chunk of chunkArray(bases, MAX_BASETYPES_PER_BLOCK)) {
          const quoted = chunk.map(escapeQuoted).join(' ');
          blocks.push(
            renderBlock(
              'Show',
              [`BaseType == ${quoted}`, `AreaLevel < ${hideAt}`],
              withDefaultAlertSound({ ...showTier, action: 'Show' }, { id: 2, volume: 200 }),
              `Level-Scaled Market Items (Visible below AreaLevel ${hideAt})`
            )
          );
        }
      }

      // Large stack protection (5+ stack stays visible even at higher AreaLevel)
      for (const chunk of chunkArray(allBasesAtLevel, MAX_BASETYPES_PER_BLOCK)) {
        const quoted = chunk.map(escapeQuoted).join(' ');
        blocks.push(
          renderBlock(
            'Show',
            [`BaseType == ${quoted}`, 'StackSize >= 5', `AreaLevel >= ${hideAt}`],
            withDefaultAlertSound({ ...tierC, action: 'Show' }),
            `Large Stack (5+) Protection above AreaLevel ${hideAt}`
          )
        );
        blocks.push(
          renderBlock(
            'Hide',
            [`BaseType == ${quoted}`, `AreaLevel >= ${hideAt}`],
            hideTier,
            `Auto-Hidden low-value items at AreaLevel ${hideAt}+`
          )
        );
      }
    }
  }

  if (groupRules.essences?.visibility !== 'hide') {
    blocks.push(
      renderBlock(
        'Show',
        ['BaseType "Essence of "'],
        applyCustomStyle(essenceHighlightTier, groupRules.essences?.customStyle, 'Show'),
        'All Essences Fallback (Purple)'
      )
    );
  }

  if (groupRules.fragments?.visibility !== 'hide') {
    blocks.push(
      renderBlock(
        'Show',
        ['Class == "Map Fragments"'],
        applyCustomStyle(fragmentHighlightTier, groupRules.fragments?.customStyle, 'Show'),
        'All Map Fragments Fallback (Highlighted)'
      )
    );
  }

  return blocks;
}

function buildUncutGemBlocks(
  items: MarketItem[],
  tierMap: Map<TierId, TierConfig>,
  snapshot: MarketSnapshot,
  minUncutGemLevel: number,
  itemRules: Record<string, ItemOverrideRule>,
  groupRules: Partial<Record<FilterGroupKey, GroupRule>>,
  autoLevelScaling: boolean,
  levelStages: LevelStageRule[],
  tierCounts: Record<TierId, number>,
  emittedRuleKeys: Set<string>
): string[] {
  const blocks: string[] = [];
  const groupRule = groupRules.uncut_gems;
  const tiersList = Array.from(tierMap.values());
  const hideTier = tierMap.get('HIDE');

  const uncutItems = items
    .filter((i) => i.verifiedInGame !== false && i.category === 'uncut_gems' && typeof i.gemLevel === 'number')
    .sort((a, b) => (b.gemLevel ?? 0) - (a.gemLevel ?? 0));

  const uncutDefaultHighlightTier: TierConfig = {
    id: 'C',
    label: 'Uncut Gems (All Levels Highlighted)',
    unit: 'exalted',
    minValue: 0,
    action: 'Show',
    fontSize: 38,
    textColor: [200, 250, 255, 255],
    borderColor: [56, 210, 255, 255],
    backgroundColor: [14, 65, 96, 240],
    playEffect: 'Cyan',
    minimapIcon: { size: 1, color: 'Cyan', shape: 'Triangle' },
    alertSound: { id: 2, volume: 220 }
  };
  const uncutHighHighlightTier: TierConfig = {
    id: 'B',
    label: 'Uncut Skill 15+ / Support 4+ (Brighter)',
    unit: 'exalted',
    minValue: 5,
    action: 'Show',
    fontSize: 41,
    textColor: [255, 255, 255, 255],
    borderColor: [255, 225, 40, 255],
    backgroundColor: [20, 125, 185, 252],
    playEffect: 'Yellow',
    minimapIcon: { size: 0, color: 'Yellow', shape: 'Triangle' },
    alertSound: { id: 2, volume: 250 }
  };

  const uncutDivineLv20Tier: TierConfig = {
    id: 'S',
    label: 'Uncut Gems Level 20 (Divine Sound & Red)',
    unit: 'exalted',
    minValue: 40,
    action: 'Show',
    fontSize: 45,
    textColor: [255, 0, 0, 255],
    borderColor: [255, 0, 0, 255],
    backgroundColor: [255, 255, 255, 255],
    playEffect: 'Red',
    minimapIcon: { size: 0, color: 'Red', shape: 'Star' },
    alertSound: { id: 6, volume: 300 }
  };

  for (const gem of uncutItems) {
    const lvl = gem.gemLevel!;
    const key = itemRuleKey(gem);
    const rule = itemRules[key];
    if (rule) emittedRuleKeys.add(key);

    const effectiveVis = rule && rule.visibility !== 'auto'
      ? rule.visibility
      : groupRule?.visibility ?? 'auto';

    const effectiveEx = getEffectiveExaltedValue(gem, snapshot.rates);
    let tierId = rule?.tierOverride ?? resolveTier(effectiveEx, tiersList, snapshot.rates);
    if (effectiveVis === 'hide') tierId = 'HIDE';
    else if (!rule?.tierOverride) {
      if (lvl === 20) tierId = 'S';
      else if (tierId === 'S' || tierId === 'A') tierId = 'B';
      else if (tierId === 'HIDE' || tierId === 'D' || tierId === 'C') tierId = 'C';
    }

    const rawBaseTier = tierMap.get(tierId);
    if (!rawBaseTier) continue;
    tierCounts[tierId] += 1;

    if (effectiveVis === 'hide') {
      const hiddenStyled = applyCustomStyle(rawBaseTier, rule?.customStyle ?? groupRule?.customStyle, 'Hide');
      blocks.push(
        renderBlock(
          'Hide',
          [`BaseType == ${escapeQuoted(gem.baseType)}`, `GemLevel == ${lvl}`],
          hiddenStyled,
          `${gem.name} (Hidden by rule)`
        )
      );
      continue;
    }

    const isBrightSkillOrSupport =
      (gem.baseType === 'Uncut Skill Gem' && lvl >= 15) ||
      (gem.baseType === 'Uncut Support Gem' && lvl >= 4);

    const baseTier =
      lvl === 20
        ? uncutDivineLv20Tier
        : isBrightSkillOrSupport
          ? uncutHighHighlightTier
          : tierId === 'B'
            ? rawBaseTier
            : uncutDefaultHighlightTier;
    const styled = applyCustomStyle(
      baseTier,
      rule?.customStyle ?? (lvl !== 20 ? groupRule?.customStyle : undefined),
      'Show'
    );

    blocks.push(
      renderBlock(
        'Show',
        [`BaseType == ${escapeQuoted(gem.baseType)}`, `GemLevel == ${lvl}`],
        styled,
        `${gem.name} (~${effectiveEx.toFixed(1)} Ex / ~${gem.chaosValue.toFixed(2)} Chaos)`
      )
    );
  }

  if (hideTier && groupRule?.visibility === 'hide') {
    blocks.push(
      renderBlock(
        'Hide',
        ['Class == "Skill Gems" "Support Gems"'],
        hideTier,
        'Uncut Gems hidden by category rule'
      )
    );
  } else {
    blocks.push(
      renderBlock(
        'Show',
        ['BaseType "Uncut Skill Gem" "Uncut Support Gem" "Uncut Spirit Gem"', 'GemLevel == 20'],
        uncutDivineLv20Tier,
        'All Uncut Gems Level 20 (Red + Divine Sound)'
      )
    );
    blocks.push(
      renderBlock(
        'Show',
        ['BaseType "Uncut Skill Gem"', 'GemLevel >= 15'],
        applyCustomStyle(uncutHighHighlightTier, groupRule?.customStyle, 'Show'),
        'Uncut Skill Gems Level 15+ (Brighter Fallback)'
      )
    );
    blocks.push(
      renderBlock(
        'Show',
        ['BaseType "Uncut Support Gem"', 'GemLevel >= 4'],
        applyCustomStyle(uncutHighHighlightTier, groupRule?.customStyle, 'Show'),
        'Uncut Support Gems Level 4+ (Brighter Fallback)'
      )
    );
    blocks.push(
      renderBlock(
        'Show',
        ['BaseType == "Uncut Skill Gem" "Uncut Support Gem" "Uncut Spirit Gem"'],
        applyCustomStyle(uncutDefaultHighlightTier, groupRule?.customStyle, 'Show'),
        'All Uncut Skill / Support / Spirit Gems (Exact BaseType Highlighted)'
      )
    );
    blocks.push(
      renderBlock(
        'Show',
        ['BaseType "Uncut Skill Gem" "Uncut Support Gem" "Uncut Spirit Gem"'],
        applyCustomStyle(uncutDefaultHighlightTier, groupRule?.customStyle, 'Show'),
        'All Uncut Skill / Support / Spirit Gems (Substring Fallback Highlighted)'
      )
    );
    blocks.push(
      renderBlock(
        'Show',
        ['Class == "Skill Gems" "Support Gems"'],
        applyCustomStyle(uncutDefaultHighlightTier, groupRule?.customStyle, 'Show'),
        'All Skill / Support / Spirit Gems (Class Fallback Highlighted)'
      )
    );
  }

  return blocks;
}

function styleUniqueTier(tier: TierConfig, classicTheme = false): TierConfig {
  if (tier.action === 'Hide') {
    return tier;
  }
  if (classicTheme) {
    // Clean orange palette for all Unique tiers
    if (tier.id === 'S') {
      return {
        ...tier,
        fontSize: 45,
        textColor: [255, 255, 255, 255],
        borderColor: [255, 175, 55, 255],
        backgroundColor: [215, 92, 16, 255],
        playEffect: 'Orange',
        minimapIcon: { size: 0, color: 'Orange', shape: 'Star' },
        alertSound: { id: 6, volume: 300 }
      };
    }
    if (tier.id === 'A') {
      return {
        ...tier,
        fontSize: 43,
        textColor: [255, 255, 255, 255],
        borderColor: [255, 150, 35, 255],
        backgroundColor: [188, 92, 24, 255],
        playEffect: 'Orange',
        minimapIcon: { size: 0, color: 'Orange', shape: 'Star' },
        alertSound: { id: 1, volume: 300 }
      };
    }
    if (tier.id === 'B') {
      return {
        ...tier,
        fontSize: 41,
        textColor: [255, 200, 120, 255],
        borderColor: [220, 115, 30, 255],
        backgroundColor: [110, 48, 10, 250],
        playEffect: 'Orange',
        minimapIcon: { size: 1, color: 'Orange', shape: 'Star' },
        alertSound: { id: 2, volume: 260 }
      };
    }
    return {
      ...tier,
      fontSize: tier.id === 'C' ? 38 : 34,
      textColor: [215, 120, 45, 255],
      borderColor: [175, 90, 28, 215],
      backgroundColor: [46, 20, 8, 235],
      playEffect: tier.id === 'C' ? 'Brown' : undefined,
      minimapIcon: tier.id === 'C' ? { size: 2, color: 'Brown', shape: 'Star' } : undefined,
      alertSound: { id: 3, volume: tier.id === 'C' ? 200 : 0 }
    };
  }
  if (tier.id === 'S') {
    return tier;
  }
  if (tier.id === 'A') {
    return {
      ...tier,
      fontSize: 43,
      textColor: [255, 235, 170, 255],
      borderColor: [255, 150, 40, 255],
      backgroundColor: [115, 45, 10, 252],
      playEffect: 'Brown',
      minimapIcon: { size: 0, color: 'Brown', shape: 'Diamond' },
      alertSound: { id: 1, volume: 280 }
    };
  }
  if (tier.id === 'B') {
    return {
      ...tier,
      fontSize: 41,
      textColor: [255, 210, 135, 255],
      borderColor: [225, 115, 30, 255],
      backgroundColor: [85, 32, 8, 248],
      playEffect: 'Brown',
      minimapIcon: { size: 1, color: 'Brown', shape: 'Star' },
      alertSound: { id: 2, volume: 250 }
    };
  }
  // Below 5 Ex (C / D / fallback): NO beam, NO minimap icon, silent, dim compact styling (also looks unhighlighted in Ritual)
  return {
    ...tier,
    fontSize: 28,
    textColor: [180, 125, 85, 205],
    borderColor: [90, 58, 34, 115],
    backgroundColor: [16, 12, 10, 175],
    playEffect: undefined,
    minimapIcon: undefined,
    alertSound: { id: 2, volume: 0 }
  };
}

function buildUniqueBlocks(
  uniqueGroups: ExtendedUniqueBaseGroup[],
  tierMap: Map<TierId, TierConfig>,
  groupRules: Partial<Record<FilterGroupKey, GroupRule>>,
  autoLevelScaling: boolean,
  levelStages: LevelStageRule[],
  tierCounts: Record<TierId, number>,
  includeCatchAllFallback: boolean,
  hideUniquesBelowHighlight = false,
  itemRules: Record<string, ItemOverrideRule> = {},
  classicTheme = false,
  preserveUniqueTierIds: Set<TierId> = new Set()
): string[] {
  const resolveUniqueTierStyle = (raw: TierConfig): TierConfig =>
    preserveUniqueTierIds.has(raw.id) ? raw : styleUniqueTier(raw, classicTheme);
  const blocks: string[] = [];
  const byTier = new Map<TierId, ExtendedUniqueBaseGroup[]>();
  const byHideLevel = new Map<number, Map<TierId, ExtendedUniqueBaseGroup[]>>();
  const customStyledBlocks: string[] = [];
  for (const t of TIER_ORDER) byTier.set(t, []);

  const uniquesGroupRule = groupRules.uniques;
  const hideTierObj = tierMap.get('HIDE')!;

  for (const group of uniqueGroups) {
    const baseGroupForceHide = group.forceHide;
    const firstRule =
      group.uniques
        .map((u) => itemRules[`unique:${u.name.trim()}`])
        .find((r) => Boolean(r) && (baseGroupForceHide || r.visibility !== 'hide') && Boolean(r.customStyle)) ??
      group.uniques
        .map((u) => itemRules[`unique:${u.name.trim()}`])
        .find((r) => Boolean(r) && (baseGroupForceHide || r.visibility !== 'hide')) ??
      itemRules[`base:${group.baseType.trim()}`];
    const extraConds = buildRuleExtraConditions(firstRule);

    tierCounts[group.assignedTier] += 1;
    if (group.customStyle || group.forceShow || group.forceHide || extraConds.length > 0) {
      const baseTier = resolveUniqueTierStyle(tierMap.get(group.assignedTier) ?? tierMap.get('D')!);
      const forcedAction: 'Show' | 'Hide' = group.forceHide
        ? 'Hide'
        : group.forceShow
          ? 'Show'
          : baseTier.action;
      const styled = applyCustomStyle(baseTier, group.customStyle, forcedAction);
      customStyledBlocks.push(
        renderBlock(
          forcedAction,
          ['Rarity == Unique', `BaseType == ${escapeQuoted(group.baseType)}`, ...extraConds],
          styled,
          `Custom Unique Base: ${group.baseType} [${group.assignedTier}]`
        )
      );
      continue;
    }

    if (
      hideUniquesBelowHighlight &&
      uniquesGroupRule?.visibility !== 'show' &&
      group.assignedTier !== 'S' &&
      group.assignedTier !== 'A' &&
      group.assignedTier !== 'B'
    ) {
      byTier.get('HIDE')!.push(group);
      continue;
    }

    if (
      autoLevelScaling &&
      group.assignedTier !== 'S' &&
      group.assignedTier !== 'A' &&
      group.assignedTier !== 'B' &&
      uniquesGroupRule?.visibility !== 'show' &&
      uniquesGroupRule?.visibility !== 'hide' &&
      levelStages.length > 0
    ) {
      const hideAt = findHideStartAreaLevel(group.maxExaltedValue, levelStages);
      if (hideAt !== null) {
        const showTierId: TierId = group.assignedTier === 'HIDE' ? 'D' : group.assignedTier;
        if (!byHideLevel.has(hideAt)) {
          byHideLevel.set(hideAt, new Map());
        }
        const bucket = byHideLevel.get(hideAt)!;
        const list = bucket.get(showTierId) ?? [];
        list.push(group);
        bucket.set(showTierId, list);
        continue;
      }
    }

    byTier.get(group.assignedTier)!.push(group);
  }

  blocks.push(...customStyledBlocks);

  for (const tierId of TIER_ORDER) {
    if (tierId === 'A' && !hideUniquesBelowHighlight && uniquesGroupRule?.visibility !== 'hide') {
      blocks.push(
        renderBlock(
          'Show',
          ['Rarity == Unique', 'Class == "Tablet"'],
          {
            id: 'A',
            label: 'Unique Tablets (Red Glow)',
            unit: 'exalted',
            minValue: 20,
            action: 'Show',
            fontSize: 43,
            textColor: [255, 255, 255, 255],
            borderColor: [255, 45, 45, 255],
            backgroundColor: [210, 15, 15, 252],
            playEffect: 'Red',
            minimapIcon: { size: 0, color: 'Red', shape: 'Diamond' },
            alertSound: { id: 1, volume: 280 }
          },
          'Unique Tablets (Always Highlighted with Red Glow)'
        )
      );
    }

    const rawTier = tierMap.get(tierId);
    const groups = byTier.get(tierId) ?? [];
    if (!rawTier || groups.length === 0) continue;
    const tier = tierId === 'HIDE' ? hideTierObj : resolveUniqueTierStyle(rawTier);

    for (const chunk of chunkArray(groups, MAX_BASETYPES_PER_BLOCK)) {
      const quoted = chunk.map((g) => escapeQuoted(g.baseType)).join(' ');
      const ambiguousCount = chunk.filter((g) => g.isAmbiguous).length;
      const suffix = ambiguousCount > 0 ? ` (${ambiguousCount} multi-base protected via max price)` : '';
      blocks.push(
        renderBlock(
          tier.action,
          ['Rarity == Unique', `BaseType == ${quoted}`],
          tier,
          `Uniques [${tier.label}]${suffix}`
        )
      );
    }
  }

  if (byHideLevel.size > 0) {
    const hideTier = tierMap.get('HIDE')!;
    const sortedLevels = Array.from(byHideLevel.keys()).sort((a, b) => a - b);

    for (const hideAt of sortedLevels) {
      const bucket = byHideLevel.get(hideAt)!;
      const allAtLevel: ExtendedUniqueBaseGroup[] = [];
      for (const [showTierId, groups] of bucket.entries()) {
        allAtLevel.push(...groups);
        const showTier = resolveUniqueTierStyle(tierMap.get(showTierId) ?? tierMap.get('D')!);
        for (const chunk of chunkArray(groups, MAX_BASETYPES_PER_BLOCK)) {
          const quoted = chunk.map((g) => escapeQuoted(g.baseType)).join(' ');
          blocks.push(
            renderBlock(
              'Show',
              ['Rarity == Unique', `BaseType == ${quoted}`, `AreaLevel < ${hideAt}`],
              { ...showTier, action: 'Show' },
              `Level-Scaled Uniques (Visible below AreaLevel ${hideAt})`
            )
          );
        }
      }

      for (const chunk of chunkArray(allAtLevel, MAX_BASETYPES_PER_BLOCK)) {
        const quoted = chunk.map((g) => escapeQuoted(g.baseType)).join(' ');
        blocks.push(
          renderBlock(
            'Hide',
            ['Rarity == Unique', `BaseType == ${quoted}`, `AreaLevel >= ${hideAt}`],
            hideTier,
            `Auto-Hidden low-value Uniques at AreaLevel ${hideAt}+`
          )
        );
      }
    }
  }

  if (includeCatchAllFallback) {
    const hideTier = tierMap.get('HIDE');
    const fallbackTier = tierMap.get('C') ?? tierMap.get('D');
    if ((uniquesGroupRule?.visibility === 'hide' || (hideUniquesBelowHighlight && uniquesGroupRule?.visibility !== 'show')) && hideTier) {
      blocks.push(
        renderBlock(
          'Hide',
          ['Rarity == Unique'],
          hideTier,
          hideUniquesBelowHighlight ? 'Uniques below 5 Ex / unpriced (Hidden)' : 'Uniques hidden by category rule'
        )
      );
    } else if (fallbackTier) {
      const styled = applyCustomStyle(resolveUniqueTierStyle(fallbackTier), uniquesGroupRule?.customStyle, 'Show');
      blocks.push(
        renderBlock(
          'Show',
          ['Rarity == Unique'],
          styled,
          'Unpriced / Newly added Uniques (safety fallback)'
        )
      );
    }
  }

  return blocks;
}

function buildManualExtraRulesBlocks(
  itemRules: Record<string, ItemOverrideRule>,
  emittedRuleKeys: Set<string>,
  tierMap: Map<TierId, TierConfig>
): string[] {
  const blocks: string[] = [];

  for (const rule of Object.values(itemRules)) {
    if (emittedRuleKeys.has(rule.key)) continue;
    if (!rule.baseType || !rule.baseType.trim()) continue;
    if (rule.visibility === 'auto' && !rule.customStyle && !rule.tierOverride) continue;

    const tierId = rule.tierOverride ?? (rule.visibility === 'hide' ? 'HIDE' : 'C');
    const baseTier = tierMap.get(tierId) ?? tierMap.get('C')!;
    const forcedAction: 'Show' | 'Hide' =
      rule.visibility === 'hide' ? 'Hide' : rule.visibility === 'show' ? 'Show' : baseTier.action;
    const styled = applyCustomStyle(baseTier, rule.customStyle, forcedAction);

    const conditions = [`BaseType == ${escapeQuoted(rule.baseType)}`];
    if (rule.rarity && rule.rarity !== 'Any') {
      conditions.unshift(`Rarity == ${rule.rarity}`);
    }
    if (typeof rule.gemLevel === 'number') {
      conditions.push(`GemLevel == ${rule.gemLevel}`);
    }
    conditions.push(...buildRuleExtraConditions(rule));

    blocks.push(
      renderBlock(
        forcedAction,
        conditions,
        styled,
        `Manual Rule: ${rule.name || rule.baseType}`
      )
    );
  }

  return blocks;
}

const GEAR_CRAFT_CLASSES =
  'Class == "Amulets" "Rings" "Belts" "Wands" "Sceptres" "Bows" "Crossbows" "Quarterstaves" "Staves" "Daggers" "One Hand Maces" "One Hand Swords" "Two Hand Maces" "Two Hand Swords" "Spears" "Talismans" "Traps" "Body Armours" "Boots" "Gloves" "Helmets" "Foci" "Quivers" "Tower Shields" "Crest Shields" "Targes" "Bucklers"';

const SINGLE_SOCKET_GEAR_CLASSES =
  'Class == "Helmets" "Boots" "Gloves" "Wands" "Sceptres" "Foci" "Tower Shields" "Crest Shields" "Targes" "Bucklers" "Daggers" "One Hand Maces" "One Hand Swords" "Spears"';

const ALL_GEAR_AND_JEWELLERY_CLASSES =
  'Class == "Amulets" "Rings" "Belts" "Wands" "Sceptres" "Bows" "Crossbows" "Quarterstaves" "Staves" "Daggers" "One Hand Maces" "One Hand Swords" "Two Hand Maces" "Two Hand Swords" "Spears" "Talismans" "Traps" "Body Armours" "Boots" "Gloves" "Helmets" "Foci" "Quivers" "Tower Shields" "Crest Shields" "Targes" "Bucklers"';

const ALL_DEFENCE_CLASSES =
  'Class == "Body Armours" "Helmets" "Gloves" "Boots" "Tower Shields" "Crest Shields" "Targes" "Bucklers" "Foci"';

function buildMappingAndGearBlocks(
  config: AppConfig,
  tierMap: Map<TierId, TierConfig>,
  uniqueGroups: ExtendedUniqueBaseGroup[],
  strictSelectedOnly = false
): string[] {
  const blocks: string[] = [];
  const tierA = tierMap.get('A')!;
  const tierB = tierMap.get('B')!;
  const tierC = tierMap.get('C')!;
  const tierD = tierMap.get('D')!;
  const tierHide = tierMap.get('HIDE')!;
  const f = config.filter;
  const gr = f.groupRules ?? {};
  const g: typeof createDefaultGearRules extends () => infer R ? R : never = {
    ...createDefaultGearRules(),
    ...(f.gearRules ?? {})
  };
  const baseLists = resolveEffectiveBaseLists(f.baseLists);
  const clampIlvl = (v: number) => Math.max(1, Math.min(86, Math.round(v)));
  const minGearIlvl = clampIlvl(g.minGearItemLevel);
  const minNormalIlvl = clampIlvl(g.minNormalItemLevel ?? g.minTopCraftingBaseIlvl);
  const minMagicIlvl = clampIlvl(g.minMagicItemLevel ?? g.minTopCraftingBaseIlvl);
  const minRareIlvl = clampIlvl(g.minRareItemLevel);
  const minRingIlvl = clampIlvl(g.minMagicRareRingIlvl);
  const minTopCraftIlvl = clampIlvl(g.minTopCraftingBaseIlvl);
  const minJewelleryIlvlBase = clampIlvl(g.minJewelleryCraftIlvl);
  const minBreachIlvl = clampIlvl(g.minBreachRingIlvl);
  const minSocketIlvl = clampIlvl(g.minSocketGearIlvl);
  const minQualIlvl = clampIlvl(g.minQualityIlvl);
  const minQualPct = Math.max(1, Math.min(30, Math.round(g.minQualityPercent)));
  const minFlaskIlvl = clampIlvl(g.minFlaskIlvl);
  const minTrialIlvl = clampIlvl(g.minTrialIlvl);
  const stages = [...(f.levelStages ?? [])].sort((a, b) => b.minAreaLevel - a.minAreaLevel);
  const autoScale = Boolean(f.autoLevelScaling && stages.length > 0);

  const styleFor = (key: FilterGroupKey, defaultTier: TierConfig, forcedAction?: 'Show' | 'Hide'): TierConfig =>
    applyCustomStyle(defaultTier, gr[key]?.customStyle, forcedAction);

  // Quest & progression safety (GREEN with GREEN beam by default, customizable via questItemsHighlight)
  const questDefaultTier: TierConfig = {
    id: 'A',
    label: 'Quest Items (Green + Green Beam)',
    unit: 'exalted',
    minValue: 0,
    action: 'Show',
    fontSize: 42,
    textColor: [110, 255, 140, 255],
    borderColor: [34, 197, 94, 255],
    backgroundColor: [10, 56, 26, 250],
    playEffect: 'Green',
    minimapIcon: { size: 0, color: 'Green', shape: 'Star' },
    alertSound: { id: 2, volume: 220 }
  };
  const questCfg = g.questItemsHighlight;
  if (questCfg && !questCfg.enabled) {
    blocks.push(
      renderBlock(
        'Hide',
        ['Class == "Quest Items" "Instance Local Items" "Wombgifts"'],
        tierHide,
        'Quest Items, Instance Items & Wombgifts (Hidden by user setting)'
      )
    );
  } else {
    const questStyle = questCfg?.customStyle
      ? applyCustomStyle(questDefaultTier, questCfg.customStyle, 'Show')
      : questDefaultTier;
    blocks.push(
      renderBlock(
        'Show',
        ['Class == "Quest Items" "Instance Local Items" "Wombgifts"'],
        questStyle,
        'Always show Quest Items, Instance Items & Wombgifts (Green)'
      )
    );
  }

  // Relics (Trial of the Sekhemas)
  const relicsRule = gr.relics;
  if (relicsRule?.visibility === 'hide') {
    blocks.push(
      renderBlock(
        'Hide',
        [
          'Rarity <= Magic',
          'BaseType == "Amphora Relic" "Coffer Relic" "Incense Relic" "Seal Relic" "Tapestry Relic" "Urn Relic" "Vase Relic"'
        ],
        tierHide,
        'Trial of the Sekhemas Relics (Hidden by rule)'
      )
    );
  } else {
    blocks.push(
      renderBlock(
        'Show',
        [
          'Rarity <= Magic',
          'BaseType == "Amphora Relic" "Coffer Relic" "Incense Relic" "Seal Relic" "Tapestry Relic" "Urn Relic" "Vase Relic"'
        ],
        styleFor('relics', tierC, 'Show'),
        'Trial of the Sekhemas Relics'
      )
    );
  }

  // Tablets, Trial Keys & Endgame Keys
  const tabletsRule = gr.tablets_keys;

  // 10-Trial Ultimatums & 4-Trial Sekhema Baryas
  if (tabletsRule?.visibility !== 'hide') {
    blocks.push(
      renderBlock(
        'Show',
        ['BaseType "Inscribed Ultimatum"', `ItemLevel >= ${minTrialIlvl}`],
        styleFor('tablets_keys', tierA, 'Show'),
        `10-Trial Inscribed Ultimatum (ilvl >= ${minTrialIlvl})`
      )
    );
    blocks.push(
      renderBlock(
        'Show',
        ['BaseType "Djinn Barya"', `ItemLevel >= ${minTrialIlvl}`],
        styleFor('tablets_keys', tierA, 'Show'),
        `4-Trial Sekhema Djinn Barya (ilvl >= ${minTrialIlvl})`
      )
    );
  }
  if (tabletsRule?.visibility === 'hide') {
    blocks.push(
      renderBlock(
        'Hide',
        ['Class == "Tablet" "Vault Keys" "Pinnacle Keys" "Expedition Logbook"'],
        tierHide,
        'Tablets, Vault Keys, Pinnacle Keys & Logbooks (Hidden by rule)'
      )
    );
  } else {
    blocks.push(
      renderBlock(
        'Show',
        ['Class == "Tablet" "Vault Keys" "Pinnacle Keys" "Expedition Logbook"'],
        styleFor('tablets_keys', tierA, 'Show'),
        'Tablets, Vault Keys, Pinnacle Keys & Logbooks'
      )
    );
  }

  // Waystones (level-scaled or fixed)
  const waystoneRule = gr.waystones;
  if (waystoneRule?.visibility === 'hide') {
    blocks.push(
      renderBlock('Hide', ['Class == "Waystones"'], tierHide, 'All Waystones (Hidden by rule)')
    );
  } else {
    blocks.push(
      renderBlock(
        'Show',
        ['Class == "Waystones"', 'WaystoneTier >= 15'],
        styleFor('waystones', tierA, 'Show'),
        'Endgame T15+ Waystones'
      )
    );
    if (autoScale && waystoneRule?.visibility !== 'show') {
      blocks.push(
        renderBlock(
          'Show',
          ['Class == "Waystones"', 'WaystoneTier >= 13'],
          styleFor('waystones', tierB, 'Show'),
          'High-tier Waystones (T13+)'
        )
      );
      for (const st of stages) {
        if (st.minWaystoneTier <= 1) continue;
        blocks.push(
          renderBlock(
            'Hide',
            ['Class == "Waystones"', `WaystoneTier < ${st.minWaystoneTier}`, `AreaLevel >= ${st.minAreaLevel}`],
            tierHide,
            `Hide Waystones < T${st.minWaystoneTier} at AreaLevel ${st.minAreaLevel}+`
          )
        );
      }
      blocks.push(
        renderBlock(
          'Show',
          ['Class == "Waystones"'],
          styleFor('waystones', tierC, 'Show'),
          'Active Waystones'
        )
      );
    } else {
      const activeTier = waystoneRule?.visibility === 'show' ? 1 : Math.max(1, f.minWaystoneTier);
      blocks.push(
        renderBlock(
          'Show',
          ['Class == "Waystones"', `WaystoneTier >= ${activeTier}`],
          styleFor('waystones', tierC, 'Show'),
          `Active Waystones (Tier >= ${activeTier})`
        )
      );
      if (waystoneRule?.visibility !== 'show' && f.minWaystoneTier > 1 && tierHide.action === 'Hide') {
        blocks.push(
          renderBlock(
            'Hide',
            ['Class == "Waystones"', `WaystoneTier < ${f.minWaystoneTier}`],
            tierHide,
            `Low-tier Waystones (< T${f.minWaystoneTier})`
          )
        );
      }
    }
  }

  // Jewels
  const jewelsRule = gr.jewels;
  blocks.push(
    renderBlock(
      jewelsRule?.visibility === 'hide' ? 'Hide' : 'Show',
      ['Class == "Jewels"'],
      jewelsRule?.visibility === 'hide' ? tierHide : styleFor('jewels', tierB, 'Show'),
      jewelsRule?.visibility === 'hide' ? 'All Jewels (Hidden by rule)' : 'All Jewels'
    )
  );

  // Gold (highlighted WHITE from minGoldStack, default 200 coins)
  const goldRule = gr.gold;
  const goldHighlightMin = Math.max(1, Math.round(f.minGoldStack || 200));
  const goldHugeTier: TierConfig = {
    id: 'B',
    label: 'Huge Gold Piles (2000+)',
    unit: 'exalted',
    minValue: 0,
    action: 'Show',
    fontSize: 40,
    textColor: [255, 255, 255, 255],
    borderColor: [255, 255, 255, 255],
    backgroundColor: [52, 54, 62, 242],
    playEffect: 'White',
    minimapIcon: { size: 1, color: 'White', shape: 'Circle' },
    alertSound: undefined
  };
  const goldHighlightTier: TierConfig = {
    id: 'C',
    label: `Gold (>= ${goldHighlightMin})`,
    unit: 'exalted',
    minValue: 0,
    action: 'Show',
    fontSize: 36,
    textColor: [255, 255, 255, 255],
    borderColor: [240, 244, 250, 255],
    backgroundColor: [36, 38, 44, 232],
    playEffect: 'White',
    minimapIcon: { size: 2, color: 'White', shape: 'Circle' },
    alertSound: undefined
  };
  if (goldRule?.visibility === 'hide') {
    blocks.push(
      renderBlock('Hide', ['BaseType == "Gold"'], tierHide, 'All Gold (Hidden by rule)')
    );
  } else {
    blocks.push(
      renderBlock(
        'Show',
        ['BaseType == "Gold"', 'StackSize >= 2000'],
        { ...styleFor('gold', goldHugeTier, 'Show'), alertSound: undefined },
        'Huge Gold Piles (2000+)'
      )
    );
    blocks.push(
      renderBlock(
        'Show',
        ['BaseType == "Gold"', `StackSize >= ${goldHighlightMin}`],
        { ...styleFor('gold', goldHighlightTier, 'Show'), alertSound: undefined },
        `Highlighted Gold Piles (${goldHighlightMin}+)`
      )
    );
    const smallGoldStyle: TierConfig = {
      ...tierD,
      action: 'Show',
      fontSize: 24,
      textColor: [185, 175, 145, 220],
      borderColor: [95, 85, 55, 160],
      backgroundColor: [18, 16, 10, 175],
      playEffect: undefined,
      minimapIcon: undefined,
      alertSound: undefined,
      disableDropSound: true
    };
    if (goldRule?.visibility === 'show') {
      blocks.push(
        renderBlock(
          'Show',
          ['BaseType == "Gold"'],
          smallGoldStyle,
          'Small Gold Piles (Shown quietly by rule)'
        )
      );
    } else if (autoScale) {
      for (const st of stages) {
        if (st.minGoldStack <= 1) continue;
        blocks.push(
          renderBlock(
            'Hide',
            ['BaseType == "Gold"', `StackSize < ${st.minGoldStack}`, `AreaLevel >= ${st.minAreaLevel}`],
            tierHide,
            `Hide Gold < ${st.minGoldStack} at AreaLevel ${st.minAreaLevel}+`
          )
        );
      }
      if (goldHighlightMin > 1 && tierHide.action === 'Hide') {
        blocks.push(
          renderBlock(
            'Hide',
            ['BaseType == "Gold"', `StackSize < ${goldHighlightMin}`],
            tierHide,
            `Small Gold Piles (< ${goldHighlightMin})`
          )
        );
      } else {
        blocks.push(
          renderBlock(
            'Show',
            ['BaseType == "Gold"'],
            smallGoldStyle,
            'Small Gold Piles (no highlight)'
          )
        );
      }
    } else if (goldHighlightMin > 1 && tierHide.action === 'Hide') {
      blocks.push(
        renderBlock(
          'Hide',
          ['BaseType == "Gold"', `StackSize < ${goldHighlightMin}`],
          tierHide,
          `Small Gold Piles (< ${goldHighlightMin})`
        )
      );
    }
  }

  const yellowGearTierHigh: TierConfig = {
    ...tierB,
    fontSize: 42,
    textColor: [255, 250, 150, 255],
    borderColor: [255, 235, 0, 255],
    backgroundColor: [130, 96, 8, 250],
    playEffect: 'Yellow',
    minimapIcon: { size: 0, color: 'Yellow', shape: 'Star' },
    alertSound: { id: 1, volume: 260 }
  };
  const yellowGearTierMid: TierConfig = {
    ...tierB,
    fontSize: 40,
    textColor: [255, 245, 130, 255],
    borderColor: [255, 225, 0, 255],
    backgroundColor: [110, 82, 8, 245],
    playEffect: 'Yellow',
    minimapIcon: { size: 1, color: 'Yellow', shape: 'Diamond' },
    alertSound: { id: 2, volume: 230 }
  };
  const yellowGearTierBase: TierConfig = {
    ...tierC,
    fontSize: 38,
    textColor: [255, 245, 120, 255],
    borderColor: [255, 220, 0, 255],
    backgroundColor: [95, 72, 8, 242],
    playEffect: 'Yellow',
    minimapIcon: { size: 1, color: 'Yellow', shape: 'Square' },
    alertSound: { id: 2, volume: 200 }
  };

  const showLifeFlasks = g.showLifeFlasks ?? Boolean(g.showFlasks);
  const showManaFlasks = g.showManaFlasks ?? Boolean(g.showFlasks);
  const enabledFlaskClasses = [
    ...(showLifeFlasks ? ['"Life Flasks"'] : []),
    ...(showManaFlasks ? ['"Mana Flasks"'] : [])
  ];
  const disabledFlaskClasses = [
    ...(!showLifeFlasks ? ['"Life Flasks"'] : []),
    ...(!showManaFlasks ? ['"Mana Flasks"'] : [])
  ];

  // In strict selected-only mode, Section 3.5 owns ALL weapon/armour/jewellery Show & Hide rules
  // (selectedNormalBases + checked gearTiers T5–T2). Skip Section 4 gear/slot/quality/socket/
  // chance/crafting/soft-fallback rules so zero unselected gear or jewellery can leak through.
  if (strictSelectedOnly) {
    if (enabledFlaskClasses.length > 0) {
      const label =
        enabledFlaskClasses.length === 2
          ? 'Life & Mana Flasks'
          : showLifeFlasks
            ? 'Life Flasks'
            : 'Mana Flasks';
      blocks.push(
        renderBlock(
          'Show',
          ['Rarity <= Magic', `Class == ${enabledFlaskClasses.join(' ')}`, `ItemLevel >= ${minFlaskIlvl}`],
          yellowGearTierBase,
          `${label} (ilvl >= ${minFlaskIlvl})`
        )
      );
    }
    if (disabledFlaskClasses.length > 0) {
      const label =
        disabledFlaskClasses.length === 2
          ? 'Life & Mana Flasks'
          : !showLifeFlasks
            ? 'Life Flasks'
            : 'Mana Flasks';
      blocks.push(
        renderBlock(
          'Hide',
          ['Rarity <= Magic', `Class == ${disabledFlaskClasses.join(' ')}`],
          tierHide,
          `${label} (Hidden by rule)`
        )
      );
    }

    if (tierHide.action === 'Hide') {
      blocks.push(
        renderBlock(
          'Hide',
          ['Rarity <= Rare'],
          tierHide,
          'Strict Selected Mode: Hide all remaining non-unique gear & jewellery'
        )
      );
    }

    return blocks;
  }

  // STEP 1: Strict per-slot ItemLevel & Rarity cutoffs (runs BEFORE socket/quality/defence/rare rules
  // so selecting e.g. Rings 80+ strictly removes ALL non-unique Rings below ilvl 80 with zero leaks!)
  const slotRules = g.slotRules ?? {};
  const SLOT_CLASS_MAP: Record<ItemSlotKey, { label: string; classes: string[] }> = {
    rings: { label: 'Rings', classes: ['Rings'] },
    amulets: { label: 'Amulets', classes: ['Amulets'] },
    belts: { label: 'Belts', classes: ['Belts'] },
    helmets: { label: 'Helmets', classes: ['Helmets'] },
    body_armours: { label: 'Body Armours', classes: ['Body Armours'] },
    gloves: { label: 'Gloves', classes: ['Gloves'] },
    boots: { label: 'Boots', classes: ['Boots'] },
    weapons: {
      label: 'Weapons',
      classes: [
        'Wands', 'Sceptres', 'Bows', 'Crossbows', 'Quarterstaves', 'Staves',
        'Daggers', 'One Hand Maces', 'One Hand Swords', 'Two Hand Maces',
        'Two Hand Swords', 'Spears', 'Talismans', 'Traps'
      ]
    },
    offhands: {
      label: 'Shields / Foci / Quivers',
      classes: ['Foci', 'Quivers', 'Tower Shields', 'Crest Shields', 'Targes', 'Bucklers']
    },
    flasks: { label: 'Flasks', classes: ['Life Flasks', 'Mana Flasks'] },
    charms: { label: 'Charms', classes: ['Charms'] },
    jewels: { label: 'Jewels', classes: ['Jewels'] }
  };

  const slotHideStyle: TierConfig = {
    id: 'HIDE',
    label: 'Hide (Slot rule)',
    unit: 'exalted',
    minValue: 0,
    action: 'Hide',
    fontSize: 20,
    textColor: [140, 140, 140, 180],
    borderColor: [70, 70, 70, 120],
    backgroundColor: [12, 12, 14, 150]
  };
  const slotNormalStyle: TierConfig = {
    ...tierC,
    fontSize: 36,
    textColor: [240, 240, 240, 255],
    borderColor: [180, 180, 180, 220],
    backgroundColor: [10, 10, 12, 240],
    alertSound: { id: 2, volume: 0 }
  };
  const slotMagicStyle: TierConfig = {
    ...tierC,
    fontSize: 37,
    textColor: [136, 175, 255, 255],
    borderColor: [59, 130, 246, 245],
    backgroundColor: [16, 40, 96, 242],
    playEffect: 'Blue Temp',
    minimapIcon: { size: 2, color: 'Blue', shape: 'Circle' },
    alertSound: { id: 2, volume: 180 }
  };
  const slotRareStyle: TierConfig = {
    ...tierC,
    fontSize: 40,
    textColor: [255, 240, 100, 255],
    borderColor: [235, 200, 35, 245],
    backgroundColor: [78, 68, 12, 245],
    playEffect: 'Yellow',
    minimapIcon: { size: 1, color: 'Yellow', shape: 'Diamond' },
    alertSound: { id: 2, volume: 260 }
  };

  for (const [rawKey, rule] of Object.entries(slotRules)) {
    if (!rule) continue;
    const slotKey = rawKey as ItemSlotKey;
    const meta = SLOT_CLASS_MAP[slotKey];
    if (!meta) continue;
    const classCond = `Class == ${meta.classes.map(escapeQuoted).join(' ')}`;

    // Protect chance belts (Heavy Belt / Utility Belt) if enabled (legacy path when chanceBasesHighlight is unset)
    if (g.chanceBasesHighlight === undefined && slotKey === 'belts' && g.showChanceBases && g.chanceBeltBases.length > 0) {
      for (const chunk of chunkArray(g.chanceBeltBases, MAX_BASETYPES_PER_BLOCK)) {
        blocks.push(
          renderBlock(
            'Show',
            ['Rarity == Normal', `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
            {
              ...tierA,
              fontSize: 43,
              textColor: [255, 255, 255, 255],
              borderColor: [255, 240, 0, 255],
              backgroundColor: [200, 32, 32, 252],
              playEffect: 'Red',
              minimapIcon: { size: 0, color: 'Red', shape: 'Star' },
              alertSound: { id: 1, volume: 280 }
            },
            'Chance Belt Protection (Headhunter / Mageblood)'
          )
        );
      }
    }

    if (!rule.enabled) {
      blocks.push(
        renderBlock(
          'Hide',
          ['Rarity <= Rare', classCond],
          slotHideStyle,
          `Slot Rule: Hide ${meta.label} (non-unique)`
        )
      );
      continue;
    }

    const minIlvl = clampIlvl(rule.minItemLevel);
    if (minIlvl > 1) {
      blocks.push(
        renderBlock(
          'Hide',
          ['Rarity <= Rare', classCond, `ItemLevel < ${minIlvl}`],
          slotHideStyle,
          `Slot Rule: Hide ${meta.label} below ilvl ${minIlvl}`
        )
      );
    }

    // Also hide excluded rarities strictly at the top
    if (rule.rarity === 'rare') {
      blocks.push(
        renderBlock('Hide', ['Rarity <= Magic', classCond], slotHideStyle, `Slot Rule: Hide Normal/Magic ${meta.label}`)
      );
    } else if (rule.rarity === 'magic') {
      blocks.push(
        renderBlock('Hide', ['Rarity == Normal', classCond], slotHideStyle, `Slot Rule: Hide Normal ${meta.label}`),
        renderBlock('Hide', ['Rarity == Rare', classCond], slotHideStyle, `Slot Rule: Hide Rare ${meta.label}`)
      );
    } else if (rule.rarity === 'normal') {
      blocks.push(
        renderBlock('Hide', ['Rarity >= Magic', 'Rarity <= Rare', classCond], slotHideStyle, `Slot Rule: Hide Magic/Rare ${meta.label}`)
      );
    } else if (rule.rarity === 'magic_rare') {
      blocks.push(
        renderBlock('Hide', ['Rarity == Normal', classCond], slotHideStyle, `Slot Rule: Hide Normal ${meta.label}`)
      );
    }
  }

  // Multi-socket gear (Exceptional 3-socket & extra-socket 1H/Armour bases)
  // Legacy fallback: skipped once user configures gearRules.exceptionalHighlight (handled in Section 3.5).
  const socketRule = gr.multi_socket;
  if (g.exceptionalHighlight === undefined && socketRule?.visibility !== 'hide') {
    blocks.push(
      renderBlock(
        'Show',
        ['Sockets >= 3', `ItemLevel >= ${minSocketIlvl}`],
        styleFor('multi_socket', yellowGearTierMid, 'Show'),
        `Exceptional 3-Socket gear (ilvl ${minSocketIlvl}+ crafting base)`
      )
    );
    blocks.push(
      renderBlock(
        'Show',
        ['Sockets >= 2', `ItemLevel >= ${minSocketIlvl}`, SINGLE_SOCKET_GEAR_CLASSES],
        styleFor('multi_socket', yellowGearTierMid, 'Show'),
        `Exceptional 2-Socket single-slot gear (ilvl ${minSocketIlvl}+ Boots / Gloves / Helmets / 1H / Shields / Foci)`
      )
    );
  }

  // Explicit hide for disabled non-unique Life / Mana Flasks (so Quality >= 1 doesn't re-highlight them)
  if (disabledFlaskClasses.length > 0) {
    const label =
      disabledFlaskClasses.length === 2
        ? 'Life & Mana Flasks'
        : !showLifeFlasks
          ? 'Life Flasks'
          : 'Mana Flasks';
    blocks.push(
      renderBlock(
        'Hide',
        ['Rarity <= Magic', `Class == ${disabledFlaskClasses.join(' ')}`],
        tierHide,
        `${label} (Hidden by rule)`
      )
    );
  }

  // High-quality gear
  // Legacy fallback: skipped once user configures gearRules.exceptionalHighlight (handled in Section 3.5).
  const qualRule = gr.high_quality;
  if (g.exceptionalHighlight === undefined && qualRule?.visibility !== 'hide') {
    if (minQualPct <= 20) {
      blocks.push(
        renderBlock(
          'Show',
          ['Quality >= 21', `ItemLevel >= ${minQualIlvl}`],
          styleFor('high_quality', yellowGearTierHigh, 'Show'),
          `Exceptional >20% Quality gear (ilvl ${minQualIlvl}+ crafting base)`
        )
      );
    }
    if (minQualPct < 20) {
      blocks.push(
        renderBlock(
          'Show',
          ['Quality >= 20', `ItemLevel >= ${minQualIlvl}`],
          styleFor('high_quality', yellowGearTierMid, 'Show'),
          `Exceptional 20% Quality gear (ilvl ${minQualIlvl}+)`
        )
      );
    }
    blocks.push(
      renderBlock(
        'Show',
        [`Quality >= ${minQualPct}`, `ItemLevel >= ${minQualIlvl}`],
        styleFor(
          'high_quality',
          minQualPct > 20 ? yellowGearTierHigh : minQualPct === 20 ? yellowGearTierMid : yellowGearTierBase,
          'Show'
        ),
        `Quality ${minQualPct}%+ gear (ilvl ${minQualIlvl}+)`
      )
    );
  }

  const craftRule = gr.crafting_bases;
  const normalMagicRule = gr.normal_magic;

  // High base-roll Armour/Shield/Focus bases (BaseDefencePercentile >= 90)
  // Legacy fallback: skipped once user explicitly configures gearRules.craftingHighlight (handled in Section 3.5).
  if (g.craftingHighlight === undefined && craftRule?.visibility !== 'hide' && baseLists.armour.length > 0) {
    const highBaseRollStyle: TierConfig = {
      ...yellowGearTierHigh,
      fontSize: 41,
      textColor: [230, 255, 220, 255],
      borderColor: [50, 235, 130, 255],
      backgroundColor: [18, 82, 46, 248],
      playEffect: 'Green',
      minimapIcon: { size: 1, color: 'Green', shape: 'Star' },
      alertSound: { id: 2, volume: 240 }
    };
    for (const chunk of chunkArray(baseLists.armour, MAX_BASETYPES_PER_BLOCK)) {
      blocks.push(
        renderBlock(
          'Show',
          ['BaseDefencePercentile >= 90', `ItemLevel >= ${minGearIlvl}`, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
          styleFor('crafting_bases', highBaseRollStyle, 'Show'),
          `Good Armour Base with High Defence Roll (BaseDefencePercentile >= 90%, ilvl ${minGearIlvl}+)`
        )
      );
    }
  }

  // Per-slot Show rules for items that passed the strict cutoffs above
  for (const [rawKey, rule] of Object.entries(slotRules)) {
    if (!rule || !rule.enabled) continue;
    const slotKey = rawKey as ItemSlotKey;
    const meta = SLOT_CLASS_MAP[slotKey];
    if (!meta) continue;
    const classCond = `Class == ${meta.classes.map(escapeQuoted).join(' ')}`;
    const minIlvl = clampIlvl(rule.minItemLevel);
    const basePool: string[] = !rule.onlyGoodBases
      ? []
      : slotKey === 'rings'
        ? baseLists.rings
        : slotKey === 'amulets'
          ? baseLists.amuletsBelts.filter((b) => /amulet/i.test(b))
          : slotKey === 'belts'
            ? baseLists.amuletsBelts.filter((b) => !/amulet/i.test(b))
            : slotKey === 'weapons'
              ? baseLists.weapons
              : ['helmets', 'body_armours', 'gloves', 'boots', 'offhands'].includes(slotKey)
                ? baseLists.armour
                : [];

    const emitShow = (rarityCond: string[], style: TierConfig, label: string) => {
      if (basePool.length > 0) {
        for (const chunk of chunkArray(basePool, MAX_BASETYPES_PER_BLOCK)) {
          blocks.push(
            renderBlock(
              'Show',
              [...rarityCond, classCond, `ItemLevel >= ${minIlvl}`, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
              style,
              `Slot Rule: Show ${meta.label} (${label}, Good bases, ilvl >= ${minIlvl})`
            )
          );
        }
      } else {
        blocks.push(
          renderBlock(
            'Show',
            [...rarityCond, classCond, `ItemLevel >= ${minIlvl}`],
            style,
            `Slot Rule: Show ${meta.label} (${label}, ilvl >= ${minIlvl})`
          )
        );
      }
    };

    if (rule.rarity === 'all') {
      emitShow(['Rarity == Rare'], slotRareStyle, 'Rare');
      emitShow(['Rarity == Magic'], slotMagicStyle, 'Magic');
      emitShow(['Rarity == Normal'], slotNormalStyle, 'Normal');
    } else if (rule.rarity === 'magic_rare') {
      emitShow(['Rarity == Rare'], slotRareStyle, 'Rare');
      emitShow(['Rarity == Magic'], slotMagicStyle, 'Magic');
    } else if (rule.rarity === 'rare') {
      emitShow(['Rarity == Rare'], slotRareStyle, 'Rare');
    } else if (rule.rarity === 'magic') {
      emitShow(['Rarity == Magic'], slotMagicStyle, 'Magic');
    } else {
      emitShow(['Rarity == Normal'], slotNormalStyle, 'Normal');
    }

    // Hide any remaining non-good bases in this slot when onlyGoodBases is checked
    if (basePool.length > 0) {
      blocks.push(
        renderBlock(
          'Hide',
          ['Rarity <= Rare', classCond],
          slotHideStyle,
          `Slot Rule: Hide non-top ${meta.label}`
        )
      );
    }
  }

  // Good-Base Magic & Rare Rings (Dark Blue)
  if (craftRule?.visibility !== 'hide' && g.showMagicRareRings && baseLists.rings.length > 0) {
    const darkBlueRingStyle: TierConfig = {
      id: 'C',
      label: 'Good-Base Rings (Dark Blue)',
      unit: 'exalted',
      minValue: 1,
      action: 'Show',
      fontSize: 40,
      textColor: [170, 210, 255, 255],
      borderColor: [55, 130, 255, 255],
      backgroundColor: [10, 28, 95, 245],
      playEffect: 'Blue',
      minimapIcon: { size: 1, color: 'Blue', shape: 'Diamond' },
      alertSound: { id: 2, volume: 220 }
    };
    for (const chunk of chunkArray(baseLists.rings, MAX_BASETYPES_PER_BLOCK)) {
      blocks.push(
        renderBlock(
          'Show',
          ['Rarity >= Magic', 'Rarity <= Rare', `ItemLevel >= ${minRingIlvl}`, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
          styleFor('crafting_bases', darkBlueRingStyle, 'Show'),
          `Good-Base Rings (Magic & Rare, ilvl >= ${minRingIlvl}, Dark Blue)`
        )
      );
    }
  }

  // Tiered Rare Drops (UnidentifiedItemTier) & Good-Base Rares (glowing Yellow)
  const raresRule = gr.rares;
  const showAllRaresEffective = raresRule?.visibility === 'show' || g.showAllRares;
  const minRareModTier = Math.max(0, Math.min(5, Math.round(g.minRareTierHighlight)));
  const customGearTiers =
    Array.isArray(config.filter.gearTiers) && config.filter.gearTiers.length > 0
      ? [...config.filter.gearTiers].sort((a, b) => b.minUnidentifiedTier - a.minUnidentifiedTier)
      : null;

  if (raresRule?.visibility === 'hide') {
    blocks.push(
      renderBlock('Hide', ['Rarity == Rare'], tierHide, 'All Rare items (Hidden by rule)')
    );
  } else if (customGearTiers) {
    for (const gt of customGearTiers) {
      const gtIlvl = clampIlvl(gt.minItemLevel);
      const gtStyle: TierConfig = {
        id: gt.action === 'Hide' ? 'HIDE' : 'B',
        label: gt.label,
        unit: 'exalted',
        minValue: 0,
        action: gt.action,
        fontSize: gt.fontSize,
        textColor: gt.textColor,
        borderColor: gt.borderColor,
        backgroundColor: gt.backgroundColor,
        playEffect: gt.playEffect || undefined,
        minimapIcon: gt.minimapIcon ?? undefined,
        alertSound: gt.alertSound ?? undefined
      };
      const baseConds = [
        'Rarity == Rare',
        `UnidentifiedItemTier >= ${gt.minUnidentifiedTier}`,
        `ItemLevel >= ${gtIlvl}`
      ];
      const selectedForTier = Array.from(
        new Set((g.selectedNormalBases ?? []).map((b) => b.trim()).filter(Boolean))
      );
      if (gt.onlySelectedBases) {
        if (selectedForTier.length > 0) {
          for (const chunk of chunkArray(selectedForTier, MAX_BASETYPES_PER_BLOCK)) {
            blocks.push(
              renderBlock(
                gt.action,
                [...baseConds, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
                gtStyle,
                `Gear Tier ${gt.id}: ${gt.label} (Selected bases, ilvl ${gtIlvl}+)`
              )
            );
          }
        }
      } else if (gt.onlyGoodBases && baseLists.allEndgameGear.length > 0) {
        for (const chunk of chunkArray(baseLists.allEndgameGear, MAX_BASETYPES_PER_BLOCK)) {
          blocks.push(
            renderBlock(
              gt.action,
              [...baseConds, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
              gtStyle,
              `Gear Tier ${gt.id}: ${gt.label} (Good bases, ilvl ${gtIlvl}+)`
            )
          );
        }
      } else {
        blocks.push(
          renderBlock(
            gt.action,
            baseConds,
            gtStyle,
            `Gear Tier ${gt.id}: ${gt.label} (ilvl ${gtIlvl}+)`
          )
        );
      }
    }
    if (showAllRaresEffective) {
      blocks.push(
        renderBlock(
          'Show',
          ['Rarity == Rare', 'Class == "Amulets" "Rings" "Belts"', `ItemLevel >= ${minRareIlvl}`],
          styleFor('rares', yellowGearTierMid, 'Show'),
          `Endgame Rare Jewellery (Amulets / Rings / Belts ilvl ${minRareIlvl}+)`
        )
      );
      blocks.push(
        renderBlock(
          'Show',
          ['Rarity == Rare', `ItemLevel >= ${minRareIlvl}`],
          styleFor('rares', yellowGearTierBase, 'Show'),
          `All Rare Gear (ilvl >= ${minRareIlvl}, Shown by rule)`
        )
      );
    } else if (baseLists.allEndgameGear.length > 0) {
      for (const chunk of chunkArray(baseLists.jewellery, MAX_BASETYPES_PER_BLOCK)) {
        blocks.push(
          renderBlock(
            'Show',
            ['Rarity == Rare', `ItemLevel >= ${minRareIlvl}`, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
            styleFor('rares', yellowGearTierMid, 'Show'),
            `Endgame Good-Base Rare Jewellery (ilvl ${minRareIlvl}+)`
          )
        );
      }
      for (const chunk of chunkArray(baseLists.allEndgameGear, MAX_BASETYPES_PER_BLOCK)) {
        blocks.push(
          renderBlock(
            'Show',
            ['Rarity == Rare', `ItemLevel >= ${minRareIlvl}`, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
            styleFor('rares', config.filter.classicHighlightTheme ? {
              ...tierC,
              fontSize: 38,
              textColor: [254, 240, 138, 255],
              borderColor: [215, 190, 45, 235],
              backgroundColor: [78, 72, 16, 242],
              alertSound: { id: 2, volume: 180 }
            } : yellowGearTierBase, 'Show'),
            `Good-Base Endgame Rares (ilvl >= ${minRareIlvl})`
          )
        );
      }
    }
  } else if (showAllRaresEffective) {
    if (minRareModTier > 0) {
      if (minRareModTier <= 5) {
        blocks.push(
          renderBlock(
            'Show',
            ['Rarity == Rare', 'UnidentifiedItemTier >= 5', `ItemLevel >= ${minRareIlvl}`],
            styleFor('rares', yellowGearTierHigh, 'Show'),
            `Tier 5 Rare Drops (ilvl ${minRareIlvl}+ Highest Modifier Tier Potential)`
          )
        );
      }
      if (minRareModTier <= 4) {
        blocks.push(
          renderBlock(
            'Show',
            ['Rarity == Rare', 'UnidentifiedItemTier >= 4', `ItemLevel >= ${minRareIlvl}`],
            styleFor('rares', yellowGearTierMid, 'Show'),
            `Tier 4 Rare Drops (ilvl ${minRareIlvl}+ High Modifier Tier Potential)`
          )
        );
      }
      if (minRareModTier <= 3) {
        blocks.push(
          renderBlock(
            'Show',
            ['Rarity == Rare', 'UnidentifiedItemTier >= 3', `ItemLevel >= ${minRareIlvl}`],
            styleFor('rares', yellowGearTierMid, 'Show'),
            `Tier 3 Rare Drops (ilvl ${minRareIlvl}+ Good Modifier Tier Potential)`
          )
        );
      }
    }
    blocks.push(
      renderBlock(
        'Show',
        ['Rarity == Rare', 'Class == "Amulets" "Rings" "Belts"', `ItemLevel >= ${minRareIlvl}`],
        styleFor('rares', yellowGearTierMid, 'Show'),
        `Endgame Rare Jewellery (Amulets / Rings / Belts ilvl ${minRareIlvl}+)`
      )
    );
    blocks.push(
      renderBlock(
        'Show',
        ['Rarity == Rare', `ItemLevel >= ${minRareIlvl}`],
        styleFor('rares', yellowGearTierBase, 'Show'),
        `All Rare Gear (ilvl >= ${minRareIlvl}, Shown by rule)`
      )
    );
  } else if (baseLists.allEndgameGear.length > 0) {
    if (minRareModTier > 0) {
      if (minRareModTier <= 5) {
        for (const chunk of chunkArray(baseLists.allEndgameGear, MAX_BASETYPES_PER_BLOCK)) {
          blocks.push(
            renderBlock(
              'Show',
              ['Rarity == Rare', 'UnidentifiedItemTier >= 5', `ItemLevel >= ${minRareIlvl}`, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
              styleFor('rares', yellowGearTierHigh, 'Show'),
              `Tier 5 Good-Base Rare Drops (ilvl ${minRareIlvl}+ Highest Modifier Tier Potential)`
            )
          );
        }
      }
      if (minRareModTier <= 4) {
        for (const chunk of chunkArray(baseLists.allEndgameGear, MAX_BASETYPES_PER_BLOCK)) {
          blocks.push(
            renderBlock(
              'Show',
              ['Rarity == Rare', 'UnidentifiedItemTier >= 4', `ItemLevel >= ${minRareIlvl}`, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
              styleFor('rares', yellowGearTierMid, 'Show'),
              `Tier 4 Good-Base Rare Drops (ilvl ${minRareIlvl}+ High Modifier Tier Potential)`
            )
          );
        }
      }
      if (minRareModTier <= 3) {
        for (const chunk of chunkArray(baseLists.allEndgameGear, MAX_BASETYPES_PER_BLOCK)) {
          blocks.push(
            renderBlock(
              'Show',
              ['Rarity == Rare', 'UnidentifiedItemTier >= 3', `ItemLevel >= ${minRareIlvl}`, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
              styleFor('rares', yellowGearTierMid, 'Show'),
              `Tier 3 Good-Base Rare Drops (ilvl ${minRareIlvl}+ Good Modifier Tier Potential)`
            )
          );
        }
      }
    }
    for (const chunk of chunkArray(baseLists.jewellery, MAX_BASETYPES_PER_BLOCK)) {
      blocks.push(
        renderBlock(
          'Show',
          ['Rarity == Rare', `ItemLevel >= ${minRareIlvl}`, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
          styleFor('rares', yellowGearTierMid, 'Show'),
          `Endgame Good-Base Rare Jewellery (ilvl ${minRareIlvl}+)`
        )
      );
    }
    for (const chunk of chunkArray(baseLists.allEndgameGear, MAX_BASETYPES_PER_BLOCK)) {
      blocks.push(
        renderBlock(
          'Show',
          ['Rarity == Rare', `ItemLevel >= ${minRareIlvl}`, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
          styleFor('rares', config.filter.classicHighlightTheme ? {
            ...tierC,
            fontSize: 38,
            textColor: [254, 240, 138, 255],
            borderColor: [215, 190, 45, 235],
            backgroundColor: [78, 72, 16, 242],
            alertSound: { id: 2, volume: 180 }
          } : yellowGearTierBase, 'Show'),
          `Good-Base Endgame Rares (ilvl >= ${minRareIlvl})`
        )
      );
    }
  }

  // High-ilvl crafting bases, Breach Rings & Valuable Normal Chance Bases
  if (craftRule?.visibility !== 'hide') {
    if (g.chanceBasesHighlight === undefined && normalMagicRule?.visibility !== 'hide' && g.showChanceBases) {
      const chanceBelts = Array.isArray(g.chanceBeltBases)
        ? g.chanceBeltBases.map((b) => b.trim()).filter(Boolean)
        : ['Heavy Belt', 'Utility Belt'];

      if (chanceBelts.length > 0) {
        // Dedicated ultra-bright red highlight for configured Chance Belt Bases (default Headhunter / Mageblood)
        const chanceBeltStyle: TierConfig = {
          id: 'S',
          label: 'Chance Belts (Headhunter / Mageblood)',
          unit: 'exalted',
          minValue: 40,
          action: 'Show',
          fontSize: 44,
          textColor: [255, 255, 255, 255],
          borderColor: [255, 220, 0, 255],
          backgroundColor: [225, 0, 25, 255],
          playEffect: 'Red',
          minimapIcon: { size: 0, color: 'Red', shape: 'Star' },
          alertSound: { id: 6, volume: 300 }
        };
        for (const chunk of chunkArray(chanceBelts, MAX_BASETYPES_PER_BLOCK)) {
          blocks.push(
            renderBlock(
              'Show',
              ['Rarity == Normal', `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
              chanceBeltStyle,
              'Chance Bases: Headhunter (Heavy Belt) & Mageblood (Utility Belt)'
            )
          );
        }
      }

      const chanceBeltSet = new Set(chanceBelts.map((b) => b.toLowerCase()));
      const useDivineThreshold =
        typeof g.minChanceUniqueDivine === 'number' && Number.isFinite(g.minChanceUniqueDivine) && g.minChanceUniqueDivine > 0;
      const minChanceDiv = useDivineThreshold ? g.minChanceUniqueDivine! : 0;

      const highChanceStyle: TierConfig = {
        id: 'A',
        label: 'High-Value Chance Bases',
        unit: 'exalted',
        minValue: 40,
        action: 'Show',
        fontSize: 42,
        textColor: [255, 255, 255, 255],
        borderColor: [255, 45, 45, 255],
        backgroundColor: [210, 15, 15, 252],
        playEffect: 'Red',
        minimapIcon: { size: 0, color: 'Red', shape: 'Diamond' },
        alertSound: { id: 1, volume: 280 }
      };

      const highChanceBasesSet = new Set<string>(useDivineThreshold ? [] : ['Fierce Greathelm']);
      const extraChanceBaseNames = new Set([
        'Fierce Greathelm',
        'Stellar Amulet',
        'Sapphire Ring',
        'Amethyst Ring',
        'Silk Robe'
      ]);

      for (const grp of uniqueGroups) {
        if (
          grp.forceHide ||
          chanceBeltSet.has(grp.baseType.toLowerCase()) ||
          /(Relic|Tablet)$/i.test(grp.baseType)
        ) {
          continue;
        }
        if (useDivineThreshold) {
          if (grp.hasChanceable && grp.maxDivineValue >= minChanceDiv) {
            highChanceBasesSet.add(grp.baseType);
          }
        } else if (
          (grp.hasChanceable || extraChanceBaseNames.has(grp.baseType)) &&
          (grp.assignedTier === 'S' || grp.maxExaltedValue >= 40)
        ) {
          highChanceBasesSet.add(grp.baseType);
        }
      }

      for (const chunk of chunkArray(Array.from(highChanceBasesSet), MAX_BASETYPES_PER_BLOCK)) {
        blocks.push(
          renderBlock(
            'Show',
            ['Rarity == Normal', `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
            styleFor('crafting_bases', highChanceStyle, 'Show'),
            useDivineThreshold
              ? `Expensive Normal Chance Bases (>= ${minChanceDiv} Div Unique)`
              : 'High-Value Normal Chance Bases (Bright Red / Orb of Chance targets)'
          )
        );
      }

      if (!useDivineThreshold) {
        const midChanceBases = uniqueGroups
          .filter(
            (grp) =>
              grp.hasChanceable &&
              !grp.forceHide &&
              grp.assignedTier === 'A' &&
              grp.maxExaltedValue < 50 &&
              !/(Relic|Tablet)$/i.test(grp.baseType)
          )
          .map((grp) => grp.baseType);

        for (const chunk of chunkArray(midChanceBases, MAX_BASETYPES_PER_BLOCK)) {
          blocks.push(
            renderBlock(
              'Show',
              ['Rarity == Normal', `ItemLevel >= ${minGearIlvl}`, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
              styleFor('crafting_bases', tierC, 'Show'),
              `Valuable Normal Chance Bases (ilvl ${minGearIlvl}+ / A-Tier Unique targets)`
            )
          );
        }
      }
    }

    blocks.push(
      renderBlock(
        'Show',
        ['BaseType == "Breach Ring"', `ItemLevel >= ${minBreachIlvl}`],
        styleFor('crafting_bases', yellowGearTierMid, 'Show'),
        `High-ilvl Breach Rings (ilvl >= ${minBreachIlvl}, Yellow)`
      )
    );
    for (const chunk of chunkArray(baseLists.allEndgameGear, MAX_BASETYPES_PER_BLOCK)) {
      blocks.push(
        renderBlock(
          'Show',
          ['Rarity <= Magic', `ItemLevel >= ${minTopCraftIlvl}`, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
          styleFor('crafting_bases', yellowGearTierMid, 'Show'),
          `Top Endgame Good Crafting Bases (ilvl >= ${minTopCraftIlvl}, Yellow)`
        )
      );
    }

  const classicTheme = Boolean(config.filter.classicHighlightTheme);
  const classicNormalBaseStyle: TierConfig = {
    ...tierC,
    fontSize: 36,
    textColor: [232, 236, 242, 255],
    borderColor: [110, 118, 132, 210],
    backgroundColor: [8, 9, 12, 245],
    alertSound: { id: 2, volume: 0 }
  };
  const classicMagicBaseStyle: TierConfig = {
    ...tierC,
    fontSize: 37,
    textColor: [147, 197, 253, 255],
    borderColor: [59, 130, 246, 235],
    backgroundColor: [16, 40, 88, 242],
    alertSound: { id: 2, volume: 0 }
  };
  const classicRareBaseStyle: TierConfig = {
    ...tierC,
    fontSize: 38,
    textColor: [254, 240, 138, 255],
    borderColor: [215, 190, 45, 235],
    backgroundColor: [78, 72, 16, 242],
    alertSound: { id: 2, volume: 180 }
  };
  const normalBaseStyle = classicTheme ? classicNormalBaseStyle : yellowGearTierMid;
  const magicBaseStyle = classicTheme ? classicMagicBaseStyle : yellowGearTierBase;
  const rareBaseStyle = classicTheme ? classicRareBaseStyle : yellowGearTierBase;

  // Separate per-rarity ItemLevel rules for White (Normal) & Blue (Magic) gear
    if (normalMagicRule?.visibility !== 'hide') {
      if (g.showAllNormal) {
        blocks.push(
          renderBlock(
            'Show',
            ['Rarity == Normal', `ItemLevel >= ${minNormalIlvl}`],
            styleFor('crafting_bases', normalBaseStyle, 'Show'),
            `All Normal (White) gear (ilvl >= ${minNormalIlvl})`
          )
        );
      } else {
        for (const chunk of chunkArray(baseLists.allEndgameGear, MAX_BASETYPES_PER_BLOCK)) {
          blocks.push(
            renderBlock(
              'Show',
              ['Rarity == Normal', `ItemLevel >= ${minNormalIlvl}`, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
              styleFor('crafting_bases', normalBaseStyle, 'Show'),
              `Good Normal (White) Bases (ilvl >= ${minNormalIlvl})`
            )
          );
        }
      }

      if (g.showAllMagic) {
        blocks.push(
          renderBlock(
            'Show',
            ['Rarity == Magic', `ItemLevel >= ${minMagicIlvl}`],
            styleFor('crafting_bases', magicBaseStyle, 'Show'),
            `All Magic (Blue) gear (ilvl >= ${minMagicIlvl})`
          )
        );
      } else {
        for (const chunk of chunkArray(baseLists.allEndgameGear, MAX_BASETYPES_PER_BLOCK)) {
          blocks.push(
            renderBlock(
              'Show',
              ['Rarity == Magic', `ItemLevel >= ${minMagicIlvl}`, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
              styleFor('crafting_bases', magicBaseStyle, 'Show'),
              `Good Magic (Blue) Bases (ilvl >= ${minMagicIlvl})`
            )
          );
        }
      }
    }

    const jewelleryCraftBaseStyle: TierConfig = classicTheme ? classicRareBaseStyle : yellowGearTierMid;
    const gearCraftBaseStyle: TierConfig = rareBaseStyle;
    const goodWeaponAndArmourBases = baseLists.weaponsAndArmour;

    if (autoScale && craftRule?.visibility !== 'show') {
      for (const st of stages) {
        const minJewelleryIlvl = Math.max(minJewelleryIlvlBase, Math.min(st.minCraftingBaseIlvl, 78));
        const minGearBaseIlvl = Math.max(minGearIlvl, st.minCraftingBaseIlvl);
        for (const chunk of chunkArray(baseLists.jewellery, MAX_BASETYPES_PER_BLOCK)) {
          const jewelleryConds = [
            'Rarity <= Magic',
            `ItemLevel >= ${minJewelleryIlvl}`,
            `AreaLevel >= ${st.minAreaLevel}`,
            ...(st.maxAreaLevel !== null ? [`AreaLevel <= ${st.maxAreaLevel}`] : []),
            `BaseType == ${chunk.map(escapeQuoted).join(' ')}`
          ];
          blocks.push(
            renderBlock(
              'Show',
              jewelleryConds,
              styleFor('crafting_bases', jewelleryCraftBaseStyle, 'Show'),
              `Good Jewellery Bases ilvl >= ${minJewelleryIlvl} (${st.label})`
            )
          );
        }

        for (const chunk of chunkArray(goodWeaponAndArmourBases, MAX_BASETYPES_PER_BLOCK)) {
          const conds = [
            'Rarity <= Magic',
            `ItemLevel >= ${minGearBaseIlvl}`,
            `AreaLevel >= ${st.minAreaLevel}`,
            ...(st.maxAreaLevel !== null ? [`AreaLevel <= ${st.maxAreaLevel}`] : []),
            `BaseType == ${chunk.map(escapeQuoted).join(' ')}`
          ];
          blocks.push(
            renderBlock(
              'Show',
              conds,
              styleFor('crafting_bases', gearCraftBaseStyle, 'Show'),
              `Good Weapon & Armour Bases ilvl >= ${minGearBaseIlvl} (${st.label})`
            )
          );
        }
      }
    } else {
      const minCraftIlvl = craftRule?.visibility === 'show' ? minGearIlvl : Math.max(minGearIlvl, f.minCraftingBaseItemLevel);
      for (const chunk of chunkArray(baseLists.jewellery, MAX_BASETYPES_PER_BLOCK)) {
        blocks.push(
          renderBlock(
            'Show',
            ['Rarity <= Magic', `ItemLevel >= ${Math.min(minCraftIlvl, Math.max(minJewelleryIlvlBase, 78))}`, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
            styleFor('crafting_bases', jewelleryCraftBaseStyle, 'Show'),
            `Good Jewellery Crafting Bases (ilvl >= ${Math.min(minCraftIlvl, Math.max(minJewelleryIlvlBase, 78))})`
          )
        );
      }
      for (const chunk of chunkArray(goodWeaponAndArmourBases, MAX_BASETYPES_PER_BLOCK)) {
        blocks.push(
          renderBlock(
            'Show',
            ['Rarity <= Magic', `ItemLevel >= ${minCraftIlvl}`, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
            styleFor('crafting_bases', gearCraftBaseStyle, 'Show'),
            `Good Weapon & Armour Crafting Bases (ilvl >= ${minCraftIlvl})`
          )
        );
      }
    }
  }

  // Life & Mana Flasks
  if (enabledFlaskClasses.length > 0) {
    const label =
      enabledFlaskClasses.length === 2
        ? 'Life & Mana Flasks'
        : showLifeFlasks
          ? 'Life Flasks'
          : 'Mana Flasks';
    blocks.push(
      renderBlock(
        'Show',
        ['Rarity <= Magic', `Class == ${enabledFlaskClasses.join(' ')}`, `ItemLevel >= ${minFlaskIlvl}`],
        yellowGearTierBase,
        `${label} (ilvl >= ${minFlaskIlvl})`
      )
    );
  }

  // Normal / Magic gear & strict ilvl Hide
  if (normalMagicRule?.visibility === 'hide') {
    blocks.push(
      renderBlock(
        'Hide',
        ['Rarity <= Magic'],
        tierHide,
        'All Normal & Magic gear (Hidden by rule)'
      )
    );
  } else if (normalMagicRule?.visibility === 'show') {
    blocks.push(
      renderBlock(
        'Show',
        ['Rarity <= Magic', `ItemLevel >= ${minGearIlvl}`],
        styleFor('normal_magic', yellowGearTierBase, 'Show'),
        `All Normal & Magic gear ilvl ${minGearIlvl}+ (Shown by rule)`
      )
    );
  }

  // Fallback Hide: hide ALL gear below minGearIlvl and any remaining low-value gear
  if (tierHide.action === 'Hide') {
    if (g.hideBelowItemLevel) {
      blocks.push(
        renderBlock(
          'Hide',
          ['Rarity <= Rare', `ItemLevel < ${minGearIlvl}`],
          tierHide,
          `Hide all gear below ItemLevel ${minGearIlvl}`
        )
      );
    }
    blocks.push(
      renderBlock(
        'Hide',
        ['Rarity <= Rare'],
        tierHide,
        'Hide low-value / bad-base Normal / Magic / Rare clutter'
      )
    );
  } else {
    blocks.push(
      renderBlock(
        'Show',
        ['Rarity <= Rare', `ItemLevel >= ${minGearIlvl}`],
        yellowGearTierBase,
        `Fallback Show (Soft strictness, ilvl ${minGearIlvl}+)`
      )
    );
    if (g.hideBelowItemLevel) {
      blocks.push(
        renderBlock(
          'Hide',
          ['Rarity <= Rare', `ItemLevel < ${minGearIlvl}`],
          tierHide,
          `Hide all gear below ItemLevel ${minGearIlvl}`
        )
      );
    }
  }

  return blocks;
}

export interface BuiltFilterOutput {
  filterText: string;
  overrideOnlyText: string;
  ambiguousUniques: UniqueBaseGroup[];
  tierCounts: Record<TierId, number>;
  blockCount: number;
  validationErrors: string[];
}

/**
 * Builds a complete PoE 2 .filter file and market-override section from live market prices
 * and user color/visibility overrides.
 */
export function buildMarketFilter(
  config: AppConfig,
  snapshot: MarketSnapshot
): BuiltFilterOutput {
  const tierMap = new Map(config.filter.tiers.map((t) => [t.id, t]));
  const tierCounts: Record<TierId, number> = { S: 0, A: 0, B: 0, C: 0, D: 0, HIDE: 0 };
  const useTierListMode = Boolean(config.filter.useTierListMode);
  const rawItemRules = config.filter.itemRules ?? {};
  const rawGroupRules = config.filter.groupRules ?? {};
  const tlStyles = config.filter.tierListStyles ?? {};

  // In Tier List mode, column styles drive the filter directly — stale per-item customStyle
  // overrides on currency/unique market rows (e.g. old Chaos Orb brown box) are stripped,
  // while ALL drag-and-drop tierOverrides, Show/Hide visibility, minPrice, extra conditions,
  // and non-market manual base rules (e.g. Warbow/Greatbow) are faithfully honored in-game.
  const itemRules: Record<string, ItemOverrideRule> = useTierListMode
    ? Object.fromEntries(
        Object.entries(rawItemRules)
          .map(([k, rule]): [string, ItemOverrideRule] | null => {
            const keepCustomStyle =
              rule.kind === 'other' &&
              !rule.key.startsWith('unique:') &&
              !rule.tierOverride;
            const cleaned: ItemOverrideRule = keepCustomStyle
              ? rule
              : { ...rule, customStyle: undefined };
            const hasMeaningfulRule =
              cleaned.visibility !== 'auto' ||
              Boolean(cleaned.tierOverride) ||
              Boolean(cleaned.customStyle) ||
              Boolean(cleaned.minPrice) ||
              Boolean(cleaned.rarity) ||
              cleaned.minItemLevel !== undefined ||
              cleaned.maxItemLevel !== undefined ||
              cleaned.minAreaLevel !== undefined ||
              cleaned.maxAreaLevel !== undefined ||
              cleaned.minStackSize !== undefined ||
              cleaned.minQuality !== undefined ||
              cleaned.minSockets !== undefined;
            return hasMeaningfulRule ? [k, cleaned] : null;
          })
          .filter((entry): entry is [string, ItemOverrideRule] => entry !== null)
      )
    : rawItemRules;

  const groupRules: Partial<Record<FilterGroupKey, GroupRule>> = useTierListMode
    ? Object.fromEntries(
        Object.entries(rawGroupRules)
          .filter(([k, rule]) => rule && (rule.visibility === 'hide' || k === 'gold'))
          .map(([k, rule]) => [k, k === 'gold' ? rule! : { visibility: rule!.visibility }])
      )
    : rawGroupRules;

  const emittedRuleKeys = new Set<string>();

  // Apply Uniques tab column styles to a dedicated uniqueTierMap when in Tier List mode,
  // and track them so styleUniqueTier() does NOT overwrite user-selected colors/sounds/beams.
  const uniqueTierMap = new Map(tierMap);
  const preserveUniqueTierIds = new Set<TierId>();
  if (useTierListMode && tlStyles.uniques) {
    const applyTlStyle = (tierId: TierId, entry?: { hidden: boolean; customStyle: CustomItemStyle }) => {
      if (!entry) return;
      const base = uniqueTierMap.get(tierId) ?? tierMap.get('B')!;
      uniqueTierMap.set(tierId, applyCustomStyle(base, entry.customStyle, entry.hidden ? 'Hide' : 'Show'));
      preserveUniqueTierIds.add(tierId);
    };
    applyTlStyle('S', tlStyles.uniques.excellent);
    applyTlStyle('A', tlStyles.uniques.restricted ?? tlStyles.uniques.good);
    applyTlStyle('B', tlStyles.uniques.good);
    applyTlStyle('C', tlStyles.uniques.potential);
    applyTlStyle('D', tlStyles.uniques.class_specific);
    applyTlStyle('HIDE', tlStyles.uniques.other);
  }

  const uniqueGroups = groupUniquesByBaseType(
    snapshot.items,
    config.filter.tiers,
    snapshot.rates,
    itemRules,
    groupRules,
    Boolean(config.filter.promoteCuratedUniques)
  );
  for (const group of uniqueGroups) {
    for (const u of group.uniques) {
      const k = `unique:${u.name.trim()}`;
      if (itemRules[k]) emittedRuleKeys.add(k);
    }
    const baseK = `base:${group.baseType.trim()}`;
    const baseRule = itemRules[baseK];
    if (baseRule && baseRule.rarity === 'Unique') {
      emittedRuleKeys.add(baseK);
    }
  }

  const ambiguousUniques = uniqueGroups.filter((g) => g.isAmbiguous);

  const autoLevelScaling = Boolean(config.filter.autoLevelScaling);
  const levelStages = config.filter.levelStages ?? [];
  const currHlCfg = config.filter.currencyHighlightThreshold ?? { value: 5, unit: 'exalted' as const };
  const currencyMinEx = convertPriceToExalted(currHlCfg.value, currHlCfg.unit, snapshot.rates);
  const hlCfg = config.filter.highlightThreshold ?? { value: 5, unit: 'exalted' as const };
  const hlEx = convertPriceToExalted(hlCfg.value, hlCfg.unit, snapshot.rates);
  const hlChaos = snapshot.rates.chaosInExalted > 0 ? hlEx / snapshot.rates.chaosInExalted : 0;
  const hlDiv = snapshot.rates.divineInExalted > 0 ? hlEx / snapshot.rates.divineInExalted : 0;

  const header = [
    `# ============================================================================`,
    `# PoE 2 Market-Synced Loot Filter (${config.filter.filterName})`,
    `# League: ${snapshot.league}`,
    `# Generated: ${new Date().toISOString()} (Market Snapshot: ${snapshot.updatedAt})`,
    `# Rates: 1 Divine = ${snapshot.rates.divineInExalted.toFixed(1)} Exalted = ${snapshot.rates.divineInChaos.toFixed(1)} Chaos | 1 Chaos = ${snapshot.rates.chaosInExalted.toFixed(2)} Exalted`,
    `# Highlight: Currency >= ${currencyMinEx.toFixed(1)} Ex | Items & Good Uniques >= ${hlEx.toFixed(1)} Ex (~${hlChaos.toFixed(2)} Chaos / ~${hlDiv.toFixed(3)} Divine)`,
    `# Strictness: ${config.filter.strictness} | Auto Level Scaling: ${autoLevelScaling ? 'ON (AreaLevel 1 -> 82+)' : 'OFF'}`,
    `# ============================================================================`,
    ''
  ].join('\n');

  const currencyBlocks = buildCurrencyAndConsumableBlocks(
    snapshot.items,
    tierMap,
    snapshot,
    itemRules,
    groupRules,
    autoLevelScaling,
    levelStages,
    currencyMinEx,
    tierCounts,
    emittedRuleKeys,
    useTierListMode
  );
  const uncutGemBlocks = buildUncutGemBlocks(
    snapshot.items,
    tierMap,
    snapshot,
    config.filter.minUncutGemLevel,
    itemRules,
    groupRules,
    autoLevelScaling,
    levelStages,
    tierCounts,
    emittedRuleKeys
  );
  const uniqueBlocks = buildUniqueBlocks(
    uniqueGroups,
    uniqueTierMap,
    groupRules,
    autoLevelScaling,
    levelStages,
    tierCounts,
    config.filter.mode === 'standalone',
    Boolean(config.filter.hideUniquesBelowHighlight),
    itemRules,
    Boolean(config.filter.classicHighlightTheme),
    preserveUniqueTierIds
  );
  const manualExtraBlocks = buildManualExtraRulesBlocks(itemRules, emittedRuleKeys, tierMap);
  const strictSelectedOnly = useTierListMode && Boolean(config.filter.gearRules?.onlySelectedGearTiers);
  const mappingBlocks = buildMappingAndGearBlocks(config, tierMap, uniqueGroups, strictSelectedOnly);

  // Emit explicit Tier List Base styles (Chance Bases / Gear Bases / Jewellery Bases) when configured
  const tierListBaseBlocks: string[] = [];
  if (useTierListMode) {
    const onlySelectedGearTiers = Boolean(config.filter.gearRules?.onlySelectedGearTiers);
    const selectedNormalBases = Array.from(
      new Set((config.filter.gearRules?.selectedNormalBases ?? []).map((b) => b.trim()).filter(Boolean))
    );

    const fallbackTier = tierMap.get('B') ?? tierMap.get('D')!;
    const chanceFavStyle = tlStyles.chanceBases?.favourite;
    const chanceList = config.filter.gearRules?.chanceBeltBases ?? ['Heavy Belt', 'Utility Belt'];
    const chanceCfg = config.filter.gearRules?.chanceBasesHighlight;
    if (chanceCfg !== undefined) {
      if (chanceCfg.enabled) {
        const minChanceDiv =
          typeof chanceCfg.minUniqueDivine === 'number' && Number.isFinite(chanceCfg.minUniqueDivine) && chanceCfg.minUniqueDivine > 0
            ? chanceCfg.minUniqueDivine
            : 0;
        const chanceDefaultTier: TierConfig = {
          id: 'A',
          label: 'Chance Bases (Red)',
          unit: 'exalted',
          minValue: 0,
          action: 'Show',
          fontSize: 42,
          textColor: [255, 255, 255, 255],
          borderColor: [255, 55, 55, 255],
          backgroundColor: [185, 20, 20, 252],
          playEffect: 'Red',
          minimapIcon: { size: 0, color: 'Red', shape: 'Star' },
          alertSound: { id: 1, volume: 280 }
        };
        const chanceStyle = chanceCfg.customStyle
          ? applyCustomStyle(chanceDefaultTier, chanceCfg.customStyle, 'Show')
          : chanceDefaultTier;
        const chanceSet = new Set<string>();
        for (const belt of chanceList) {
          const clean = belt.trim();
          if (clean) chanceSet.add(clean);
        }
        for (const grp of uniqueGroups) {
          if (grp.forceHide || /(Relic|Tablet)$/i.test(grp.baseType)) continue;
          if (!grp.hasChanceable) continue;
          if (minChanceDiv === 0 || grp.maxDivineValue >= minChanceDiv) {
            chanceSet.add(grp.baseType);
          }
        }
        let targetChanceBases = Array.from(chanceSet);
        if (chanceCfg.onlySelectedBases) {
          const selLower = new Set(selectedNormalBases.map((b) => b.toLowerCase()));
          targetChanceBases = targetChanceBases.filter((b) => selLower.has(b.toLowerCase()));
        }
        if (targetChanceBases.length > 0) {
          const divTag = minChanceDiv > 0 ? `>= ${minChanceDiv} Div` : 'All Chanceable';
          const selTag = chanceCfg.onlySelectedBases ? 'Selected' : 'All';
          for (const chunk of chunkArray(targetChanceBases, MAX_BASETYPES_PER_BLOCK)) {
            tierListBaseBlocks.push(
              renderBlock(
                'Show',
                ['Rarity == Normal', `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
                chanceStyle,
                `Items Tab: Chance Bases [${selTag}, ${divTag}]`
              )
            );
          }
        }
      }
    } else if (!onlySelectedGearTiers && chanceFavStyle && chanceList.length > 0) {
      const styled = applyCustomStyle(fallbackTier, chanceFavStyle.customStyle, chanceFavStyle.hidden ? 'Hide' : 'Show');
      tierListBaseBlocks.push(
        renderBlock(
          styled.action,
          ['Rarity Normal', `BaseType == ${chanceList.map(escapeQuoted).join(' ')}`],
          styled,
          'Tier List: Chance Bases [Favourite]'
        )
      );
    }

    // Dedicated Crafting Items highlight (color, ilvl, BaseDefencePercentile, Show/Hide, optional Selected-Bases-Only)
    const craftingCfg = config.filter.gearRules?.craftingHighlight;
    if (craftingCfg && craftingCfg.enabled) {
      const craftMinIlvl = Math.max(0, Math.min(86, Math.round(craftingCfg.minItemLevel ?? 81)));
      const craftMinDef = Math.max(0, Math.min(100, Math.round(craftingCfg.minDefencePercentile ?? 90)));
      const craftFallback: TierConfig = {
        id: 'A',
        label: 'Crafting Bases',
        unit: 'exalted',
        minValue: 0,
        action: 'Show',
        fontSize: 41,
        textColor: [230, 255, 220, 255],
        borderColor: [50, 235, 130, 255],
        backgroundColor: [18, 82, 46, 248],
        playEffect: 'Green',
        minimapIcon: { size: 1, color: 'Green', shape: 'Star' },
        alertSound: { id: 2, volume: 240 }
      };
      const craftStyle = craftingCfg.customStyle
        ? applyCustomStyle(craftFallback, craftingCfg.customStyle, 'Show')
        : craftFallback;
      const craftConds = [
        'Rarity <= Rare',
        ...(craftMinDef > 0 ? [`BaseDefencePercentile >= ${craftMinDef}`] : []),
        ...(craftMinIlvl > 0 ? [`ItemLevel >= ${craftMinIlvl}`] : [])
      ];
      const craftTag = `${craftMinDef > 0 ? `Def ${craftMinDef}%+` : 'Any Def'}${craftMinIlvl > 0 ? `, ilvl ${craftMinIlvl}+` : ''}`;
      if (craftingCfg.onlySelectedBases) {
        if (selectedNormalBases.length > 0) {
          for (const chunk of chunkArray(selectedNormalBases, MAX_BASETYPES_PER_BLOCK)) {
            tierListBaseBlocks.push(
              renderBlock(
                'Show',
                [...craftConds, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
                craftStyle,
                `Items Tab: Crafting Bases [Selected, ${craftTag}]`
              )
            );
          }
        }
      } else {
        tierListBaseBlocks.push(
          renderBlock(
            'Show',
            [
              ...craftConds,
              craftMinDef > 0 ? ALL_DEFENCE_CLASSES : ALL_GEAR_AND_JEWELLERY_CLASSES
            ],
            craftStyle,
            `Items Tab: Crafting Bases [All, ${craftTag}]`
          )
        );
      }
    }

    // Normal & Magic highlights from the Items tab (work independently of selectedNormalBases unless onlySelectedBases is ON)
    const normalCfg = config.filter.gearRules?.normalBaseHighlight;
    const normalOnlySelected = normalCfg?.onlySelectedBases ?? true;
    const normalEnabled = normalCfg ? normalCfg.enabled !== false : selectedNormalBases.length > 0;
    const normalMinIlvl = Math.max(0, Math.min(86, Math.round(normalCfg?.minItemLevel ?? 0)));
    const normalBaseFallback: TierConfig = {
      id: 'A',
      label: 'Selected Normal Bases',
      unit: 'exalted',
      minValue: 0,
      action: 'Show',
      fontSize: 38,
      textColor: [242, 244, 248, 255],
      borderColor: [255, 215, 75, 255],
      backgroundColor: [30, 36, 48, 242],
      playEffect: 'White Temp',
      minimapIcon: { size: 1, color: 'White', shape: 'Square' },
      alertSound: { id: 2, volume: 220 }
    };
    const normalStyle = normalCfg?.customStyle
      ? applyCustomStyle(normalBaseFallback, normalCfg.customStyle, 'Show')
      : normalBaseFallback;

    if (normalEnabled) {
      const conds = [
        'Rarity == Normal',
        ...(normalMinIlvl > 0 ? [`ItemLevel >= ${normalMinIlvl}`] : [])
      ];
      if (normalOnlySelected) {
        if (selectedNormalBases.length > 0) {
          for (const chunk of chunkArray(selectedNormalBases, MAX_BASETYPES_PER_BLOCK)) {
            const quoted = chunk.map(escapeQuoted).join(' ');
            tierListBaseBlocks.push(
              renderBlock(
                'Show',
                [...conds, `BaseType == ${quoted}`],
                normalStyle,
                `Items Tab: Selected Normal Base${normalMinIlvl > 0 ? ` [ilvl ${normalMinIlvl}+]` : ''}`
              )
            );
          }
        }
      } else {
        tierListBaseBlocks.push(
          renderBlock(
            'Show',
            [...conds, ALL_GEAR_AND_JEWELLERY_CLASSES],
            normalStyle,
            `Items Tab: All Normal Bases${normalMinIlvl > 0 ? ` [ilvl ${normalMinIlvl}+]` : ''}`
          )
        );
      }
    }

    const magicCfg = config.filter.gearRules?.magicBaseHighlight;
    const magicOnlySelected = magicCfg?.onlySelectedBases ?? true;
    const magicEnabled = Boolean(magicCfg?.enabled);
    if (magicEnabled) {
      const magicMinIlvl = Math.max(0, Math.min(86, Math.round(magicCfg?.minItemLevel ?? 0)));
      const magicBaseFallback: TierConfig = {
        id: 'A',
        label: 'Selected Magic Bases',
        unit: 'exalted',
        minValue: 0,
        action: 'Show',
        fontSize: 38,
        textColor: [136, 170, 255, 255],
        borderColor: [90, 170, 255, 255],
        backgroundColor: [16, 30, 68, 242],
        playEffect: 'Blue Temp',
        minimapIcon: { size: 1, color: 'Blue', shape: 'Diamond' },
        alertSound: { id: 2, volume: 220 }
      };
      const magicStyle = magicCfg?.customStyle
        ? applyCustomStyle(magicBaseFallback, magicCfg.customStyle, 'Show')
        : magicBaseFallback;
      const conds = [
        'Rarity == Magic',
        ...(magicMinIlvl > 0 ? [`ItemLevel >= ${magicMinIlvl}`] : [])
      ];
      if (magicOnlySelected) {
        if (selectedNormalBases.length > 0) {
          for (const chunk of chunkArray(selectedNormalBases, MAX_BASETYPES_PER_BLOCK)) {
            const quoted = chunk.map(escapeQuoted).join(' ');
            tierListBaseBlocks.push(
              renderBlock(
                'Show',
                [...conds, `BaseType == ${quoted}`],
                magicStyle,
                `Items Tab: Selected Magic Base${magicMinIlvl > 0 ? ` [ilvl ${magicMinIlvl}+]` : ''}`
              )
            );
          }
        }
      } else {
        tierListBaseBlocks.push(
          renderBlock(
            'Show',
            [...conds, ALL_GEAR_AND_JEWELLERY_CLASSES],
            magicStyle,
            `Items Tab: All Magic Bases${magicMinIlvl > 0 ? ` [ilvl ${magicMinIlvl}+]` : ''}`
          )
        );
      }
    }

    // Dedicated Exceptional items highlight (3+ sockets, 2+ sockets on single-slot gear, >20% quality)
    const exceptionalCfg = config.filter.gearRules?.exceptionalHighlight;
    if (exceptionalCfg && exceptionalCfg.enabled) {
      const excMinIlvl = Math.max(0, Math.min(86, Math.round(exceptionalCfg.minItemLevel ?? 0)));
      const excMinQual = Math.max(0, Math.min(30, Math.round(exceptionalCfg.minQuality ?? 21)));
      const excFallback: TierConfig = {
        id: 'S',
        label: 'Exceptional Items (Purple)',
        unit: 'exalted',
        minValue: 0,
        action: 'Show',
        fontSize: 43,
        textColor: [255, 255, 255, 255],
        borderColor: [192, 132, 252, 255],
        backgroundColor: [88, 28, 135, 252],
        playEffect: 'Purple',
        minimapIcon: { size: 0, color: 'Purple', shape: 'Star' },
        alertSound: { id: 6, volume: 280 }
      };
      const excStyle = exceptionalCfg.customStyle
        ? applyCustomStyle(excFallback, exceptionalCfg.customStyle, 'Show')
        : excFallback;
      const ilvlCond = excMinIlvl > 0 ? [`ItemLevel >= ${excMinIlvl}`] : [];
      const excTag = `${excMinIlvl > 0 ? `ilvl ${excMinIlvl}+` : 'Any ilvl'}`;
      if (exceptionalCfg.onlySelectedBases) {
        if (selectedNormalBases.length > 0) {
          for (const chunk of chunkArray(selectedNormalBases, MAX_BASETYPES_PER_BLOCK)) {
            const baseCond = `BaseType == ${chunk.map(escapeQuoted).join(' ')}`;
            tierListBaseBlocks.push(
              renderBlock(
                'Show',
                ['Rarity <= Rare', 'Sockets >= 3', ...ilvlCond, baseCond],
                excStyle,
                `Items Tab: Exceptional 3-Socket [Selected, ${excTag}]`
              )
            );
            tierListBaseBlocks.push(
              renderBlock(
                'Show',
                ['Rarity <= Rare', 'Sockets >= 2', ...ilvlCond, SINGLE_SOCKET_GEAR_CLASSES, baseCond],
                excStyle,
                `Items Tab: Exceptional 2-Socket [Selected, ${excTag}]`
              )
            );
            if (excMinQual > 0) {
              tierListBaseBlocks.push(
                renderBlock(
                  'Show',
                  ['Rarity <= Rare', `Quality >= ${excMinQual}`, ...ilvlCond, baseCond],
                  excStyle,
                  `Items Tab: Exceptional ${excMinQual}%+ Quality [Selected, ${excTag}]`
                )
              );
            }
          }
        }
      } else {
        tierListBaseBlocks.push(
          renderBlock(
            'Show',
            ['Rarity <= Rare', 'Sockets >= 3', ...ilvlCond, ALL_GEAR_AND_JEWELLERY_CLASSES],
            excStyle,
            `Items Tab: Exceptional 3-Socket [All, ${excTag}]`
          )
        );
        tierListBaseBlocks.push(
          renderBlock(
            'Show',
            ['Rarity <= Rare', 'Sockets >= 2', ...ilvlCond, SINGLE_SOCKET_GEAR_CLASSES],
            excStyle,
            `Items Tab: Exceptional 2-Socket [All, ${excTag}]`
          )
        );
        if (excMinQual > 0) {
          tierListBaseBlocks.push(
            renderBlock(
              'Show',
              ['Rarity <= Rare', `Quality >= ${excMinQual}`, ...ilvlCond, ALL_GEAR_AND_JEWELLERY_CLASSES],
              excStyle,
              `Items Tab: Exceptional ${excMinQual}%+ Quality [All, ${excTag}]`
            )
          );
        }
      }
    }

    // Apply Items tab S / A socket & quality rules only when NOT in strict selected-tier-only mode
    // and when user has NOT explicitly configured gearRules.exceptionalHighlight.
    if (!onlySelectedGearTiers && exceptionalCfg === undefined) {
      if (tlStyles.items?.S) {
        const styled = applyCustomStyle(tierMap.get('S') ?? fallbackTier, tlStyles.items.S.customStyle, tlStyles.items.S.hidden ? 'Hide' : 'Show');
        tierListBaseBlocks.push(
          renderBlock(
            styled.action,
            ['Rarity <= Rare', 'Sockets >= 3'],
            styled,
            'Tier List: Items [S-Tier Exceptional 3+ Sockets]'
          )
        );
        tierListBaseBlocks.push(
          renderBlock(
            styled.action,
            ['Rarity <= Rare', 'Quality >= 20'],
            styled,
            'Tier List: Items [S-Tier Exceptional 20%+ Quality]'
          )
        );
      }
      if (tlStyles.items?.A) {
        const styled = applyCustomStyle(tierMap.get('A') ?? fallbackTier, tlStyles.items.A.customStyle, tlStyles.items.A.hidden ? 'Hide' : 'Show');
        tierListBaseBlocks.push(
          renderBlock(
            styled.action,
            ['Rarity <= Rare', 'Sockets >= 2'],
            styled,
            'Tier List: Items [A-Tier 2+ Sockets]'
          )
        );
        tierListBaseBlocks.push(
          renderBlock(
            styled.action,
            ['Rarity <= Rare', 'Quality >= 15'],
            styled,
            'Tier List: Items [A-Tier 15%+ Quality]'
          )
        );
      }
    }

    // Emit UnidentifiedItemTier rules (T5 -> T4 -> T3 -> T2) BEFORE Gear Bases & Jewellery Bases
    // so e.g. a Tier 2 Utility Belt gets muted T2 styling instead of glowing like Tier 5!
    const effectiveBasesForTiers = resolveEffectiveBaseLists(config.filter.baseLists);
    const customGearTiers = [...(config.filter.gearTiers ?? [])].sort(
      (a, b) => b.minUnidentifiedTier - a.minUnidentifiedTier
    );
    if (customGearTiers.length > 0) {
      for (const gt of customGearTiers) {
        const gtIlvl = Math.max(1, Math.min(86, Math.round(gt.minItemLevel || 1)));
        const rareTierStyle: TierConfig = {
          id: gt.action === 'Hide' ? 'HIDE' : 'B',
          label: gt.label,
          unit: 'exalted',
          minValue: 0,
          action: gt.action,
          fontSize: gt.fontSize,
          textColor: gt.textColor,
          borderColor: gt.borderColor,
          backgroundColor: gt.backgroundColor,
          playEffect: gt.playEffect || undefined,
          minimapIcon: gt.minimapIcon ?? undefined,
          alertSound: gt.alertSound ?? undefined
        };
        const magicTierStyle: TierConfig = {
          ...rareTierStyle,
          textColor: [136, 170, 255, 255]
        };
        const rareConds = [
          'Rarity == Rare',
          `UnidentifiedItemTier >= ${gt.minUnidentifiedTier}`,
          `ItemLevel >= ${gtIlvl}`
        ];
        const magicConds = [
          'Rarity == Magic',
          `UnidentifiedItemTier >= ${gt.minUnidentifiedTier}`,
          `ItemLevel >= ${gtIlvl}`
        ];
        if (gt.onlySelectedBases) {
          if (selectedNormalBases.length > 0) {
            for (const chunk of chunkArray(selectedNormalBases, MAX_BASETYPES_PER_BLOCK)) {
              const quoted = chunk.map(escapeQuoted).join(' ');
              tierListBaseBlocks.push(
                renderBlock(
                  gt.action,
                  [...rareConds, `BaseType == ${quoted}`],
                  rareTierStyle,
                  `Gear Tier ${gt.id} (Rare): ${gt.label} (Selected bases, ilvl ${gtIlvl}+)`
                )
              );
              tierListBaseBlocks.push(
                renderBlock(
                  gt.action,
                  [...magicConds, `BaseType == ${quoted}`],
                  magicTierStyle,
                  `Gear Tier ${gt.id} (Magic): ${gt.label} (Selected bases, ilvl ${gtIlvl}+)`
                )
              );
            }
          }
        } else if (gt.onlyGoodBases && effectiveBasesForTiers.allEndgameGear.length > 0) {
          for (const chunk of chunkArray(effectiveBasesForTiers.allEndgameGear, MAX_BASETYPES_PER_BLOCK)) {
            const quoted = chunk.map(escapeQuoted).join(' ');
            tierListBaseBlocks.push(
              renderBlock(
                gt.action,
                [...rareConds, `BaseType == ${quoted}`],
                rareTierStyle,
                `Gear Tier ${gt.id} (Rare): ${gt.label} (Good bases, ilvl ${gtIlvl}+)`
              )
            );
            tierListBaseBlocks.push(
              renderBlock(
                gt.action,
                [...magicConds, `BaseType == ${quoted}`],
                magicTierStyle,
                `Gear Tier ${gt.id} (Magic): ${gt.label} (Good bases, ilvl ${gtIlvl}+)`
              )
            );
          }
        } else {
          tierListBaseBlocks.push(
            renderBlock(
              gt.action,
              rareConds,
              rareTierStyle,
              `Gear Tier ${gt.id} (Rare): ${gt.label} (ilvl ${gtIlvl}+)`
            )
          );
          tierListBaseBlocks.push(
            renderBlock(
              gt.action,
              magicConds,
              magicTierStyle,
              `Gear Tier ${gt.id} (Magic): ${gt.label} (ilvl ${gtIlvl}+)`
            )
          );
        }
      }
      // Catch low/unqualified Tier 1-2 unidentified Rares/Magic on good bases:
      // Hide when onlySelectedGearTiers is ON or T2 is hidden; otherwise show quietly without loud beams.
      const t2Config = customGearTiers.find((g) => g.id === 'T2' || g.minUnidentifiedTier === 2);
      const hideLowTiers = onlySelectedGearTiers || t2Config?.action === 'Hide';
      if (effectiveBasesForTiers.allEndgameGear.length > 0) {
        const quietLowTierRare: TierConfig = {
          id: 'D',
          label: 'Low Unidentified Tier (<= 2)',
          unit: 'exalted',
          minValue: 0,
          action: hideLowTiers ? 'Hide' : 'Show',
          fontSize: 32,
          textColor: [215, 200, 120, 255],
          borderColor: [110, 98, 45, 175],
          backgroundColor: [24, 22, 10, 220],
          playEffect: undefined,
          minimapIcon: undefined,
          alertSound: undefined,
          disableDropSound: true
        };
        for (const chunk of chunkArray(effectiveBasesForTiers.allEndgameGear, MAX_BASETYPES_PER_BLOCK)) {
          const quoted = chunk.map(escapeQuoted).join(' ');
          tierListBaseBlocks.push(
            renderBlock(
              hideLowTiers ? 'Hide' : 'Show',
              ['Rarity == Rare', 'UnidentifiedItemTier <= 2', `BaseType == ${quoted}`],
              quietLowTierRare,
              hideLowTiers
                ? 'Low Tier Unidentified Rare (Hidden by tier selection)'
                : 'Low Tier Unidentified Rare (Tier <= 2, no loud beam)'
            )
          );
          tierListBaseBlocks.push(
            renderBlock(
              hideLowTiers ? 'Hide' : 'Show',
              ['Rarity == Magic', 'UnidentifiedItemTier <= 2', `BaseType == ${quoted}`],
              { ...quietLowTierRare, textColor: [136, 170, 255, 255], borderColor: [75, 105, 170, 175] },
              hideLowTiers
                ? 'Low Tier Unidentified Magic (Hidden by tier selection)'
                : 'Low Tier Unidentified Magic (Tier <= 2, no loud beam)'
            )
          );
        }
      }
    }

    const RARITY_COLORS: Record<'Normal' | 'Magic' | 'Rare', [number, number, number, number]> = {
      Normal: [242, 244, 248, 255],
      Magic: [136, 170, 255, 255],
      Rare: [255, 245, 110, 255]
    };

    const emitRarityAndIlvlBaseBlocks = (
      bases: string[],
      styled: TierConfig,
      levelConds: string[],
      labelPrefix: string
    ) => {
      if (bases.length === 0) return;
      if (styled.action === 'Hide') {
        for (const chunk of chunkArray(bases, MAX_BASETYPES_PER_BLOCK)) {
          tierListBaseBlocks.push(
            renderBlock(
              'Hide',
              ['Rarity Normal Magic Rare', ...levelConds, `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
              styled,
              labelPrefix
            )
          );
        }
        return;
      }

      const maxIlvlCond = levelConds.find((c) => c.startsWith('ItemLevel <='));
      const maxIlvl = maxIlvlCond ? Number(maxIlvlCond.split('<=')[1].trim()) : Infinity;
      const minIlvlCond = levelConds.find((c) => c.startsWith('ItemLevel >='));
      const minIlvl = minIlvlCond ? Number(minIlvlCond.split('>=')[1].trim()) : 0;
      const nonIlvlConds = levelConds.filter((c) => !c.startsWith('ItemLevel >='));
      const allowIlvl80Split = maxIlvl >= 80;

      for (const rarity of ['Normal', 'Magic', 'Rare'] as const) {
        const rarityText = RARITY_COLORS[rarity];
        const rarityBorder: [number, number, number, number] =
          rarity === 'Magic'
            ? [90, 130, 235, 225]
            : rarity === 'Rare'
              ? [225, 200, 75, 225]
              : [195, 200, 210, 220];

        for (const chunk of chunkArray(bases, MAX_BASETYPES_PER_BLOCK)) {
          const quoted = chunk.map(escapeQuoted).join(' ');
          if (allowIlvl80Split) {
            const ilvl80Style: TierConfig = {
              ...styled,
              fontSize: Math.min(45, Math.max(38, styled.fontSize + 2)),
              textColor: rarityText,
              borderColor: [255, 215, 75, 255],
              minimapIcon:
                styled.minimapIcon ?? {
                  size: 1,
                  color: rarity === 'Magic' ? 'Blue' : rarity === 'Rare' ? 'Yellow' : 'White',
                  shape: 'Square'
                }
            };
            tierListBaseBlocks.push(
              renderBlock(
                'Show',
                [`Rarity == ${rarity}`, `ItemLevel >= ${Math.max(80, minIlvl)}`, ...nonIlvlConds, `BaseType == ${quoted}`],
                ilvl80Style,
                `${labelPrefix} [${rarity}, ilvl ${Math.max(80, minIlvl)}+]`
              )
            );
          }

          if (minIlvl < 80) {
            const normalIlvlStyle: TierConfig = {
              ...styled,
              fontSize: Math.min(42, styled.fontSize),
              textColor: rarityText,
              borderColor: rarityBorder,
              playEffect: undefined,
              minimapIcon: undefined
            };
            tierListBaseBlocks.push(
              renderBlock(
                'Show',
                [`Rarity == ${rarity}`, ...levelConds, `BaseType == ${quoted}`],
                normalIlvlStyle,
                `${labelPrefix} [${rarity}]`
              )
            );
          }
        }
      }
    };

    // Emit all 5 Gear Bases tiers with Rarity colors (Normal/Magic/Rare) & ilvl 80+ highlight
    const gearTierOrder: Array<{
      key: 'master' | 'elite' | 'expert' | 'advanced' | 'basic';
      fallbackTier: TierId;
      label: string;
    }> = [
      { key: 'master', fallbackTier: 'A', label: 'Master' },
      { key: 'elite', fallbackTier: 'B', label: 'Elite' },
      { key: 'expert', fallbackTier: 'C', label: 'Expert' },
      { key: 'advanced', fallbackTier: 'D', label: 'Advanced' },
      { key: 'basic', fallbackTier: 'HIDE', label: 'Basic' }
    ];

    for (const gt of gearTierOrder) {
      if (onlySelectedGearTiers) continue;
      const entry = tlStyles.gearBases?.[gt.key];
      if (!entry) continue;
      const bases = ALL_GEAR_BASES_BY_TIER[gt.key] ?? [];
      if (bases.length === 0) continue;

      const styled = applyCustomStyle(
        tierMap.get(gt.fallbackTier) ?? fallbackTier,
        entry.customStyle,
        entry.hidden ? 'Hide' : 'Show'
      );

      const levelConds: string[] = [];
      if (typeof entry.minItemLevel === 'number' && entry.minItemLevel > 0) {
        levelConds.push(`ItemLevel >= ${Math.max(1, Math.min(86, Math.round(entry.minItemLevel)))}`);
      }
      if (typeof entry.maxItemLevel === 'number' && entry.maxItemLevel > 0) {
        levelConds.push(`ItemLevel <= ${Math.max(1, Math.min(86, Math.round(entry.maxItemLevel)))}`);
      }
      if (typeof entry.minAreaLevel === 'number' && entry.minAreaLevel > 0) {
        levelConds.push(`AreaLevel >= ${Math.max(1, Math.min(100, Math.round(entry.minAreaLevel)))}`);
      }
      if (typeof entry.maxAreaLevel === 'number' && entry.maxAreaLevel > 0) {
        levelConds.push(`AreaLevel <= ${Math.max(1, Math.min(100, Math.round(entry.maxAreaLevel)))}`);
      }

      const levelNote = levelConds.length > 0 ? ` (${levelConds.join(', ')})` : '';
      emitRarityAndIlvlBaseBlocks(bases, styled, levelConds, `Tier List: Gear Bases [${gt.label}]${levelNote}`);

      if (levelConds.length > 0) {
        const belowMode = entry.belowLevelMode ?? 'small_gray';
        if (belowMode === 'hide') {
          const hideBelow: TierConfig = {
            ...(tierMap.get('HIDE') ?? fallbackTier),
            action: 'Hide'
          };
          for (const chunk of chunkArray(bases, MAX_BASETYPES_PER_BLOCK)) {
            tierListBaseBlocks.push(
              renderBlock(
                'Hide',
                ['Rarity Normal Magic Rare', `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
                hideBelow,
                `Tier List: Gear Bases [${gt.label}] (Below Level — Hide)`
              )
            );
          }
        } else if (belowMode === 'small_gray' || belowMode === 'custom') {
          const customBelow = belowMode === 'custom' ? entry.belowLevelStyle : undefined;
          const belowTier: TierConfig = {
            id: 'D',
            label: `${gt.label} Below Level`,
            unit: 'exalted',
            minValue: 0,
            action: 'Show',
            fontSize: customBelow?.fontSize ?? 28,
            textColor: customBelow?.textColor ?? [175, 175, 175, 255],
            borderColor: customBelow?.borderColor ?? [110, 110, 110, 200],
            backgroundColor: customBelow?.backgroundColor ?? [20, 20, 20, 210],
            playEffect: customBelow?.playEffect ? customBelow.playEffect : undefined,
            minimapIcon: customBelow?.minimapIcon ?? undefined,
            alertSound: customBelow?.alertSound ?? undefined,
            disableDropSound: customBelow?.disableDropSound ?? true
          };
          const belowLabel = belowMode === 'custom' ? 'Below Level — Custom' : 'Below Level — Small Gray';
          for (const chunk of chunkArray(bases, MAX_BASETYPES_PER_BLOCK)) {
            tierListBaseBlocks.push(
              renderBlock(
                'Show',
                ['Rarity Normal Magic Rare', `BaseType == ${chunk.map(escapeQuoted).join(' ')}`],
                belowTier,
                `Tier List: Gear Bases [${gt.label}] (${belowLabel})`
              )
            );
          }
        }
      }
    }

    // Emit ALL 4 Jewellery Bases tiers with default ItemLevel thresholds (80 / 75 / 65)
    const jewGroups: Array<{
      key: 'excellent' | 'good' | 'special' | 'other';
      label: string;
      fallbackTier: TierId;
      defaultMinIlvl: number;
      defaultHidden: boolean;
      bases: string[];
    }> = [
      {
        key: 'excellent',
        label: 'Excellent',
        fallbackTier: 'A',
        defaultMinIlvl: 80,
        defaultHidden: false,
        bases: [
          'Gold Amulet', 'Absent Amulet', 'Dusk Amulet', 'Gloam Amulet', 'Penumbra Amulet', 'Tenebrous Amulet',
          'Enriched Bloodstone Amulet', 'Gold Ring', 'Dusk Ring', 'Gloam Ring', 'Penumbra Ring', 'Tenebrous Ring',
          'Breach Ring', 'Refined Breach Ring'
        ]
      },
      {
        key: 'good',
        label: 'Good',
        fallbackTier: 'B',
        defaultMinIlvl: 75,
        defaultHidden: false,
        bases: [
          'Solar Amulet', 'Corona Amulet', 'Enriched Crimson Amulet', 'Prismatic Ring', 'Biostatic Ring',
          'Vitalic Ring', 'Mnemonic Ring', 'Kinetic Ring', 'Oneiric Ring', 'Grasping Ring', 'Utility Belt'
        ]
      },
      {
        key: 'special',
        label: 'Special',
        fallbackTier: 'C',
        defaultMinIlvl: 65,
        defaultHidden: false,
        bases: [
          'Pearlescent Amulet', 'Lament Amulet', 'Portent Amulet', 'Twisted Amulet', 'Distorted Amulet',
          'Stalking Belt', 'Invoking Belt', 'Sinew Belt', 'Forking Belt'
        ]
      },
      {
        key: 'other',
        label: 'Other',
        fallbackTier: 'HIDE',
        defaultMinIlvl: 80,
        defaultHidden: true,
        bases: []
      }
    ];

    for (const jg of jewGroups) {
      if (onlySelectedGearTiers) continue;
      const entry = tlStyles.jewelleryBases?.[jg.key];
      const isHidden = entry ? entry.hidden : jg.defaultHidden;
      const minIlvl = entry?.minItemLevel ?? jg.defaultMinIlvl;
      const styled = applyCustomStyle(
        tierMap.get(jg.fallbackTier) ?? fallbackTier,
        entry?.customStyle,
        isHidden ? 'Hide' : 'Show'
      );

      if (jg.key === 'other') {
        if (isHidden) {
          tierListBaseBlocks.push(
            renderBlock(
              'Hide',
              ['Rarity Normal Magic Rare', 'Class == "Amulets" "Rings" "Belts"'],
              styled,
              'Tier List: Jewellery Bases [Other — Hidden]'
            )
          );
        }
        continue;
      }

      const conds = minIlvl > 0 ? [`ItemLevel >= ${Math.max(1, Math.min(86, Math.round(minIlvl)))}`] : [];
      emitRarityAndIlvlBaseBlocks(
        jg.bases,
        styled,
        conds,
        `Tier List: Jewellery Bases [${jg.label}${minIlvl > 0 ? `, ilvl ${minIlvl}+` : ''}]`
      );

      if (minIlvl > 0 && !isHidden) {
        const belowMode = entry?.belowLevelMode ?? (onlySelectedGearTiers ? 'hide' : 'small_gray');
        if (belowMode === 'hide') {
          tierListBaseBlocks.push(
            renderBlock(
              'Hide',
              ['Rarity Normal Magic Rare', `BaseType == ${jg.bases.map(escapeQuoted).join(' ')}`],
              { ...(tierMap.get('HIDE') ?? fallbackTier), action: 'Hide' },
              `Tier List: Jewellery Bases [${jg.label}] (Below ilvl ${minIlvl} — Hide)`
            )
          );
        }
      }
    }

    // Apply Items tab B / C / D / E rules
    if (tlStyles.items?.B) {
      const styled = applyCustomStyle(tierMap.get('B') ?? fallbackTier, tlStyles.items.B.customStyle, tlStyles.items.B.hidden ? 'Hide' : 'Show');
      tierListBaseBlocks.push(
        renderBlock(styled.action, ['Class == "Waystones"', 'Rarity Rare'], styled, 'Tier List: Items [B-Tier Rare Waystones]')
      );
    }
    if (tlStyles.items?.C) {
      const styled = applyCustomStyle(tierMap.get('C') ?? fallbackTier, tlStyles.items.C.customStyle, tlStyles.items.C.hidden ? 'Hide' : 'Show');
      tierListBaseBlocks.push(
        renderBlock(styled.action, ['Class == "Waystones"', 'Rarity Normal Magic'], styled, 'Tier List: Items [C-Tier Other Waystones]')
      );
      tierListBaseBlocks.push(
        renderBlock(styled.action, ['Class == "Jewels"', 'Rarity Rare'], styled, 'Tier List: Items [C-Tier Rare Jewels]')
      );
    }
    if (tlStyles.items?.D) {
      const styled = applyCustomStyle(tierMap.get('D') ?? fallbackTier, tlStyles.items.D.customStyle, tlStyles.items.D.hidden ? 'Hide' : 'Show');
      tierListBaseBlocks.push(
        renderBlock(styled.action, ['BaseType == "Inscribed Ultimatum" "Djinn Barya"'], styled, 'Tier List: Items [D-Tier Trial Items]')
      );
    }
    if (tlStyles.items?.E) {
      const styled = applyCustomStyle(tierMap.get('D') ?? fallbackTier, tlStyles.items.E.customStyle, tlStyles.items.E.hidden ? 'Hide' : 'Show');
      tierListBaseBlocks.push(
        renderBlock(styled.action, ['Class == "Jewels"', 'Rarity Magic'], styled, 'Tier List: Items [E-Tier Magic Jewels]')
      );
      const showLifeInTl = config.filter.gearRules?.showLifeFlasks ?? Boolean(config.filter.gearRules?.showFlasks ?? true);
      const showManaInTl = config.filter.gearRules?.showManaFlasks ?? Boolean(config.filter.gearRules?.showFlasks ?? true);
      const flaskClassesInTl = [
        ...(showLifeInTl ? ['"Life Flasks"'] : []),
        ...(showManaInTl ? ['"Mana Flasks"'] : [])
      ];
      if (flaskClassesInTl.length > 0) {
        tierListBaseBlocks.push(
          renderBlock(
            styled.action,
            [`Class == ${flaskClassesInTl.join(' ')}`, 'Quality >= 1'],
            styled,
            'Tier List: Items [E-Tier Quality Flasks]'
          )
        );
      }
    }

    // Strict mode: hide ALL remaining weapons/armour/offhands/jewellery that did not match selected tiers or chosen normal/magic bases
    if (onlySelectedGearTiers) {
      tierListBaseBlocks.push(
        renderBlock(
          'Hide',
          ['Rarity <= Rare', ALL_GEAR_AND_JEWELLERY_CLASSES],
          { ...(tierMap.get('HIDE') ?? fallbackTier), action: 'Hide' },
          'Only Selected Gear Tiers: Hide All Unselected Gear & Jewellery'
        )
      );
    }
  }

  // Safety Fallback for items not in any list (e.g. newly added PoE 2 patch items)
  const unknownFallbackCfg = tlStyles.unknownFallback;
  const enableUnknownFallback =
    unknownFallbackCfg?.enabled === true ||
    (useTierListMode && unknownFallbackCfg?.enabled !== false);
  const unknownFallbackFinalBlocks: string[] = [];

  if (enableUnknownFallback) {
    const cs = unknownFallbackCfg?.customStyle;
    const unknownTier: TierConfig = {
      id: 'C',
      label: 'Unknown / New Items Fallback',
      unit: 'exalted',
      minValue: 0,
      action: 'Show',
      fontSize: cs?.fontSize ?? 33,
      textColor: cs?.textColor ?? [255, 220, 130, 255],
      borderColor: cs?.borderColor ?? [245, 175, 55, 255],
      backgroundColor: cs?.backgroundColor ?? [40, 28, 10, 235],
      playEffect: cs?.playEffect !== undefined ? cs.playEffect || undefined : 'Yellow Temp',
      minimapIcon: cs?.minimapIcon === null ? undefined : (cs?.minimapIcon ?? { size: 2, color: 'Yellow', shape: 'Circle' }),
      alertSound: cs?.alertSound === null ? undefined : (cs?.alertSound ?? { id: 2, volume: 180 }),
      disableDropSound: cs?.disableDropSound
    };

    const preHideFallbackBlocks: string[] = [];

    // 1) New / unlisted currency, augments, omens, fragments, incubators, coins, fishing rods.
    //    Placed AFTER Gold / Scroll of Wisdom / market currency so zero false positives on known junk.
    preHideFallbackBlocks.push(
      renderBlock(
        'Show',
        ['Class == "Stackable Currency" "Augment" "Omen" "Map Fragments" "Incubators" "Coin" "Fishing Rods"'],
        unknownTier,
        'Safety Fallback: New / Unlisted Currency, Augments, Omens & Fragments'
      )
    );

    // 2) New / unlisted weapon & armour bases (safe when all 5 Gear Base tiers are configured,
    //    or explicitly enabled via unknownFallback.includeUnlistedGear).
    const allFiveGearConfigured = (['master', 'elite', 'expert', 'advanced', 'basic'] as const).every((k) =>
      Boolean(tlStyles.gearBases?.[k])
    );
    const includeUnlistedGear =
      !config.filter.gearRules?.onlySelectedGearTiers &&
      (unknownFallbackCfg?.includeUnlistedGear === true ||
        (useTierListMode && unknownFallbackCfg?.includeUnlistedGear !== false && allFiveGearConfigured));
    if (includeUnlistedGear) {
      const gearFallbackTier: TierConfig = {
        ...unknownTier,
        fontSize: cs?.fontSize ?? 30,
        playEffect: cs?.playEffect !== undefined ? cs.playEffect || undefined : undefined,
        minimapIcon: cs?.minimapIcon === null ? undefined : cs?.minimapIcon,
        alertSound: cs?.alertSound === null ? undefined : cs?.alertSound,
        disableDropSound: cs?.disableDropSound ?? true
      };
      preHideFallbackBlocks.push(
        renderBlock(
          'Show',
          [
            'Rarity Normal Magic Rare',
            'Class == "Wands" "Sceptres" "Bows" "Crossbows" "Quarterstaves" "Staves" "Daggers" "One Hand Maces" "One Hand Swords" "Two Hand Maces" "Two Hand Swords" "Spears" "Talismans" "Traps" "Body Armours" "Boots" "Gloves" "Helmets" "Foci" "Quivers" "Tower Shields" "Crest Shields" "Targes" "Bucklers"'
          ],
          gearFallbackTier,
          'Safety Fallback: New / Unlisted Gear Bases (not in Gear Bases tier list)'
        )
      );
    }

    // Splice right before Section 4's trailing gear catch-all / hide-below-ilvl blocks
    // so new currency / augment / omen items (Rarity Normal, ItemLevel 0) are never eaten by Hide Rarity <= Rare.
    const hideCatchAllIdx = mappingBlocks.findIndex(
      (b) =>
        b.startsWith('# Hide all gear below ItemLevel ') ||
        b.startsWith('# Hide low-value / bad-base Normal / Magic / Rare clutter') ||
        b.startsWith('# Strict Selected Mode: Hide all remaining') ||
        b.startsWith('# Fallback Show (Soft strictness')
    );
    if (hideCatchAllIdx >= 0) {
      mappingBlocks.splice(hideCatchAllIdx, 0, ...preHideFallbackBlocks);
    } else {
      mappingBlocks.push(...preHideFallbackBlocks);
    }

    // 3) Final catch-all at the very end for completely unknown new Item Classes added in a patch
    unknownFallbackFinalBlocks.push(
      renderBlock(
        'Show',
        [],
        unknownTier,
        'Safety Fallback: Completely Unknown / Newly Added Item Classes'
      )
    );
  }

  const overrideOnlyText = [
    ...manualExtraBlocks,
    '',
    ...currencyBlocks,
    '',
    ...uncutGemBlocks,
    '',
    ...uniqueBlocks
  ]
    .filter(Boolean)
    .join('\n\n');

  const filterText = [
    header,
    ...(manualExtraBlocks.length > 0
      ? ['# --- SECTION 0: MANUAL CUSTOM ITEM OVERRIDES ---', ...manualExtraBlocks, '']
      : []),
    '# --- SECTION 1: MARKET CURRENCY, RUNES, SOUL CORES, ESSENCES, FRAGMENTS ---',
    ...currencyBlocks,
    '',
    '# --- SECTION 2: UNCUT GEMS (BY GEM LEVEL MARKET VALUE) ---',
    ...uncutGemBlocks,
    '',
    '# --- SECTION 3: UNIQUE ITEMS (PROTECTED BY MAX BASE PRICE) ---',
    ...uniqueBlocks,
    '',
    ...(tierListBaseBlocks.length > 0
      ? ['# --- SECTION 3.5: TIER LIST BASE & JEWELLERY STYLES ---', ...tierListBaseBlocks, '']
      : []),
    '# --- SECTION 4: WAYSTONES, TABLETS, GOLD & GEAR RULES ---',
    ...mappingBlocks,
    '',
    ...(unknownFallbackFinalBlocks.length > 0
      ? ['# --- SECTION 5: UNKNOWN / NEW ITEMS SAFETY FALLBACK ---', ...unknownFallbackFinalBlocks, '']
      : [])
  ].join('\n\n');

  const validation = validateFilterText(filterText);

  return {
    filterText,
    overrideOnlyText,
    ambiguousUniques,
    tierCounts,
    blockCount: validation.blockCount,
    validationErrors: validation.errors
  };
}
