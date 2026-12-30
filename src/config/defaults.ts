import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AppConfig, FilterGroupKey, GearRulesSettings, GearTierConfig, GroupRule, LevelStageRule, StrictnessPreset, StylePreset, TierConfig } from './types.js';

export function createDefaultGearTiers(): GearTierConfig[] {
  return [
    {
      id: 'T5',
      label: 'T5 — Топ моды (Редкое / жёлтый)',
      minUnidentifiedTier: 5,
      minItemLevel: 75,
      action: 'Show',
      onlyGoodBases: false,
      fontSize: 43,
      textColor: [255, 250, 120, 255],
      borderColor: [255, 235, 40, 255],
      backgroundColor: [135, 110, 10, 250],
      playEffect: 'Yellow',
      minimapIcon: { size: 0, color: 'Yellow', shape: 'Star' },
      alertSound: { id: 1, volume: 300 }
    },
    {
      id: 'T4',
      label: 'T4 — Высокие моды (Редкое / жёлтый)',
      minUnidentifiedTier: 4,
      minItemLevel: 75,
      action: 'Show',
      onlyGoodBases: false,
      fontSize: 40,
      textColor: [255, 240, 100, 255],
      borderColor: [235, 205, 30, 245],
      backgroundColor: [95, 78, 10, 246],
      playEffect: 'Yellow',
      minimapIcon: { size: 1, color: 'Yellow', shape: 'Diamond' },
      alertSound: { id: 2, volume: 250 }
    },
    {
      id: 'T3',
      label: 'T3 — Хорошие моды (Редкое / жёлтый)',
      minUnidentifiedTier: 3,
      minItemLevel: 75,
      action: 'Show',
      onlyGoodBases: true,
      fontSize: 38,
      textColor: [245, 225, 110, 255],
      borderColor: [180, 155, 35, 225],
      backgroundColor: [60, 50, 10, 238],
      playEffect: 'Yellow Temp',
      minimapIcon: { size: 2, color: 'Yellow', shape: 'Diamond' },
      alertSound: { id: 2, volume: 180 }
    },
    {
      id: 'T2',
      label: 'T2 — Средние моды (Редкое / жёлтый)',
      minUnidentifiedTier: 2,
      minItemLevel: 65,
      action: 'Show',
      onlyGoodBases: true,
      fontSize: 35,
      textColor: [220, 205, 115, 255],
      borderColor: [110, 98, 40, 180],
      backgroundColor: [24, 22, 8, 225],
      playEffect: '',
      minimapIcon: null,
      alertSound: { id: 2, volume: 0 }
    }
  ];
}

export function createDefaultStylePresets(): StylePreset[] {
  return [];
}

export function createDefaultGearRules(): GearRulesSettings {
  return {
    minGearItemLevel: 75,
    hideBelowItemLevel: true,
    minNormalItemLevel: 81,
    showAllNormal: false,
    minMagicItemLevel: 81,
    showAllMagic: false,
    minRareItemLevel: 75,
    minRareTierHighlight: 4,
    showAllRares: false,
    showMagicRareRings: true,
    minMagicRareRingIlvl: 75,
    minTopCraftingBaseIlvl: 84,
    minJewelleryCraftIlvl: 75,
    minBreachRingIlvl: 75,
    minSocketGearIlvl: 75,
    minQualityPercent: 20,
    minQualityIlvl: 75,
    showFlasks: true,
    minFlaskIlvl: 75,
    minTrialIlvl: 75,
    showChanceBases: true,
    chanceBeltBases: ['Heavy Belt', 'Utility Belt']
  };
}

export function detectPoe2FilterDirectory(): string {
  const home = os.homedir();
  const candidates = [
    path.join(home, 'Documents', 'My Games', 'Path of Exile 2'),
    path.join(home, 'OneDrive', 'Documents', 'My Games', 'Path of Exile 2')
  ];

  for (const dir of candidates) {
    if (fs.existsSync(dir)) {
      return dir;
    }
  }

  return path.resolve(process.cwd(), 'output');
}

