import type { MarketItemRow, RgbaColor, StrictnessPreset, TierId } from '../types';

export type UniqueTierKey =
  | 'excellent'
  | 'good'
  | 'class_specific'
  | 'potential'
  | 'restricted'
  | 'other';

export type UniqueCategoryKey =
  | 'all'
  | 'weapons'
  | 'armour'
  | 'jewellery'
  | 'jewels'
  | 'flasks'
  | 'maps'
  | 'other';

export const UNIQUE_CATEGORY_OPTIONS: Array<{ key: UniqueCategoryKey; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'weapons', label: 'Weapons' },
  { key: 'armour', label: 'Armour' },
  { key: 'jewellery', label: 'Jewellery' },
  { key: 'jewels', label: 'Jewels' },
  { key: 'flasks', label: 'Flasks' },
  { key: 'maps', label: 'Maps' },
  { key: 'other', label: 'Other' }
];

export const UNIQUE_CATEGORY_ORDER: Exclude<UniqueCategoryKey, 'all'>[] = [
  'weapons',
  'armour',
  'jewellery',
  'jewels',
  'flasks',
  'maps',
  'other'
];

export const UNIQUE_CATEGORY_LABELS: Record<Exclude<UniqueCategoryKey, 'all'>, string> = {
  weapons: 'Weapons',
  armour: 'Armour',
  jewellery: 'Jewellery',
  jewels: 'Jewels',
  flasks: 'Flasks',
  maps: 'Maps',
  other: 'Other'
};

export interface UniqueTierVisual {
  key: UniqueTierKey;
  label: string;
  filterTier: TierId;
  defaultHidden: boolean;
  defaultStyle: {
    fontSize: number;
    textColor: RgbaColor;
    borderColor: RgbaColor;
    backgroundColor: RgbaColor;
    playEffect?: string;
    minimapIcon?: { size: 0 | 1 | 2; color: string; shape: string };
    alertSound?: { id: number; volume: number };
  };
}

export const UNIQUE_TIER_META: Record<UniqueTierKey, UniqueTierVisual> = {
  excellent: {
    key: 'excellent',
    label: 'Excellent',
    filterTier: 'S',
    defaultHidden: false,
    defaultStyle: {
      fontSize: 45,
      textColor: [175, 96, 37, 255],
      borderColor: [175, 96, 37, 255],
      backgroundColor: [255, 255, 255, 255],
      playEffect: 'Orange',
      minimapIcon: { size: 0, color: 'Orange', shape: 'Star' },
      alertSound: { id: 6, volume: 300 }
    }
  },
  good: {
    key: 'good',
    label: 'Good',
    filterTier: 'A',
    defaultHidden: false,
    defaultStyle: {
      fontSize: 42,
      textColor: [255, 255, 255, 255],
      borderColor: [255, 165, 65, 255],
      backgroundColor: [175, 85, 25, 250],
      playEffect: 'Orange',
      minimapIcon: { size: 1, color: 'Orange', shape: 'Diamond' },
      alertSound: { id: 1, volume: 280 }
    }
  },
  class_specific: {
    key: 'class_specific',
    label: 'Class-specific',
    filterTier: 'B',
    defaultHidden: false,
    defaultStyle: {
      fontSize: 38,
      textColor: [255, 225, 180, 255],
      borderColor: [175, 96, 37, 255],
      backgroundColor: [75, 36, 12, 240],
      playEffect: 'Orange Temp',
      minimapIcon: { size: 2, color: 'Orange', shape: 'Diamond' },
      alertSound: { id: 2, volume: 220 }
    }
  },
  potential: {
    key: 'potential',
    label: 'Potential',
    filterTier: 'B',
    defaultHidden: false,
    defaultStyle: {
      fontSize: 39,
      textColor: [255, 200, 120, 255],
      borderColor: [215, 120, 45, 255],
      backgroundColor: [92, 42, 14, 245],
      playEffect: 'Orange Temp',
      minimapIcon: { size: 1, color: 'Brown', shape: 'Diamond' },
      alertSound: { id: 2, volume: 230 }
    }
  },
  restricted: {
    key: 'restricted',
    label: 'Restricted',
    filterTier: 'A',
    defaultHidden: false,
    defaultStyle: {
      fontSize: 41,
      textColor: [255, 240, 220, 255],
      borderColor: [235, 125, 45, 255],
      backgroundColor: [120, 48, 12, 248],
      playEffect: 'Orange',
      minimapIcon: { size: 0, color: 'Orange', shape: 'Circle' },
      alertSound: { id: 3, volume: 270 }
    }
  },
  other: {
    key: 'other',
    label: 'Other',
    filterTier: 'HIDE',
    defaultHidden: true,
    defaultStyle: {
      fontSize: 28,
      textColor: [175, 96, 37, 220],
      borderColor: [95, 50, 20, 160],
      backgroundColor: [24, 14, 8, 190],
      playEffect: '',
      minimapIcon: undefined,
      alertSound: undefined
    }
  }
};

