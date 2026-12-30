import type { FilterGroupKey, MarketItemRow } from '../types';

export interface SubCategoryMeta {
  key: string;
  label: string;
  groupKey: FilterGroupKey;
  isCommon: boolean;
  isDroppable: boolean;
  isUnique: boolean;
  isGem: boolean;
}

/**
 * Classifies a market item into the granular poe2filter.com-style subcategory
 * while retaining its underlying backend FilterGroupKey for rule editing.
 */
export function classifySubCategory(item: MarketItemRow): SubCategoryMeta {
  const name = item.name.trim();
  const cat = item.category;
  const raw = (item.rawCategory || '').toLowerCase();

  if (cat === 'uniques') {
    const labelMap: Record<string, string> = {
      accessory: 'Unique Accessories',
      armour: 'Unique Armour',
      flask: 'Unique Flasks',
      jewel: 'Unique Jewels',
      map: 'Unique Maps',
      sanctum: 'Unique Sanctum',
      weapon: 'Unique Weapons'
    };
    return {
      key: `uniques:${raw || 'other'}`,
      label: labelMap[raw] ?? 'Uniques',
      groupKey: 'uniques',
      isCommon: false,
      isDroppable: true,
      isUnique: true,
      isGem: false
    };
  }

  // Abyssal Eyes vs Ancient Bones
  if (cat === 'abyss') {
    if (name.endsWith("'s Gaze")) {
      return { key: 'abyssal_eyes', label: 'Abyssal Eyes', groupKey: 'abyss', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
    }
    return { key: 'ancient_bones', label: 'Ancient Bones', groupKey: 'abyss', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
  }

  // Ancient Augments (split out of idols / soul_cores / runes)
  if (
    name.startsWith('Emergent ') ||
    name.startsWith('Carved ') ||
    name === 'Raven-Touched Shard'
  ) {
    return { key: 'ancient_augments', label: 'Ancient Augments', groupKey: cat as FilterGroupKey, isCommon: true, isDroppable: true, isUnique: false, isGem: false };
  }

  // Vault Keys (Cryptic Key / Reliquary Keys)
  if (name === 'Cryptic Key' || name.includes('Reliquary Key')) {
    return { key: 'vault_keys', label: 'Vault Keys', groupKey: cat as FilterGroupKey, isCommon: true, isDroppable: true, isUnique: false, isGem: false };
  }

  // Simulacrum -> Delirium
  if (name === 'Simulacrum' || name === 'Simulacrum Splinter') {
    return { key: 'delirium', label: 'Delirium', groupKey: 'delirium', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
  }

  if (cat === 'currency') {
    return { key: 'currency', label: 'Currency', groupKey: 'currency', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
  }

  if (cat === 'breach') {
    return { key: 'breach', label: 'Breach', groupKey: 'breach', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
  }

  if (cat === 'delirium') {
    return { key: 'delirium', label: 'Delirium', groupKey: 'delirium', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
  }

  if (cat === 'essences') {
    return { key: 'essences', label: 'Essences', groupKey: 'essences', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
  }

  if (cat === 'expedition') {
    if (name.includes('Flux')) {
      return { key: 'fluxes', label: 'Fluxes', groupKey: 'expedition', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
    }
    return { key: 'expedition', label: 'Expedition', groupKey: 'expedition', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
  }

  if (cat === 'fragments') {
    return { key: 'map_fragments', label: 'Map Fragments', groupKey: 'fragments', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
  }

  if (cat === 'idols') {
    return { key: 'idols', label: 'Idols', groupKey: 'idols', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
  }

  if (cat === 'lineage_gems') {
    return { key: 'lineage_gems', label: 'Lineage Gems', groupKey: 'lineage_gems', isCommon: true, isDroppable: true, isUnique: false, isGem: true };
  }

  if (cat === 'uncut_gems') {
    return { key: 'uncut_gems', label: 'Uncut Gems', groupKey: 'uncut_gems', isCommon: false, isDroppable: true, isUnique: false, isGem: true };
  }

  if (cat === 'ritual') {
    return { key: 'omens', label: 'Omens', groupKey: 'ritual', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
  }

  if (cat === 'soul_cores') {
    if (name.endsWith("'s Thesis") || name.includes(' Thesis')) {
      return { key: 'vaal_theses', label: 'Vaal Theses', groupKey: 'soul_cores', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
    }
    return { key: 'soul_cores', label: 'Soul Cores', groupKey: 'soul_cores', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
  }

  if (cat === 'runes') {
    if (name.startsWith('Ancient Rune of ')) {
      return { key: 'ancient_runes', label: 'Ancient Runes', groupKey: 'runes', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
    }
    if (name.startsWith('Warding Rune of ')) {
      return { key: 'warding_runes', label: 'Warding Runes', groupKey: 'runes', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
    }
    if (/^Perfect .+ Rune$/i.test(name)) {
      return { key: 'perfect_runes', label: 'Perfect Runes', groupKey: 'runes', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
    }
    if (name.startsWith('Greater Rune of ')) {
      return { key: 'megalith_runes', label: 'Megalith Runes', groupKey: 'runes', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
    }
    if (
      /(?:Farrul's|Saqawal's|Craiceann's|Fenumus'|Greatwolf's|Hedgewitch Assandra's|Countess Seske's|Courtesan Mannan's|Lady Hestra's|Thane [A-Za-z]+'s) Rune/i.test(
        name
      )
    ) {
      return { key: 'lineage_runes', label: 'Lineage Runes', groupKey: 'runes', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
    }
    if (
      name.includes('Aldur') ||
      /^(?:Astrid's Creativity|Serle's Triumph|Masterwork Rune|Cadigan's Epiphany|Katla's Gloom|Kolr's Hunt|Uhtred's Sidereus|Vorana's Carnage|Medved's Tending|Thrud's Might)$/i.test(
        name
      )
    ) {
      return { key: 'meta_crafting_runes', label: 'Meta-Crafting Runes', groupKey: 'runes', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
    }
    if (
      /^Rune of (?:Renown|Foundations|Liberation|Reach|the Hunt|the Blossom|Accumulation|Vitality|Consistency|the Prism|Culmination|Confrontation|Vital Flame)$/i.test(
        name
      )
    ) {
      return { key: 'mythical_runes', label: 'Mythical Runes', groupKey: 'runes', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
    }
    return { key: 'regular_runes', label: 'Regular Runes', groupKey: 'runes', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
  }

  if (cat === 'other') {
    if (raw === 'verisium') {
      if (name.includes('Alloy')) {
        return { key: 'alloys', label: 'Alloys', groupKey: 'other', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
      }
      if (name.includes('Ore') || name.includes('Verisium')) {
        return { key: 'ores', label: 'Ores', groupKey: 'other', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
      }
      return { key: 'currency', label: 'Currency', groupKey: 'currency', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
    }
    if (raw === 'forgemarks') {
      return { key: 'reforging_currency', label: 'Reforging Currency', groupKey: 'other', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
    }
    if (name.includes('Wombgift')) {
      return { key: 'wombgifts', label: 'Wombgifts', groupKey: 'other', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
    }
    if (name.includes('Tablet')) {
      return { key: 'tablets', label: 'Tablets', groupKey: 'tablets_keys', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
    }
    if (name.includes('Coin')) {
      return { key: 'coins', label: 'Coins', groupKey: 'other', isCommon: true, isDroppable: true, isUnique: false, isGem: false };
    }
  }

  return {
    key: cat,
    label: item.rawCategory || cat,
    groupKey: cat as FilterGroupKey,
    isCommon: true,
    isDroppable: true,
    isUnique: false,
    isGem: false
  };
}