export function createCurrencyHighlightTier(): TierConfig {
  return {
    id: 'C',
    label: 'Валюта от 5+ Ex (Яркая)',
    unit: 'exalted',
    minValue: 5,
    action: 'Show',
    fontSize: 39,
    textColor: [255, 255, 215, 255],
    borderColor: [0, 245, 255, 255],
    backgroundColor: [12, 95, 142, 250],
    playEffect: 'Cyan',
    minimapIcon: { size: 1, color: 'Cyan', shape: 'Circle' },
    alertSound: { id: 2, volume: 230 }
  };
}

export function createDefaultTiers(strictness: StrictnessPreset = 'semi-strict'): TierConfig[] {
  const strictMultiplier: Record<StrictnessPreset, { a: number; b: number; c: number; hide: number }> = {
    soft: { a: 15, b: 3, c: 0.5, hide: 0 },
    'semi-strict': { a: 20, b: 5, c: 1, hide: 0.25 },
    strict: { a: 30, b: 8, c: 2, hide: 0.5 },
    'very-strict': { a: 50, b: 15, c: 4, hide: 1 }
  };

  const m = strictMultiplier[strictness];

  return [
    {
      id: 'S',
      label: 'S-Tier (Jackpot / 40+ Ex)',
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
    {
      id: 'A',
      label: `A-Tier (High Value / ${m.a}+ Ex)`,
      unit: 'exalted',
      minValue: m.a,
      action: 'Show',
      fontSize: 43,
      textColor: [255, 255, 255, 255],
      borderColor: [255, 240, 0, 255],
      backgroundColor: [225, 28, 28, 252],
      playEffect: 'Yellow',
      minimapIcon: { size: 0, color: 'Yellow', shape: 'Diamond' },
      alertSound: { id: 1, volume: 280 }
    },
    {
      id: 'B',
      label: `B-Tier (Подсветка от ${m.b}+ Ex)`,
      unit: 'exalted',
      minValue: m.b,
      action: 'Show',
      fontSize: 41,
      textColor: [255, 250, 195, 255],
      borderColor: [255, 210, 0, 255],
      backgroundColor: [210, 88, 0, 250],
      playEffect: 'Orange',
      minimapIcon: { size: 0, color: 'Orange', shape: 'Circle' },
      alertSound: { id: 2, volume: 250 }
    },
    {
      id: 'C',
      label: `C-Tier (Обычный без подсветки / ${m.c}+ Ex)`,
      unit: 'exalted',
      minValue: m.c,
      action: 'Show',
      fontSize: 28,
      textColor: [195, 205, 215, 215],
      borderColor: [75, 85, 100, 110],
      backgroundColor: [14, 16, 22, 175],
      alertSound: { id: 2, volume: 0 }
    },
    {
      id: 'D',
      label: 'D-Tier (Low / Mapping Utility)',
      unit: 'exalted',
      minValue: m.hide,
      action: 'Show',
      fontSize: 26,
      textColor: [170, 175, 185, 195],
      borderColor: [65, 70, 80, 95],
      backgroundColor: [12, 14, 18, 165],
      alertSound: { id: 2, volume: 0 }
    },
    {
      id: 'HIDE',
      label: 'Hide (Below Market Threshold)',
      unit: 'exalted',
      minValue: 0,
      action: strictness === 'soft' ? 'Show' : 'Hide',
      fontSize: 24,
      textColor: [140, 140, 140, 180],
      borderColor: [70, 70, 70, 150],
      backgroundColor: [12, 12, 14, 170]
    }
  ];
}

/**
 * Official NeverSink 1.0.3b (2-SEMI-STRICT) PoE2 color palette & sounds:
 * Source: NeverSinkDev/NeverSink-Filter-for-PoE2
 */
export function createClassicHighlightTiers(strictness: StrictnessPreset = 'semi-strict'): TierConfig[] {
  const m =
    strictness === 'soft'
      ? { s: 120, a: 12, b: 3, c: 0.5, hide: 0 }
      : strictness === 'strict'
        ? { s: 180, a: 25, b: 7, c: 2, hide: 0.5 }
        : strictness === 'very-strict'
          ? { s: 250, a: 50, b: 12, c: 4, hide: 1 }
          : { s: 150, a: 20, b: 5, c: 1, hide: 0.2 };

  return [
    {
      id: 'S',
      label: `S-Tier (NeverSink apex_stier / ${m.s}+ Ex)`,
      unit: 'exalted',
      minValue: m.s,
      action: 'Show',
      fontSize: 45,
      textColor: [255, 0, 0, 255],
      borderColor: [255, 0, 0, 255],
      backgroundColor: [255, 255, 255, 255],
      playEffect: 'Red',
      minimapIcon: { size: 0, color: 'Red', shape: 'Star' },
      alertSound: { id: 6, volume: 300 }
    },
    {
      id: 'A',
      label: `A-Tier (NeverSink currency_a / ${m.a}+ Ex)`,
      unit: 'exalted',
      minValue: m.a,
      action: 'Show',
      fontSize: 45,
      textColor: [255, 255, 255, 255],
      borderColor: [255, 255, 255, 255],
      backgroundColor: [245, 105, 90, 255],
      playEffect: 'Red',
      minimapIcon: { size: 0, color: 'Red', shape: 'Circle' },
      alertSound: { id: 1, volume: 300 }
    },
    {
      id: 'B',
      label: `B-Tier (NeverSink currency_c / ${m.b}+ Ex)`,
      unit: 'exalted',
      minValue: m.b,
      action: 'Show',
      fontSize: 42,
      textColor: [0, 0, 0, 255],
      borderColor: [0, 0, 0, 255],
      backgroundColor: [245, 139, 87, 255],
      playEffect: 'Yellow',
      minimapIcon: { size: 1, color: 'Yellow', shape: 'Circle' },
      alertSound: { id: 2, volume: 300 }
    },
    {
      id: 'C',
      label: `C-Tier (NeverSink currency_d / ${m.c}+ Ex)`,
      unit: 'exalted',
      minValue: m.c,
      action: 'Show',
      fontSize: 40,
      textColor: [0, 0, 0, 255],
      borderColor: [0, 0, 0, 255],
      backgroundColor: [240, 180, 100, 255],
      playEffect: 'White',
      minimapIcon: { size: 2, color: 'White', shape: 'Circle' },
      alertSound: { id: 2, volume: 300 }
    },
    {
      id: 'D',
      label: 'D-Tier (NeverSink currency_e)',
      unit: 'exalted',
      minValue: m.hide,
      action: 'Show',
      fontSize: 38,
      textColor: [240, 207, 132, 255],
      borderColor: [240, 207, 132, 255],
      backgroundColor: [20, 20, 0, 220],
      playEffect: 'White Temp',
      minimapIcon: { size: 2, color: 'Grey', shape: 'Circle' }
    },
    {
      id: 'HIDE',
      label: 'Hide (NeverSink minimize)',
      unit: 'exalted',
      minValue: 0,
      action: strictness === 'soft' ? 'Show' : 'Hide',
      fontSize: 18,
      textColor: [140, 140, 140, 180],
      borderColor: [0, 0, 0, 0],
      backgroundColor: [20, 20, 0, 0]
    }
  ];
}

export function createNeverSinkGroupRules(): Partial<Record<FilterGroupKey, GroupRule>> {
  return {
    fragments: {
      visibility: 'auto',
      customStyle: {
        fontSize: 42,
        textColor: [0, 0, 0, 255],
        borderColor: [0, 0, 0, 255],
        backgroundColor: [220, 0, 255, 255],
        playEffect: 'Purple',
        minimapIcon: { size: 1, color: 'Yellow', shape: 'Hexagon' },
        alertSound: { id: 2, volume: 300 }
      }
    },
    breach: {
      visibility: 'auto',
      customStyle: {
        fontSize: 42,
        textColor: [0, 0, 0, 255],
        borderColor: [0, 0, 0, 255],
        backgroundColor: [180, 75, 225, 255],
        playEffect: 'Purple Temp',
        minimapIcon: { size: 1, color: 'White', shape: 'Hexagon' },
        alertSound: { id: 2, volume: 300 }
      }
    },
    runes: {
      visibility: 'auto',
      customStyle: {
        fontSize: 42,
        textColor: [0, 0, 0, 255],
        borderColor: [0, 0, 0, 255],
        backgroundColor: [70, 130, 225, 255],
        playEffect: 'Yellow',
        minimapIcon: { size: 1, color: 'Yellow', shape: 'UpsideDownHouse' },
        alertSound: { id: 2, volume: 300 }
      }
    },
    soul_cores: {
      visibility: 'auto',
      customStyle: {
        fontSize: 45,
        textColor: [255, 255, 255, 255],
        borderColor: [255, 255, 255, 255],
        backgroundColor: [28, 55, 135, 255],
        playEffect: 'Red',
        minimapIcon: { size: 0, color: 'Red', shape: 'UpsideDownHouse' },
        alertSound: { id: 1, volume: 300 }
      }
    },
    uncut_gems: {
      visibility: 'auto',
      customStyle: {
        fontSize: 42,
        textColor: [20, 240, 240, 255],
        borderColor: [20, 240, 240, 255],
        backgroundColor: [6, 0, 60, 255],
        playEffect: 'Cyan',
        minimapIcon: { size: 1, color: 'Cyan', shape: 'Triangle' },
        alertSound: { id: 2, volume: 300 }
      }
    },
    lineage_gems: {
      visibility: 'auto',
      customStyle: {
        fontSize: 42,
        textColor: [0, 240, 190, 255],
        borderColor: [0, 240, 190, 255],
        backgroundColor: [0, 75, 30, 255],
        playEffect: 'Blue',
        minimapIcon: { size: 0, color: 'Blue', shape: 'Diamond' },
        alertSound: { id: 3, volume: 300 }
      }
    },
    jewels: {
      visibility: 'auto',
      customStyle: {
        fontSize: 42,
        textColor: [220, 220, 0, 255],
        borderColor: [220, 220, 0, 255],
        backgroundColor: [75, 75, 0, 255],
        playEffect: 'Yellow',
        minimapIcon: { size: 1, color: 'Yellow', shape: 'Diamond' },
        alertSound: { id: 2, volume: 300 }
      }
    },
    gold: {
      visibility: 'auto',
      customStyle: {
        fontSize: 40,
        textColor: [255, 255, 255, 255],
        borderColor: [255, 255, 255, 255],
        backgroundColor: [20, 20, 0, 255],
        playEffect: 'Orange',
        minimapIcon: { size: 1, color: 'Yellow', shape: 'Cross' },
        alertSound: null
      }
    },
    waystones: {
      visibility: 'auto',
      customStyle: {
        fontSize: 42,
        textColor: [0, 0, 0, 255],
        borderColor: [0, 0, 0, 255],
        backgroundColor: [235, 235, 235, 255],
        playEffect: 'Yellow',
        minimapIcon: { size: 1, color: 'Red', shape: 'Square' },
        alertSound: { id: 5, volume: 300 }
      }
    },
    tablets_keys: {
      visibility: 'auto',
      customStyle: {
        fontSize: 42,
        textColor: [145, 30, 220, 255],
        borderColor: [145, 30, 220, 255],
        backgroundColor: [235, 220, 245, 255],
        playEffect: 'Red',
        minimapIcon: { size: 0, color: 'Purple', shape: 'Square' },
        alertSound: { id: 5, volume: 300 }
      }
    },
    relics: {
      visibility: 'auto',
      customStyle: {
        fontSize: 40,
        textColor: [240, 0, 0, 255],
        borderColor: [240, 0, 0, 255],
        backgroundColor: [20, 20, 0, 255],
        playEffect: 'Orange',
        minimapIcon: { size: 1, color: 'Orange', shape: 'Pentagon' },
        alertSound: { id: 3, volume: 300 }
      }
    }
  };
}

export function strictnessDefaults(strictness: StrictnessPreset): {
  minWaystoneTier: number;
  minRareItemLevel: number;
  minCraftingBaseItemLevel: number;
  minUncutGemLevel: number;
  minGoldStack: number;
} {
  switch (strictness) {
    case 'soft':
      return { minWaystoneTier: 1, minRareItemLevel: 1, minCraftingBaseItemLevel: 75, minUncutGemLevel: 1, minGoldStack: 1 };
    case 'semi-strict':
      return { minWaystoneTier: 5, minRareItemLevel: 65, minCraftingBaseItemLevel: 81, minUncutGemLevel: 14, minGoldStack: 200 };
    case 'strict':
      return { minWaystoneTier: 11, minRareItemLevel: 75, minCraftingBaseItemLevel: 82, minUncutGemLevel: 18, minGoldStack: 200 };
    case 'very-strict':
      return { minWaystoneTier: 14, minRareItemLevel: 80, minCraftingBaseItemLevel: 82, minUncutGemLevel: 19, minGoldStack: 200 };
  }
}

export function createDefaultLevelStages(
  strictness: StrictnessPreset = 'semi-strict'
): LevelStageRule[] {
  const mult: Record<StrictnessPreset, number> = {
    soft: 0.4,
    'semi-strict': 1,
    strict: 1.5,
    'very-strict': 2.5
  };
  const m = mult[strictness];
  const roundPrice = (v: number) => Math.round(v * m * 10) / 10;

  return [
    {
      id: 'act_early',
      label: 'Акты 1–3 (Lv 1–44)',
      minAreaLevel: 1,
      maxAreaLevel: 44,
      minMarketExalted: 0,
      minWaystoneTier: 1,
      minUncutGemLevel: 1,
      minGoldStack: 25,
      minRareItemLevel: 1,
      minCraftingBaseIlvl: 40,
      highlightRareModTier: 3
    },
    {
      id: 'act_late',
      label: 'Акты 4–6 (Lv 45–64)',
      minAreaLevel: 45,
      maxAreaLevel: 64,
      minMarketExalted: roundPrice(0.1),
      minWaystoneTier: 1,
      minUncutGemLevel: 8,
      minGoldStack: 150,
      minRareItemLevel: 40,
      minCraftingBaseIlvl: 60,
      highlightRareModTier: 3
    },
    {
      id: 'maps_early',
      label: 'Ранние карты T1–T10 (Lv 65–74)',
      minAreaLevel: 65,
      maxAreaLevel: 74,
      minMarketExalted: roundPrice(1),
      minWaystoneTier: 4,
      minUncutGemLevel: 14,
      minGoldStack: 200,
      minRareItemLevel: 65,
      minCraftingBaseIlvl: 80,
      highlightRareModTier: 3
    },
    {
      id: 'maps_mid',
      label: 'Высокие карты T11–T14 (Lv 75–78)',
      minAreaLevel: 75,
      maxAreaLevel: 78,
      minMarketExalted: roundPrice(3),
      minWaystoneTier: 10,
      minUncutGemLevel: 17,
      minGoldStack: 200,
      minRareItemLevel: 75,
      minCraftingBaseIlvl: 81,
      highlightRareModTier: 4
    },
    {
      id: 'maps_endgame',
      label: 'Топ эндгейм T15–T16 (Lv 79+)',
      minAreaLevel: 79,
      maxAreaLevel: null,
      minMarketExalted: roundPrice(5),
      minWaystoneTier: 13,
      minUncutGemLevel: 19,
      minGoldStack: 200,
      minRareItemLevel: 80,
      minCraftingBaseIlvl: 82,
      highlightRareModTier: 4
    }
  ];
}

export function createDefaultConfig(): AppConfig {
  const strictness: StrictnessPreset = 'semi-strict';
  const preset = strictnessDefaults(strictness);
  return {
    league: 'Conquerors of Wraeclast',
    port: 3845,
    autoSyncMinutes: 60,
    cacheTtlMinutes: 30,
    clipboardWatcherEnabled: true,
    toastNotificationsEnabled: false,
    poeSessId: '',
    filter: {
      filterName: 'PoE2MarketSync',
      appendDateTime: false,
      mode: 'standalone',
      outputDirectory: detectPoe2FilterDirectory(),
      patchSourcePath: '',
      strictness,
      autoLevelScaling: true,
      promoteCuratedUniques: false,
      currencyHighlightThreshold: { value: 5, unit: 'exalted' },
      highlightThreshold: { value: 5, unit: 'exalted' },
      levelStages: createDefaultLevelStages(strictness),
      ...preset,
      gearRules: createDefaultGearRules(),
      gearTiers: createDefaultGearTiers(),
      baseLists: {},
      stylePresets: createDefaultStylePresets(),
      tiers: createDefaultTiers(strictness),
      groupRules: {},
      itemRules: {
        'base:Scroll of Wisdom': {
          key: 'base:Scroll of Wisdom',
          name: 'Scroll of Wisdom',
          baseType: 'Scroll of Wisdom',
          kind: 'currency',
          visibility: 'hide'
        }
      }
    }
  };
}
