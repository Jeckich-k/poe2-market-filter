import { createCurrencyHighlightTier } from './sharedDefaults.js';
import type { TierConfig, TierListStyleEntry } from './types.js';

const highGem: TierConfig = {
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

// Both the editor and the generator start from the same complete, independent styles.
export const specialDefaults = {
  gem: {
    label: 'Остальные гемы',
    id: 'C',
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
  },
  skill: { ...highGem, label: 'Камни умений · 15–19' },
  support: { ...highGem, label: 'Камни поддержки · 4–19' },
  lineage_gems: {
    label: 'Гемы родословной',
    id: 'B', unit: 'exalted', minValue: 0, action: 'Show',
    fontSize: 42,
    textColor: [0, 240, 190, 255],
    borderColor: [0, 240, 190, 255],
    backgroundColor: [0, 75, 30, 255],
    playEffect: 'Blue',
    minimapIcon: { size: 0, color: 'Blue', shape: 'Diamond' },
    alertSound: { id: 3, volume: 300 }
  },
  gem20: {
    label: 'Все гемы · уровень 20',
    id: 'S',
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
  },
  essences: {
    label: 'Эссенции',
    id: 'C',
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
  },
  fragments: {
    label: 'Фрагменты карт',
    id: 'C',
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
  },
  delirium: {
    label: 'Делириум',
    id: 'C',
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
  },
  breach: {
    label: 'Разлом',
    id: 'C',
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
  },
  runes: {
    label: 'Руны',
    id: 'C',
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
  },
  gold: {
    label: 'Золото от порога',
    id: 'C',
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
  },
  goldHuge: {
    label: 'Золото от 2 000',
    id: 'B',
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
  },
  goldSmall: {
    label: 'Мелкие кучки золота',
    id: 'D', unit: 'exalted', minValue: 0, action: 'Show',
    fontSize: 24,
    textColor: [185, 175, 145, 220],
    borderColor: [95, 85, 55, 160],
    backgroundColor: [18, 16, 10, 175],
    playEffect: undefined,
    minimapIcon: undefined,
    alertSound: undefined,
    disableDropSound: true
  },
  rings: {
    label: 'Магические и редкие кольца',
    id: 'C',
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
  },
  normal: {
    label: 'Обычные предметы',
    id: 'C', unit: 'exalted', minValue: 0, action: 'Show',
    fontSize: 36,
    textColor: [240, 240, 240, 255],
    borderColor: [180, 180, 180, 220],
    backgroundColor: [10, 10, 12, 240],
    alertSound: { id: 2, volume: 0 }
  },
  magic: {
    label: 'Магические предметы',
    id: 'C', unit: 'exalted', minValue: 0, action: 'Show',
    fontSize: 37,
    textColor: [136, 175, 255, 255],
    borderColor: [59, 130, 246, 245],
    backgroundColor: [16, 40, 96, 242],
    playEffect: 'Blue Temp',
    minimapIcon: { size: 2, color: 'Blue', shape: 'Circle' },
    alertSound: { id: 2, volume: 180 }
  },
  rare: {
    label: 'Редкие предметы',
    id: 'C', unit: 'exalted', minValue: 0, action: 'Show',
    fontSize: 40,
    textColor: [255, 240, 100, 255],
    borderColor: [235, 200, 35, 245],
    backgroundColor: [78, 68, 12, 245],
    playEffect: 'Yellow',
    minimapIcon: { size: 1, color: 'Yellow', shape: 'Diamond' },
    alertSound: { id: 2, volume: 260 }
  },
  gearHigh: {
    label: 'Усиленная подсветка',
    id: 'B', unit: 'exalted', minValue: 0, action: 'Show',
    fontSize: 42,
    textColor: [255, 250, 150, 255],
    borderColor: [255, 235, 0, 255],
    backgroundColor: [130, 96, 8, 250],
    playEffect: 'Yellow',
    minimapIcon: { size: 0, color: 'Yellow', shape: 'Star' },
    alertSound: { id: 1, volume: 260 }
  },
  gearMid: {
    label: 'Средняя подсветка',
    id: 'B', unit: 'exalted', minValue: 0, action: 'Show',
    fontSize: 40,
    textColor: [255, 245, 130, 255],
    borderColor: [255, 225, 0, 255],
    backgroundColor: [110, 82, 8, 245],
    playEffect: 'Yellow',
    minimapIcon: { size: 1, color: 'Yellow', shape: 'Diamond' },
    alertSound: { id: 2, volume: 230 }
  },
  gearBase: {
    label: 'Базовая подсветка',
    id: 'C', unit: 'exalted', minValue: 0, action: 'Show',
    fontSize: 38,
    textColor: [255, 245, 120, 255],
    borderColor: [255, 220, 0, 255],
    backgroundColor: [95, 72, 8, 242],
    playEffect: 'Yellow',
    minimapIcon: { size: 1, color: 'Yellow', shape: 'Square' },
    alertSound: { id: 2, volume: 200 }
  },
  tablet: {
    label: 'Уникальные скрижали',
    id: 'A',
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
  currency: { ...createCurrencyHighlightTier(), label: 'Валюта от порога' }
} satisfies Record<string, TierConfig>;

export type SpecialKey = keyof typeof specialDefaults;
export type SpecialStyles = Partial<Record<SpecialKey, TierListStyleEntry>>;

export function specialTier(key: SpecialKey, overrides: SpecialStyles): TierConfig {
  const base: TierConfig = specialDefaults[key];
  const entry = overrides[key];
  if (!entry) return base;
  const { minimapIcon, alertSound, playEffect, ...style } = entry.customStyle;
  return {
    ...base,
    ...style,
    action: entry.hidden ? 'Hide' : 'Show',
    minimapIcon: minimapIcon === undefined ? base.minimapIcon : minimapIcon ?? undefined,
    alertSound: alertSound === undefined ? base.alertSound : alertSound ?? undefined,
    playEffect: playEffect === undefined ? base.playEffect : playEffect || undefined
  };
}