export interface UniqueThresholds {
  excellent: number;
  good: number;
}

export function defaultUniqueThresholds(strictness: StrictnessPreset): UniqueThresholds {
  switch (strictness) {
    case 'soft':
      return { excellent: 100, good: 3 };
    case 'semi-strict':
      return { excellent: 150, good: 5 };
    case 'strict':
      return { excellent: 200, good: 10 };
    case 'very-strict':
      return { excellent: 350, good: 25 };
  }
}

export function mapUniqueCategory(item: MarketItemRow): Exclude<UniqueCategoryKey, 'all'> {
  const raw = (item.rawCategory || '').toLowerCase();
  if (raw === 'weapon') return 'weapons';
  if (raw === 'armour') return 'armour';
  if (raw === 'accessory') return 'jewellery';
  if (raw === 'jewel') return 'jewels';
  if (raw === 'flask') return 'flasks';
  if (raw === 'map') return 'maps';
  return 'other';
}

/**
 * Known high-variance / build-defining PoE 2 uniques featured in Potential.
 */
const POTENTIAL_UNIQUES = new Set([
  'Hand of Weeping Black',
  'The Dark Defiler',
  'The Unborn Lich',
  'Irongrasp',
  'Perfidy',
  "Widow's Reign",
  'The Sunken Vessel',
  'The Wanderer',
  'Bristleboar',
  'Reverie',
  'Husk of Dreams',
  'Coward\'s Legacy',
  "Shavronne's Satchel",
  'Darkness Enthroned',
  "Doryani's Prototype",
  'Mind of the Council',
  'Abyssus',
  'The Brass Dome',
  "Atziri's Step",
  'Darkray Vectors',
  'Ghostwrithe',
  'Crest of Ardura',
  'The Surrender',
  'Aegis Aurora',
  'Alpha\'s Howl',
  'Trampletoe',
  "Maligaro's Virtuosity",
  "Berek's Grip",
  "Berek's Pass",
  "Berek's Respite",
  'Goldrim',
  'Queen of the Forest',
  "Starkonja's Head",
  "Kaom's Roots",
  'Melting Maelstrom',
  'Nascent Hope',
  "Uhtred's Chalice"
]);

/**
 * Known boss / league / drop-restricted PoE 2 uniques featured in Restricted.
 */
const RESTRICTED_UNIQUES = new Set([
  'Hand of Wisdom and Action',
  "Dreamer's Benediction",
  "Xoph's Blood",
  'The Pandemonius',
  'Temporalis',
  "Olroth's Resolve",
  'Headhunter',
  'Astramentis',
  "Hinekora's Will",
  'Strugglescream',
  'Original Sin',
  'Defiance of Destiny',
  'Choir of the Storm',
  'Dream Fragments',
  "Ventor's Gamble",
  'Andvarius',
  "Ryslatha's Coil",
  'Yoke of Suffering',
  'Grip of Kulemak',
  'Eye of Chayula',
  'Clear Skies',
  'Wraeclast Besieged'
]);

/**
 * Classifies a unique item into its default poe2filter.com-style column.
 */
export function resolveDefaultUniqueTier(
  item: MarketItemRow,
  thresholds: UniqueThresholds,
  sharedBaseMaxExalted: Map<string, number>,
  pinnedTier?: UniqueTierKey
): UniqueTierKey {
  if (pinnedTier) return pinnedTier;

  // Respect explicit itemRule hide/show overrides if not pinned visually
  if (item.itemRule?.visibility === 'hide' || item.itemRule?.tierOverride === 'HIDE') {
    return 'other';
  }

  const name = item.name.trim();
  const baseKey = item.baseType.trim().toLowerCase();
  const baseMax = sharedBaseMaxExalted.get(baseKey) ?? item.exaltedValue;

  if (RESTRICTED_UNIQUES.has(name)) return 'restricted';
  if (item.exaltedValue >= thresholds.excellent) return 'excellent';
  if (item.exaltedValue >= thresholds.good) return 'good';

  // Protect cheap uniques sharing a base with a chase unique (>= excellent threshold)
  if (baseMax >= thresholds.excellent) return 'restricted';

  if (POTENTIAL_UNIQUES.has(name)) return 'potential';
  return 'other';
}
