import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createDefaultConfig } from '../config/defaults.js';
import type { MarketSnapshot } from '../config/types.js';
import { buildMarketFilter } from '../filter/filterGenerator.js';
import { applyManagedPatch, formatLocalDateTimeStamp, generateAndWriteFilter } from '../filter/filterPatcher.js';
import { inspectActiveFilterHighlights } from '../filter/highlightedInspector.js';
import { validateFilterText } from '../filter/filterValidator.js';
import {
  convertPriceToExalted,
  getEffectiveExaltedValue,
  groupUniquesByBaseType,
  resolveTier
} from '../filter/tierResolver.js';

function createMockSnapshot(): MarketSnapshot {
  const rates = { divineInExalted: 160, divineInChaos: 25, chaosInExalted: 6.4 };
  return {
    league: 'Conquerors of Wraeclast',
    updatedAt: '2026-12-15T12:00:00.000Z',
    rates,
    sourcesStatus: { poeNinjaOk: true, poe2ScoutOk: true, warnings: [] },
    items: [
      {
        id: 'ninja:currency:divine',
        name: 'Divine Orb',
        baseType: 'Divine Orb',
        category: 'currency',
        rawCategory: 'Currency',
        itemKind: 'currency',
        exaltedValue: 160,
        divineValue: 1,
        chaosValue: 25,
        volume: 50000,
        change7d: 12,
        sparkline: [0, 12],
        iconUrl: null,
        source: 'poe.ninja'
      },
      {
        id: 'ninja:uncut:20',
        name: 'Uncut Skill Gem (Level 20)',
        baseType: 'Uncut Skill Gem',
        category: 'uncut_gems',
        rawCategory: 'UncutGems',
        itemKind: 'gem',
        exaltedValue: 45,
        divineValue: 45 / 160,
        chaosValue: 7,
        volume: 100,
        change7d: 5,
        sparkline: [],
        iconUrl: null,
        source: 'poe.ninja',
        gemLevel: 20
      },
      {
        id: 'scout:unique:1',
        name: 'Headhunter',
        baseType: 'Heavy Belt',
        category: 'uniques',
        rawCategory: 'accessory',
        itemKind: 'unique',
        exaltedValue: 15000,
        divineValue: 93.75,
        chaosValue: 2343,
        volume: null,
        change7d: null,
        sparkline: [],
        iconUrl: null,
        source: 'poe2scout'
      },
      {
        id: 'scout:other:waystone1',
        name: 'Waystone (Tier 1)',
        baseType: 'Waystone (Tier 1)',
        category: 'other',
        rawCategory: 'waystones',
        itemKind: 'other',
        exaltedValue: 0.01,
        divineValue: 0.0001,
        chaosValue: 0.001,
        volume: null,
        change7d: null,
        sparkline: [],
        iconUrl: null,
        source: 'poe2scout'
      },
      {
        id: 'scout:unique:2',
        name: 'Cheap Heavy Belt',
        baseType: 'Heavy Belt',
        category: 'uniques',
        rawCategory: 'accessory',
        itemKind: 'unique',
        exaltedValue: 0.1,
        divineValue: 0.1 / 160,
        chaosValue: 0.01,
        volume: null,
        change7d: null,
        sparkline: [],
        iconUrl: null,
        source: 'poe2scout'
      }
    ]
  };
}

test('resolves tiers in Divine and Exalted correctly', () => {
  const config = createDefaultConfig();
  const rates = { divineInExalted: 160, divineInChaos: 25, chaosInExalted: 6.4 };

  assert.equal(resolveTier(160, config.filter.tiers, rates), 'S');
  assert.equal(resolveTier(25, config.filter.tiers, rates), 'A');
  assert.equal(resolveTier(6, config.filter.tiers, rates), 'B');
  assert.equal(resolveTier(1.5, config.filter.tiers, rates), 'C');
  assert.equal(resolveTier(0.5, config.filter.tiers, rates), 'D');
  assert.equal(resolveTier(0.05, config.filter.tiers, rates), 'HIDE');
});

test('protects shared unique BaseType by taking maximum price', () => {
  const config = createDefaultConfig();
  const snap = createMockSnapshot();
  const groups = groupUniquesByBaseType(snap.items, config.filter.tiers, snap.rates);

  assert.equal(groups.length, 1);
  assert.equal(groups[0].baseType, 'Heavy Belt');
  assert.equal(groups[0].assignedTier, 'S');
  assert.equal(groups[0].isAmbiguous, true);
});

test('gem settings stay separate across levels, price mode, fallback and pinned tiers', () => {
  const config = createDefaultConfig();
  const snap = createMockSnapshot();
  const gem = snap.items.find(i => i.gemLevel === 20)!;
  snap.items.push({ ...gem, gemLevel: 17, name: 'Uncut Skill Gem (Level 17)' });
  config.filter.useTierListMode = true;
  config.filter.tierListStyles = {
    special: {
      gem20: { hidden: false, customStyle: {
        backgroundColor: [10, 20, 30, 240], textColor: [30, 40, 50, 255],
        playEffect: 'Blue Temp', minimapIcon: { size: 2, shape: 'Circle', color: 'Pink' }, alertSound: null
      } },
      skill: { hidden: true, customStyle: {} },
      support: { hidden: false, customStyle: { borderColor: [61, 62, 63, 255] } }
    }
  };
  const build = () => buildMarketFilter(config, snap).filterText;
  const result = build();
  const blocks = result.split('\n\n').filter(b => b.includes('GemLevel == 20'));
  assert.equal(blocks.length, 2);
  for (const block of blocks) {
    assert.match(block, /SetBackgroundColor 10 20 30 240/);
    assert.match(block, /PlayEffect Blue Temp\n    MinimapIcon 2 Pink Circle/);
    assert.doesNotMatch(block, /PlayAlertSound|PlayEffect Red/);
    assert.equal(block.match(/SetTextColor/g)?.length, 1);
  }
  assert.match(result, /Hide\n    BaseType == "Uncut Skill Gem"\n    GemLevel == 17/);
  assert.match(result, /GemLevel >= 4\n    SetFontSize 41\n    SetTextColor .*\n    SetBorderColor 61 62 63 255/);
  config.filter.tierListStyles.gemsByTier = true;
  assert.doesNotMatch(build(), /SetBackgroundColor 10 20 30 240/);
  config.filter.tierListStyles.gemsByTier = false;
  const key = 'gem:Uncut Skill Gem|20';
  config.filter.itemRules = { [key]: {
    key, name: gem.name, baseType: gem.baseType, kind: 'gem', gemLevel: 20, visibility: 'auto', tierOverride: 'A'
  } };
  const pinned = build().split('\n\n').find(b => b.includes('GemLevel == 20'))!;
  assert.ok(pinned.includes('SetBackgroundColor ' + config.filter.tiers.find(t => t.id === 'A')!.backgroundColor.join(' ')));
});

test('special gold and low-tier materials use one style, without overriding higher tiers', () => {
  const config = createDefaultConfig();
  config.filter.useTierListMode = true;
  config.filter.groupRules = { gold: { visibility: 'auto', customStyle: { textColor: [9, 8, 7, 255] } } };
  config.filter.tierListStyles = { special: {
    goldHuge: { hidden: false, customStyle: { textColor: [6, 5, 4, 255] } },
    essences: { hidden: false, customStyle: { textColor: [3, 2, 1, 255], playEffect: '' } }
  } };
  const snap = createMockSnapshot();
  snap.items.push({ ...snap.items[0], category: 'essences', name: 'Essence of A', baseType: 'Essence of A',
    exaltedValue: 0.1, divineValue: 0, chaosValue: 0 });
  const blocks = buildMarketFilter(config, snap).filterText.split('\n\n');
  assert.match(blocks.find(b => b.includes('StackSize >= 2000'))!, /SetTextColor 6 5 4 255/);
  assert.match(blocks.find(b => b.includes('Highlighted Gold Piles'))!, /SetTextColor 9 8 7 255/);
  const essence = blocks.find(b => b.includes('BaseType == "Essence of A"'))!;
  assert.match(essence, /SetTextColor 3 2 1 255/);
  assert.doesNotMatch(essence, /PlayEffect/);
});

test('generates valid PoE 2 filter syntax including Uncut Gem ItemLevel blocks', () => {
  const config = createDefaultConfig();
  const snap = createMockSnapshot();
  const built = buildMarketFilter(config, snap);

  assert.equal(built.validationErrors.length, 0);
  assert.ok(built.blockCount >= 8);
  assert.ok(built.filterText.includes('BaseType == "Divine Orb"'));
  assert.ok(built.filterText.includes('BaseType == "Uncut Skill Gem"\n    GemLevel == 20'));
  assert.ok(built.filterText.includes('Rarity == Unique\n    BaseType == "Heavy Belt"'));
  assert.equal(built.filterText.includes('BaseType == "Waystone (Tier 1)"'), false);

  const validation = validateFilterText(built.filterText);
  assert.equal(validation.valid, true);
});

test('managed patch replaces prior sync block idempotently', () => {
  const original = 'Show\n    Rarity == Rare\n    SetFontSize 32\n';
  const first = applyManagedPatch(original, 'Show\n    BaseType == "Divine Orb"\n    SetFontSize 45');
  const second = applyManagedPatch(first, 'Show\n    BaseType == "Mirror of Kalandra"\n    SetFontSize 45');

  const beginOccurrences = second.match(/=== BEGIN POE2 MARKET SYNC ===/g)?.length ?? 0;
  assert.equal(beginOccurrences, 1);
  assert.equal(second.includes('Divine Orb'), false);
  assert.equal(second.includes('Mirror of Kalandra'), true);
  assert.equal(second.includes('Rarity == Rare'), true);
});

test('applies per-item hide/show overrides, custom colors, and group rules', () => {
  const config = createDefaultConfig();
  const snap = createMockSnapshot();

  config.filter.itemRules = {
    'base:Divine Orb': {
      key: 'base:Divine Orb',
      name: 'Divine Orb',
      baseType: 'Divine Orb',
      kind: 'currency',
      visibility: 'show',
      customStyle: {
        textColor: [255, 100, 255, 255],
        borderColor: [255, 100, 255, 255],
        backgroundColor: [30, 0, 40, 255],
        fontSize: 44,
        playEffect: 'Pink'
      }
    },
    'unique:Cheap Heavy Belt': {
      key: 'unique:Cheap Heavy Belt',
      name: 'Cheap Heavy Belt',
      baseType: 'Heavy Belt',
      kind: 'unique',
      visibility: 'hide'
    },
    'base:Scroll of Wisdom': {
      key: 'base:Scroll of Wisdom',
      name: 'Scroll of Wisdom',
      baseType: 'Scroll of Wisdom',
      kind: 'other',
      rarity: 'Any',
      visibility: 'hide'
    }
  };

  config.filter.groupRules = {
    rares: { visibility: 'hide' },
    waystones: {
      visibility: 'show',
      customStyle: {
        textColor: [10, 250, 200, 255]
      }
    }
  };

  const built = buildMarketFilter(config, snap);
  assert.equal(built.validationErrors.length, 0);
  // Custom color on Divine Orb
  assert.ok(built.filterText.includes('SetTextColor 255 100 255 255'));
  assert.ok(built.filterText.includes('PlayEffect Pink'));
  // Manual non-market hide rule
  assert.ok(built.filterText.includes('Hide\n    BaseType == "Scroll of Wisdom"'));
  // Group hide on Rares
  assert.ok(built.filterText.includes('Hide\n    Rarity == Rare'));
  // Custom color on Waystones
  assert.ok(built.filterText.includes('SetTextColor 10 250 200 255'));
  // Shared unique base Heavy Belt remains shown at S-Tier because Headhunter is not hidden
  assert.ok(built.filterText.includes('Rarity == Unique\n    BaseType == "Heavy Belt"'));
});

test('generates automatic level-scaled blocks for market items, uniques, and tiered rares', () => {
  const config = createDefaultConfig();
  config.filter.autoLevelScaling = true;
  const snap = createMockSnapshot();
  snap.items.push(
    {
      id: 'ninja:idols:cheap_idol',
      name: 'Cheap Idol',
      baseType: 'Boar Idol',
      category: 'idols',
      rawCategory: 'Idols',
      itemKind: 'currency',
      exaltedValue: 0.7,
      divineValue: 0.004,
      chaosValue: 0.1,
      volume: 100,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe.ninja'
    },
    {
      id: 'scout:unique:cheap_ring',
      name: 'Leveling Ring',
      baseType: 'Iron Ring',
      category: 'uniques',
      rawCategory: 'accessory',
      itemKind: 'unique',
      exaltedValue: 0.8,
      divineValue: 0.005,
      chaosValue: 0.12,
      volume: null,
      change7d: null,
      sparkline: [],
      iconUrl: null,
      source: 'poe2scout'
    }
  );

  const built = buildMarketFilter(config, snap);
  assert.equal(built.validationErrors.length, 0);
  // 0.7 Ex idol (< 1 Ex maps_early threshold) is shown below AreaLevel 65 and hidden at 65+ (with 5+ stack protection)
  assert.ok(built.filterText.includes('BaseType == "Boar Idol"\n    AreaLevel < 65'));
  assert.ok(built.filterText.includes('BaseType == "Boar Idol"\n    StackSize >= 5\n    AreaLevel >= 65'));
  assert.ok(built.filterText.includes('BaseType == "Boar Idol"\n    AreaLevel >= 65'));
  // 0.8 Ex unique (< 1 Ex maps_early threshold) is shown below AreaLevel 65 and hidden at 65+
  assert.ok(built.filterText.includes('Rarity == Unique\n    BaseType == "Iron Ring"\n    AreaLevel < 65'));
  assert.ok(built.filterText.includes('Rarity == Unique\n    BaseType == "Iron Ring"\n    AreaLevel >= 65'));
  // Tier 5 & Tier 4 rares highlighted
  assert.ok(built.filterText.includes('UnidentifiedItemTier >= 5'));
  assert.ok(built.filterText.includes('UnidentifiedItemTier >= 4'));
  // Expensive Divine Orb stays always shown without AreaLevel cap
  assert.ok(built.filterText.includes('BaseType == "Divine Orb"\n    SetFontSize'));
});

test('highlights >= 5 Exalted taking Chaos and Divine equivalents into account', () => {
  const config = createDefaultConfig();
  const rates = { divineInExalted: 160, divineInChaos: 25, chaosInExalted: 6.4 };
  const snap = createMockSnapshot();
  snap.items = [
    {
      id: 'test:chaos_eq',
      name: 'Chaos Priced Essence',
      baseType: 'Essence of Horror',
      category: 'essences',
      rawCategory: 'Essences',
      itemKind: 'currency',
      exaltedValue: 0,
      divineValue: 0,
      chaosValue: 1, // 1 Chaos = 6.4 Exalted >= 5 Ex -> B-Tier highlight!
      volume: 10,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe.ninja'
    },
    {
      id: 'test:div_eq',
      name: 'Divine Priced Rune',
      baseType: 'Greater Iron Rune',
      category: 'runes',
      rawCategory: 'Runes',
      itemKind: 'currency',
      exaltedValue: 0,
      divineValue: 0.05, // 0.05 Divine = 8 Exalted >= 5 Ex -> B-Tier highlight!
      chaosValue: 0,
      volume: 10,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe.ninja'
    },
    {
      id: 'test:below5',
      name: 'Three Ex Idol',
      baseType: 'Boar Idol',
      category: 'idols',
      rawCategory: 'Idols',
      itemKind: 'currency',
      exaltedValue: 3,
      divineValue: 3 / 160,
      chaosValue: 3 / 6.4,
      volume: 100,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe.ninja'
    }
  ];

  assert.equal(convertPriceToExalted(1, 'chaos', rates), 6.4);
  assert.equal(convertPriceToExalted(0.5, 'divine', rates), 80);
  assert.equal(getEffectiveExaltedValue(snap.items[0], rates), 6.4);
  assert.equal(getEffectiveExaltedValue(snap.items[1], rates), 8);

  const built = buildMarketFilter(config, snap);
  assert.equal(built.validationErrors.length, 0);
  // 1 Chaos (6.4 Ex) & 0.05 Div (8 Ex) land in B-Tier (PlayEffect Orange)
  assert.ok(
    built.filterText.includes('BaseType == "Essence of Horror" "Greater Iron Rune"\n    SetFontSize 41')
  );
  // 3 Ex idol lands in C-Tier (no PlayEffect / MinimapIcon / AlertSound) and hides at AreaLevel 79+
  assert.ok(built.filterText.includes('BaseType == "Boar Idol"\n    AreaLevel < 79'));
  assert.ok(built.filterText.includes('BaseType == "Boar Idol"\n    AreaLevel >= 79'));
  // C-Tier block does not emit PlayEffect
  const cTier = config.filter.tiers.find((t) => t.id === 'C')!;
  assert.equal(cTier.playEffect, undefined);
  assert.equal(cTier.minimapIcon, undefined);
});

test('protects valuable simple gear, chance bases, exceptional sockets/quality, and tiered rares even with autoLevelScaling off', () => {
  const config = createDefaultConfig();
  config.filter.autoLevelScaling = false;
  const snap = createMockSnapshot();
  snap.items.push({
    id: 'scout:unique:headhunter_chance',
    name: 'Headhunter',
    baseType: 'Heavy Belt',
    category: 'uniques',
    rawCategory: 'accessory',
    itemKind: 'unique',
    exaltedValue: 42000,
    divineValue: 250,
    chaosValue: 6500,
    volume: null,
    change7d: null,
    sparkline: [],
    iconUrl: null,
    source: 'poe2scout',
    isChanceable: true
  });

  const built = buildMarketFilter(config, snap);
  assert.equal(built.validationErrors.length, 0);
  // Exceptional sockets & quality rules (ilvl >= 75)
  assert.ok(built.filterText.includes('Sockets >= 3\n    ItemLevel >= 75'));
  assert.ok(built.filterText.includes('Sockets >= 2\n    ItemLevel >= 75\n    Class == "Helmets" "Boots"'));
  assert.ok(built.filterText.includes('Quality >= 21\n    ItemLevel >= 75'));
  // Chance bases (incl. Fierce Greathelm & Heavy/Utility Belt) & top endgame crafting bases + Breach Rings
  assert.ok(built.filterText.includes('Rarity == Normal\n    BaseType == "Heavy Belt" "Utility Belt"'));
  assert.ok(built.filterText.includes('Rarity == Normal\n    BaseType == "Fierce Greathelm"'));
  assert.ok(built.filterText.includes('PlayEffect Red\n    MinimapIcon 0 Red Diamond'));
  assert.ok(built.filterText.includes('BaseType == "Breach Ring"\n    ItemLevel >= 75'));
  assert.ok(built.filterText.includes('Rarity <= Magic\n    ItemLevel >= 84'));
  assert.ok(built.filterText.includes('"Stellar Amulet" "Gold Amulet"'));
  assert.ok(built.filterText.includes('"Siphoning Wand" "Attuned Wand"'));
  assert.ok(!built.filterText.includes('"Crude Bow"'));
  assert.ok(built.filterText.includes('PlayEffect Yellow\n    MinimapIcon 1 Yellow Square'));
  assert.ok(built.filterText.includes('Hide\n    Rarity <= Rare\n    ItemLevel < 75'));
  assert.ok(
    built.filterText.includes(
      'BaseType == "Uncut Skill Gem" "Uncut Support Gem" "Uncut Spirit Gem"\n    SetFontSize 38\n    SetTextColor 200 250 255 255\n    SetBorderColor 56 210 255 255\n    SetBackgroundColor 14 65 96 240\n    PlayEffect Cyan\n    MinimapIcon 1 Cyan Triangle'
    )
  );
  assert.ok(built.filterText.includes('BaseType "Uncut Skill Gem" "Uncut Support Gem" "Uncut Spirit Gem"\n    GemLevel == 20\n    SetFontSize 45'));
  assert.ok(built.filterText.includes('BaseType "Uncut Skill Gem"\n    GemLevel >= 15\n    SetFontSize 41'));
  assert.ok(built.filterText.includes('BaseType "Uncut Support Gem"\n    GemLevel >= 4\n    SetFontSize 41'));
  assert.ok(built.filterText.includes('BaseType "Uncut Skill Gem" "Uncut Support Gem" "Uncut Spirit Gem"\n    SetFontSize 38'));
  assert.ok(built.filterText.includes('Class == "Skill Gems" "Support Gems"\n    SetFontSize 38'));
  // Tier 5 and Tier 4 Rares remain protected (ilvl >= 75) even with autoLevelScaling = false
  assert.ok(built.filterText.includes('Rarity == Rare\n    UnidentifiedItemTier >= 5\n    ItemLevel >= 75'));
  assert.ok(built.filterText.includes('Rarity == Rare\n    UnidentifiedItemTier >= 4\n    ItemLevel >= 75'));
});

test('highlights currency and uniques >= 5 Ex brightly and does NOT highlight below 5 Ex', () => {
  const config = createDefaultConfig();
  const snap = createMockSnapshot();
  snap.items.push(
    {
      id: 'ninja:currency:exalted_orb',
      name: 'Exalted Orb',
      baseType: 'Exalted Orb',
      category: 'currency',
      rawCategory: 'Currency',
      itemKind: 'currency',
      exaltedValue: 1,
      divineValue: 1 / 160,
      chaosValue: 1 / 6.4,
      volume: 1000,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe.ninja'
    },
    {
      id: 'ninja:currency:vaal_orb',
      name: 'Vaal Orb',
      baseType: 'Vaal Orb',
      category: 'currency',
      rawCategory: 'Currency',
      itemKind: 'currency',
      exaltedValue: 1.6,
      divineValue: 0.01,
      chaosValue: 0.25,
      volume: 500,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe.ninja'
    },
    {
      id: 'ninja:currency:mid_ex',
      name: 'Regal Orb',
      baseType: 'Regal Orb',
      category: 'currency',
      rawCategory: 'Currency',
      itemKind: 'currency',
      exaltedValue: 6,
      divineValue: 6 / 160,
      chaosValue: 6 / 6.4,
      volume: 500,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe.ninja'
    },
    {
      id: 'scout:unique:good_cheap',
      name: "Ventor's Gamble",
      baseType: 'Gold Ring',
      category: 'uniques',
      rawCategory: 'accessory',
      itemKind: 'unique',
      exaltedValue: 3,
      divineValue: 0.02,
      chaosValue: 0.5,
      volume: null,
      change7d: null,
      sparkline: [],
      iconUrl: null,
      source: 'poe2scout'
    },
    {
      id: 'scout:unique:worth_5',
      name: 'Astramentis',
      baseType: 'Stellar Amulet',
      category: 'uniques',
      rawCategory: 'accessory',
      itemKind: 'unique',
      exaltedValue: 8,
      divineValue: 0.05,
      chaosValue: 1.25,
      volume: null,
      change7d: null,
      sparkline: [],
      iconUrl: null,
      source: 'poe2scout'
    }
  );

  const built = buildMarketFilter(config, snap);
  assert.equal(built.validationErrors.length, 0);

  const inspected = inspectActiveFilterHighlights(config, snap, 80);
  // Currency below 5 Ex -> NOT highlighted
  assert.equal(inspected.evaluations.get('ninja:currency:exalted_orb')?.isHighlighted, false);
  assert.equal(inspected.evaluations.get('ninja:currency:vaal_orb')?.isHighlighted, false);
  // Currency >= 5 Ex -> highlighted
  assert.equal(inspected.evaluations.get('ninja:currency:mid_ex')?.isHighlighted, true);
  // Unique below 5 Ex (even curated Ventor's Gamble) -> NOT highlighted
  assert.equal(inspected.evaluations.get('scout:unique:good_cheap')?.isHighlighted, false);
  // Unique >= 5 Ex -> highlighted
  assert.equal(inspected.evaluations.get('scout:unique:worth_5')?.isHighlighted, true);

  // Headhunter (Heavy Belt) & Mageblood (Utility Belt) Normal chance bases keep ultra-bright Red Star highlight
  assert.ok(
    built.filterText.includes(
      'Rarity == Normal\n    BaseType == "Heavy Belt" "Utility Belt"\n    SetFontSize 44\n    SetTextColor 255 255 255 255\n    SetBorderColor 255 220 0 255\n    SetBackgroundColor 225 0 25 255\n    PlayEffect Red\n    MinimapIcon 0 Red Star\n    PlayAlertSound 6 300'
    )
  );
  assert.ok(built.filterText.includes('BaseType "Essence of "\n    SetFontSize 36'));
  assert.ok(built.filterText.includes('PlayEffect Purple\n    MinimapIcon 2 Purple Hexagon'));
  assert.ok(built.filterText.includes('Rarity == Unique\n    Class == "Tablet"\n    SetFontSize 43'));
  assert.ok(built.filterText.includes('SetBackgroundColor 210 15 15 252\n    PlayEffect Red'));
  assert.ok(built.filterText.includes('Class == "Map Fragments"\n    SetFontSize 38'));
  assert.ok(built.filterText.includes('Rarity == Unique\n    Class == "Tablet"'));
});

test('changes Delirium drop color starting from 3 Exalted', () => {
  const config = createDefaultConfig();
  const snap = createMockSnapshot();
  snap.items.push(
    {
      id: 'ninja:delirium:low',
      name: 'Diluted Liquid Ire',
      baseType: 'Diluted Liquid Ire',
      category: 'delirium',
      rawCategory: 'Delirium',
      itemKind: 'currency',
      exaltedValue: 1.5,
      divineValue: 0.01,
      chaosValue: 0.23,
      volume: 100,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe.ninja'
    },
    {
      id: 'ninja:delirium:mid3',
      name: 'Liquid Paranoia',
      baseType: 'Liquid Paranoia',
      category: 'delirium',
      rawCategory: 'Delirium',
      itemKind: 'currency',
      exaltedValue: 3.5,
      divineValue: 0.02,
      chaosValue: 0.54,
      volume: 100,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe.ninja'
    },
    {
      id: 'ninja:breach:low',
      name: 'Flesh Catalyst',
      baseType: 'Flesh Catalyst',
      category: 'breach',
      rawCategory: 'Breach',
      itemKind: 'currency',
      exaltedValue: 1.5,
      divineValue: 0.01,
      chaosValue: 0.23,
      volume: 100,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe.ninja'
    },
    {
      id: 'ninja:breach:mid3',
      name: 'Tul Catalyst',
      baseType: 'Tul Catalyst',
      category: 'breach',
      rawCategory: 'Breach',
      itemKind: 'currency',
      exaltedValue: 3.5,
      divineValue: 0.02,
      chaosValue: 0.54,
      volume: 100,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe.ninja'
    }
  );
  const built = buildMarketFilter(config, snap);
  assert.equal(built.validationErrors.length, 0);
  // 3.5 Ex Delirium & Breach promote to B-Tier (Orange, size 41)
  assert.ok(built.filterText.includes('BaseType == "Liquid Paranoia" "Tul Catalyst"\n    SetFontSize 41'));
  // 1.5 Ex Delirium stays visible in Silver-Grey (size 36, PlayEffect Grey)
  assert.ok(built.filterText.includes('BaseType == "Diluted Liquid Ire"\n    SetFontSize 36'));
  assert.ok(built.filterText.includes('PlayEffect Grey\n    MinimapIcon 2 Grey Circle'));
  // 1.5 Ex Breach stays visible in Violet (size 36, PlayEffect Purple)
  assert.ok(built.filterText.includes('BaseType == "Flesh Catalyst"\n    SetFontSize 36'));
  assert.ok(built.filterText.includes('PlayEffect Purple\n    MinimapIcon 2 Purple Circle'));
  // Runes < 3 Ex stay visible in Blue-Indigo while >= 3 Ex promote to B-Tier
  const runeConfig = createDefaultConfig();
  const runeSnap = createMockSnapshot();
  runeSnap.items.push(
    {
      id: 'ninja:rune:low',
      name: 'Desert Rune',
      baseType: 'Desert Rune',
      category: 'runes',
      rawCategory: 'Runes',
      itemKind: 'currency',
      exaltedValue: 1,
      divineValue: 0.005,
      chaosValue: 0.15,
      volume: 100,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe.ninja'
    },
    {
      id: 'ninja:rune:mid3',
      name: 'Storm Rune',
      baseType: 'Storm Rune',
      category: 'runes',
      rawCategory: 'Runes',
      itemKind: 'currency',
      exaltedValue: 3.5,
      divineValue: 0.02,
      chaosValue: 0.54,
      volume: 100,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe.ninja'
    }
  );
  const runeBuilt = buildMarketFilter(runeConfig, runeSnap);
  assert.ok(runeBuilt.filterText.includes('BaseType == "Storm Rune"\n    SetFontSize 41'));
  assert.ok(runeBuilt.filterText.includes('BaseType == "Desert Rune"\n    SetFontSize 36'));
  assert.ok(runeBuilt.filterText.includes('PlayEffect Blue\n    MinimapIcon 2 Blue Circle'));
});

test('highlights Magic and Rare good-base rings ilvl 75+ in Dark Blue before good-base Rare jewellery', () => {
  const config = createDefaultConfig();
  const snap = createMockSnapshot();
  const built = buildMarketFilter(config, snap);
  assert.equal(built.validationErrors.length, 0);

  const ringBlock = 'Rarity >= Magic\n    Rarity <= Rare\n    ItemLevel >= 75\n    BaseType == "Breach Ring" "Refined Breach Ring"';
  const darkBlueBg = 'SetBackgroundColor 10 28 95 245';
  const rareJewelleryBlock = 'Rarity == Rare\n    ItemLevel >= 75\n    BaseType == "Stellar Amulet"';

  assert.ok(built.filterText.includes(ringBlock));
  assert.ok(built.filterText.includes(darkBlueBg));
  assert.ok(built.filterText.indexOf(ringBlock) < built.filterText.indexOf(rareJewelleryBlock));
});

test('every non-Gold Show block includes a PlayAlertSound', () => {
  const config = createDefaultConfig();
  config.filter.itemRules = {
    'currency::exalted orb': {
      key: 'currency::exalted orb',
      name: 'Exalted Orb',
      baseType: 'Exalted Orb',
      kind: 'currency',
      visibility: 'show',
      customStyle: { fontSize: 42, backgroundColor: [38, 115, 215, 250] }
    }
  };
  const snap = createMockSnapshot();
  const built = buildMarketFilter(config, snap);
  assert.equal(built.validationErrors.length, 0);

  const blocks = built.filterText.split(/\n(?=Show\b|Hide\b)/);
  const missingSound = blocks.filter(
    (b) => b.startsWith('Show') && !b.includes('BaseType == "Gold"') && !b.includes('PlayAlertSound')
  );
  assert.deepEqual(missingSound, []);
});

test('highlights 10-trial Inscribed Ultimatum and 4-trial Djinn Barya at ItemLevel >= 75', () => {
  const config = createDefaultConfig();
  const snap = createMockSnapshot();
  const built = buildMarketFilter(config, snap);
  assert.equal(built.validationErrors.length, 0);

  assert.ok(built.filterText.includes('BaseType "Inscribed Ultimatum"\n    ItemLevel >= 75\n    SetFontSize 43'));
  assert.ok(built.filterText.includes('BaseType "Djinn Barya"\n    ItemLevel >= 75\n    SetFontSize 43'));
});

test('shows only good-base Rare gear ilvl 75+ and hides other Rares and Scroll of Wisdom', () => {
  const config = createDefaultConfig();
  const snap = createMockSnapshot();
  const built = buildMarketFilter(config, snap);
  assert.equal(built.validationErrors.length, 0);

  assert.ok(built.filterText.includes('"Strife Pick"'));
  assert.ok(!built.filterText.includes('Show\n    Rarity == Rare\n    ItemLevel >= 75\n    SetFontSize 38'));
  assert.ok(built.filterText.includes('Hide\n    Rarity <= Rare'));
  assert.ok(!built.filterText.includes('Hide\n    Rarity <= Rare\n    SetFontSize'));
  assert.ok(built.filterText.includes('Hide\n    BaseType == "Scroll of Wisdom"'));
});

test('highlights Life and Mana Flasks at ItemLevel >= 75 before fallback hide rules', () => {
  const config = createDefaultConfig();
  const snap = createMockSnapshot();
  const built = buildMarketFilter(config, snap);
  assert.equal(built.validationErrors.length, 0);

  const flaskBlock = 'Show\n    Rarity <= Magic\n    Class == "Life Flasks" "Mana Flasks"\n    ItemLevel >= 75';
  const hideBelow75 = 'Hide\n    Rarity <= Rare\n    ItemLevel < 75';
  assert.ok(built.filterText.includes(flaskBlock));
  assert.ok(built.filterText.indexOf(flaskBlock) < built.filterText.indexOf(hideBelow75));
});

test('inspects active filter highlights accurately for market items and static rules', () => {
  const config = createDefaultConfig();
  const snap = createMockSnapshot();
  snap.items.push({
    id: 'test:wisdom',
    name: 'Scroll of Wisdom',
    baseType: 'Scroll of Wisdom',
    category: 'currency',
    rawCategory: 'Currency',
    itemKind: 'currency',
    exaltedValue: 0.01,
    divineValue: 0.0001,
    chaosValue: 0.001,
    volume: 1000,
    change7d: 0,
    sparkline: [],
    iconUrl: null,
    source: 'poe.ninja'
  });

  const inspected = inspectActiveFilterHighlights(config, snap, 80);
  const divine = inspected.evaluations.get('ninja:currency:divine');
  const wisdom = inspected.evaluations.get('test:wisdom');

  assert.ok(divine);
  assert.equal(divine.action, 'Show');
  assert.equal(divine.isHighlighted, true);
  assert.equal(divine.style.playEffect, 'Red');

  assert.ok(wisdom);
  assert.equal(wisdom.action, 'Hide');
  assert.equal(wisdom.isHighlighted, false);

  assert.ok(inspected.highlightedCount >= 1);
  assert.ok(inspected.staticRules.length > 0);
  assert.ok(
    inspected.staticRules.some(
      (r) =>
        r.conditions.some((c) => c.includes('Inscribed Ultimatum')) ||
        r.comment.toLowerCase().includes('ultimatum')
    )
  );
});

test('applies custom gearRules and baseLists overrides to generated filter', () => {
  const config = createDefaultConfig();
  config.filter.gearRules = {
    ...config.filter.gearRules!,
    minGearItemLevel: 81,
    hideBelowItemLevel: true,
    minRareItemLevel: 80,
    minRareTierHighlight: 3,
    showFlasks: false,
    minTrialIlvl: 79,
    minQualityPercent: 18,
    minQualityIlvl: 78,
    chanceBeltBases: ['Heavy Belt', 'Fine Belt']
  };
  config.filter.baseLists = {
    rings: { added: ['Custom Test Ring'], removed: ['Ruby Ring'] }
  };

  const snap = createMockSnapshot();
  const built = buildMarketFilter(config, snap);
  assert.equal(built.validationErrors.length, 0);

  assert.ok(built.filterText.includes('ItemLevel < 81'));
  assert.ok(built.filterText.includes('UnidentifiedItemTier >= 3'));
  assert.ok(built.filterText.includes('ItemLevel >= 80'));
  assert.ok(built.filterText.includes('Quality >= 18'));
  assert.ok(built.filterText.includes('ItemLevel >= 78'));
  assert.ok(built.filterText.includes('BaseType "Inscribed Ultimatum"\n    ItemLevel >= 79'));
  assert.ok(built.filterText.includes('BaseType == "Heavy Belt" "Fine Belt"'));
  assert.ok(built.filterText.includes('Hide\n    Rarity <= Magic\n    Class == "Life Flasks" "Mana Flasks"'));
  assert.ok(!built.filterText.includes('Show\n    Rarity <= Magic\n    Class == "Life Flasks" "Mana Flasks"'));
  assert.ok(built.filterText.includes('"Custom Test Ring"'));
  assert.ok(!built.filterText.includes('"Ruby Ring"'));
});

test('highlights Gold piles in White starting from 200 coins', () => {
  const config = createDefaultConfig();
  const snap = createMockSnapshot();
  const built = buildMarketFilter(config, snap);
  assert.equal(built.validationErrors.length, 0);

  assert.ok(
    built.filterText.includes(
      'BaseType == "Gold"\n    StackSize >= 200\n    SetFontSize 36\n    SetTextColor 255 255 255 255\n    SetBorderColor 240 244 250 255\n    SetBackgroundColor 36 38 44 232\n    PlayEffect White\n    MinimapIcon 2 White Circle'
    )
  );
  assert.ok(!built.filterText.includes('StackSize < 1000\n    AreaLevel >= 79'));
  assert.ok(built.filterText.includes('StackSize < 200\n    AreaLevel >= 79'));
});

test('hides uniques below 5 Ex when hideUniquesBelowHighlight is enabled and supports flexible item rule levels/icons/sounds', () => {
  const config = createDefaultConfig();
  config.filter.hideUniquesBelowHighlight = true;
  config.filter.itemRules = {
    'base:Test Gem Base': {
      key: 'base:Test Gem Base',
      name: 'Test Gem Base',
      baseType: 'Test Gem Base',
      kind: 'other',
      visibility: 'show',
      minItemLevel: 78,
      maxAreaLevel: 82,
      minStackSize: 3,
      customStyle: {
        fontSize: 43,
        textColor: [255, 255, 255, 255],
        borderColor: [0, 255, 200, 255],
        backgroundColor: [10, 60, 60, 240],
        playEffect: 'Cyan',
        minimapIcon: { size: 0, color: 'Cyan', shape: 'Star' },
        alertSound: { id: 6, volume: 280 }
      }
    }
  };
  const snap = createMockSnapshot();
  snap.items.push({
    id: 'scout:unique:cheap_hide',
    name: 'Trash Unique',
    baseType: 'Rusty Hatchet',
    category: 'uniques',
    rawCategory: 'weapon',
    itemKind: 'unique',
    exaltedValue: 1,
    divineValue: 0.005,
    chaosValue: 0.15,
    volume: 10,
    change7d: 0,
    sparkline: [],
    iconUrl: null,
    source: 'poe2scout'
  });

  const built = buildMarketFilter(config, snap);
  assert.equal(built.validationErrors.length, 0);

  // Cheap unique & fallback must be hidden
  assert.ok(built.filterText.includes('Hide\n    Rarity == Unique\n    BaseType == "Rusty Hatchet"'));
  assert.ok(built.filterText.includes('Hide\n    Rarity == Unique'));
  assert.ok(!built.filterText.includes('Hide\n    Rarity == Unique\n    SetFontSize'));

  // Flexible custom item rule emits ItemLevel, AreaLevel, StackSize, MinimapIcon, PlayAlertSound
  assert.ok(
    built.filterText.includes(
      'BaseType == "Test Gem Base"\n    ItemLevel >= 78\n    AreaLevel <= 82\n    StackSize >= 3\n    SetFontSize 43\n    SetTextColor 255 255 255 255\n    SetBorderColor 0 255 200 255\n    SetBackgroundColor 10 60 60 240\n    PlayEffect Cyan\n    MinimapIcon 0 Cyan Star\n    PlayAlertSound 6 280'
    )
  );
});

test('respects minPrice on custom item preset rules', () => {
  const config = createDefaultConfig();
  config.filter.itemRules = {
    'base:Cheap Currency': {
      key: 'base:Cheap Currency',
      name: 'Cheap Currency',
      baseType: 'Cheap Currency',
      kind: 'currency',
      visibility: 'show',
      tierOverride: 'A',
      minPrice: { value: 10, unit: 'exalted' },
      customStyle: { fontSize: 43, playEffect: 'Red' }
    },
    'base:Expensive Currency': {
      key: 'base:Expensive Currency',
      name: 'Expensive Currency',
      baseType: 'Expensive Currency',
      kind: 'currency',
      visibility: 'show',
      tierOverride: 'A',
      minPrice: { value: 10, unit: 'exalted' },
      customStyle: { fontSize: 43, playEffect: 'Red' }
    }
  };
  const snap = createMockSnapshot();
  snap.items.push(
    {
      id: 'test:cheap_curr',
      name: 'Cheap Currency',
      baseType: 'Cheap Currency',
      category: 'currency',
      rawCategory: 'Currency',
      itemKind: 'currency',
      exaltedValue: 3,
      divineValue: 3 / 160,
      chaosValue: 3 / 6.4,
      volume: 100,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe.ninja'
    },
    {
      id: 'test:exp_curr',
      name: 'Expensive Currency',
      baseType: 'Expensive Currency',
      category: 'currency',
      rawCategory: 'Currency',
      itemKind: 'currency',
      exaltedValue: 15,
      divineValue: 15 / 160,
      chaosValue: 15 / 6.4,
      volume: 100,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe.ninja'
    }
  );

  const inspected = inspectActiveFilterHighlights(config, snap, 80);
  assert.equal(inspected.evaluations.get('test:cheap_curr')?.isHighlighted, false);
  assert.equal(inspected.evaluations.get('test:exp_curr')?.isHighlighted, true);
  assert.equal(inspected.evaluations.get('test:exp_curr')?.style.playEffect, 'Red');
});

test('explicit base unique hide rule hides entire shared BaseType including expensive siblings', () => {
  const config = createDefaultConfig();
  config.filter.itemRules = {
    'base:Solar Amulet': {
      key: 'base:Solar Amulet',
      name: 'Solar Amulet (whole base)',
      baseType: 'Solar Amulet',
      kind: 'unique',
      rarity: 'Unique',
      visibility: 'hide'
    },
    'unique:Fireflower': {
      key: 'unique:Fireflower',
      name: 'Fireflower',
      baseType: 'Solar Amulet',
      kind: 'unique',
      visibility: 'auto'
    }
  };
  const snap = createMockSnapshot();
  snap.items.push(
    {
      id: 'test:fireflower',
      name: 'Fireflower',
      baseType: 'Solar Amulet',
      category: 'uniques',
      rawCategory: 'accessory',
      itemKind: 'unique',
      exaltedValue: 42,
      divineValue: 0.25,
      chaosValue: 6.5,
      volume: 100,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe2scout'
    },
    {
      id: 'test:beacon',
      name: 'Beacon of Azis',
      baseType: 'Solar Amulet',
      category: 'uniques',
      rawCategory: 'accessory',
      itemKind: 'unique',
      exaltedValue: 1,
      divineValue: 0.006,
      chaosValue: 0.15,
      volume: 100,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe2scout'
    }
  );

  const built = buildMarketFilter(config, snap);
  assert.equal(built.validationErrors.length, 0);
  assert.ok(built.filterText.includes('Hide\n    Rarity == Unique\n    BaseType == "Solar Amulet"'));
});

test('hiding one unique on a shared BaseType keeps other visible uniques protected until all or base are hidden', () => {
  const config = createDefaultConfig();
  config.filter.itemRules = {
    'unique:Beacon of Azis': {
      key: 'unique:Beacon of Azis',
      name: 'Beacon of Azis',
      baseType: 'Solar Amulet',
      kind: 'unique',
      visibility: 'hide'
    }
  };
  const snap = createMockSnapshot();
  snap.items.push(
    {
      id: 'test:fireflower',
      name: 'Fireflower',
      baseType: 'Solar Amulet',
      category: 'uniques',
      rawCategory: 'accessory',
      itemKind: 'unique',
      exaltedValue: 42,
      divineValue: 0.25,
      chaosValue: 6.5,
      volume: 100,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe2scout'
    },
    {
      id: 'test:beacon',
      name: 'Beacon of Azis',
      baseType: 'Solar Amulet',
      category: 'uniques',
      rawCategory: 'accessory',
      itemKind: 'unique',
      exaltedValue: 1,
      divineValue: 0.006,
      chaosValue: 0.15,
      volume: 100,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe2scout'
    }
  );

  // Only Beacon of Azis is hidden -> Fireflower (42 Ex) keeps Solar Amulet visible!
  const partialInspected = inspectActiveFilterHighlights(config, snap, 80);
  assert.equal(partialInspected.evaluations.get('test:fireflower')?.action, 'Show');
  assert.equal(partialInspected.evaluations.get('test:fireflower')?.isHighlighted, true);
  assert.equal(partialInspected.evaluations.get('test:beacon')?.action, 'Show');

  // Hiding ALL uniques on the shared base hides Solar Amulet
  config.filter.itemRules['unique:Fireflower'] = {
    key: 'unique:Fireflower',
    name: 'Fireflower',
    baseType: 'Solar Amulet',
    kind: 'unique',
    visibility: 'hide'
  };
  const allHiddenInspected = inspectActiveFilterHighlights(config, snap, 80);
  assert.equal(allHiddenInspected.evaluations.get('test:fireflower')?.action, 'Hide');
  assert.equal(allHiddenInspected.evaluations.get('test:beacon')?.action, 'Hide');
});

test('supports minQuality and minSockets on custom item rules and formats date-time stamps', () => {
  const config = createDefaultConfig();
  config.filter.itemRules = {
    'base:Warmonger Bow': {
      key: 'base:Warmonger Bow',
      name: 'Warmonger Bow',
      baseType: 'Warmonger Bow',
      kind: 'other',
      rarity: 'Normal',
      visibility: 'show',
      minItemLevel: 79,
      minQuality: 9,
      minSockets: 2,
      customStyle: {
        fontSize: 42,
        textColor: [255, 255, 255, 255],
        borderColor: [255, 190, 60, 255],
        backgroundColor: [30, 35, 50, 240],
        playEffect: 'Yellow',
        minimapIcon: { size: 1, color: 'Yellow', shape: 'Star' },
        alertSound: { id: 2, volume: 220 }
      }
    }
  };
  const snap = createMockSnapshot();
  const built = buildMarketFilter(config, snap);
  assert.equal(built.validationErrors.length, 0);
  assert.ok(
    built.filterText.includes(
      'Show\n    Rarity == Normal\n    BaseType == "Warmonger Bow"\n    ItemLevel >= 79\n    Quality >= 9\n    Sockets >= 2\n    SetFontSize 42'
    )
  );

  const stamp = formatLocalDateTimeStamp(new Date(2026, 11, 26, 23, 49));
  assert.equal(stamp, '2026-12-26_23-49');
});

test('generateAndWriteFilter respects appendDateTime toggle', async () => {
  const prevCwd = process.cwd();
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'poe2-filter-test-'));
  try {
    process.chdir(tmpDir);
    const snap = createMockSnapshot();

    const noDateConfig = createDefaultConfig();
    noDateConfig.filter.filterName = 'MyCustomFilter';
    noDateConfig.filter.outputDirectory = tmpDir;
    noDateConfig.filter.appendDateTime = false;
    const noDateRes = await generateAndWriteFilter(noDateConfig, snap);
    assert.ok(noDateRes.writtenPaths.every((p) => path.basename(p) === 'MyCustomFilter.filter'));

    const withDateConfig = createDefaultConfig();
    withDateConfig.filter.filterName = 'MyCustomFilter';
    withDateConfig.filter.outputDirectory = tmpDir;
    withDateConfig.filter.appendDateTime = true;
    const withDateRes = await generateAndWriteFilter(withDateConfig, snap);
    assert.ok(
      withDateRes.writtenPaths.every((p) =>
        /^MyCustomFilter_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}\.filter$/.test(path.basename(p))
      )
    );
  } finally {
    process.chdir(prevCwd);
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('most expensive unique customStyle wins on shared BaseType and rarity Any base rule also emits for non-uniques', () => {
  const config = createDefaultConfig();
  config.filter.itemRules = {
    'unique:Immaculate Adherence': {
      key: 'unique:Immaculate Adherence',
      name: 'Immaculate Adherence',
      baseType: 'Solar Amulet',
      kind: 'unique',
      visibility: 'show',
      customStyle: {
        textColor: [255, 255, 255, 255],
        borderColor: [255, 0, 0, 255],
        backgroundColor: [180, 0, 0, 255],
        fontSize: 42,
        playEffect: 'Red'
      }
    },
    'unique:Beacon of Azis': {
      key: 'unique:Beacon of Azis',
      name: 'Beacon of Azis',
      baseType: 'Solar Amulet',
      kind: 'unique',
      visibility: 'show',
      customStyle: {
        textColor: [0, 0, 0, 255],
        borderColor: [0, 255, 0, 255],
        backgroundColor: [0, 120, 0, 255],
        fontSize: 34,
        playEffect: 'Green'
      }
    },
    'base:Heavy Belt': {
      key: 'base:Heavy Belt',
      name: 'Heavy Belt',
      baseType: 'Heavy Belt',
      kind: 'other',
      rarity: 'Any',
      visibility: 'show',
      customStyle: {
        textColor: [220, 250, 255, 255],
        borderColor: [0, 225, 255, 255],
        backgroundColor: [14, 70, 105, 245],
        fontSize: 39,
        playEffect: 'Cyan'
      }
    }
  };

  const snap = createMockSnapshot();
  snap.items.push(
    {
      id: 'test:adherence',
      name: 'Immaculate Adherence',
      baseType: 'Solar Amulet',
      category: 'uniques',
      rawCategory: 'accessory',
      itemKind: 'unique',
      exaltedValue: 6,
      divineValue: 6 / 160,
      chaosValue: 1,
      volume: 100,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe2scout'
    },
    {
      id: 'test:beacon2',
      name: 'Beacon of Azis',
      baseType: 'Solar Amulet',
      category: 'uniques',
      rawCategory: 'accessory',
      itemKind: 'unique',
      exaltedValue: 1,
      divineValue: 1 / 160,
      chaosValue: 0.2,
      volume: 500,
      change7d: 0,
      sparkline: [],
      iconUrl: null,
      source: 'poe2scout'
    }
  );

  const built = buildMarketFilter(config, snap);
  const solarBlock = built.filterText.match(/# Custom Unique Base: Solar Amulet[^\n]*\r?\n([\s\S]*?)\r?\n\r?\n/);
  assert.ok(solarBlock, 'Expected Custom Unique Base: Solar Amulet block');
  assert.match(solarBlock[1], /PlayEffect Red/);
  assert.doesNotMatch(solarBlock[1], /PlayEffect Green/);
  assert.match(built.filterText, /Manual Rule: Heavy Belt/);
});

test('per-slot ItemLevel and rarity rules filter exact slots while protecting uniques and chance belts', () => {
  const config = createDefaultConfig();
  config.filter.gearRules = {
    ...config.filter.gearRules!,
    showChanceBases: true,
    chanceBeltBases: ['Heavy Belt', 'Utility Belt'],
    slotRules: {
      rings: {
        enabled: true,
        minItemLevel: 81,
        rarity: 'magic_rare',
        onlyGoodBases: true
      },
      belts: {
        enabled: false,
        minItemLevel: 80,
        rarity: 'all',
        onlyGoodBases: false
      }
    }
  };

  const built = buildMarketFilter(config, createMockSnapshot());
  assert.deepEqual(built.validationErrors, []);
  const hideRingsIdx = built.filterText.indexOf('# Slot Rule: Hide Rings below ilvl 81');
  const qualityIdx = built.filterText.indexOf('# Quality ');
  const socketsIdx = built.filterText.indexOf('# Exceptional 3-Socket');
  assert.ok(hideRingsIdx > -1, 'Expected strict Hide Rings below ilvl 81 rule');
  assert.ok(hideRingsIdx < qualityIdx, 'Slot Hide cutoff must run BEFORE Quality rules');
  assert.ok(hideRingsIdx < socketsIdx, 'Slot Hide cutoff must run BEFORE Socket rules');
  assert.match(built.filterText, /Slot Rule: Show Rings \(Rare, Good bases, ilvl >= 81\)/);
  assert.match(built.filterText, /Slot Rule: Show Rings \(Magic, Good bases, ilvl >= 81\)/);
  assert.match(built.filterText, /Slot Rule: Hide non-top Rings/);
  assert.match(built.filterText, /Rarity <= Rare\s+Class == "Rings"/);
  assert.match(built.filterText, /Chance Belt Protection \(Headhunter \/ Mageblood\)/);
  assert.match(built.filterText, /Slot Rule: Hide Belts \(non-unique\)/);
});

test('custom editable gearTiers emit ordered UnidentifiedItemTier rules with custom styles', () => {
  const config = createDefaultConfig();
  config.filter.gearTiers = [
    {
      id: 'T5',
      label: 'T5 Custom Purple',
      minUnidentifiedTier: 5,
      minItemLevel: 80,
      action: 'Show',
      onlyGoodBases: false,
      fontSize: 44,
      textColor: [255, 255, 255, 255],
      borderColor: [192, 132, 252, 255],
      backgroundColor: [88, 28, 135, 255],
      playEffect: 'Purple',
      minimapIcon: { size: 0, color: 'Purple', shape: 'Star' },
      alertSound: { id: 1, volume: 300 }
    },
    {
      id: 'T2',
      label: 'T2 Hidden',
      minUnidentifiedTier: 2,
      minItemLevel: 65,
      action: 'Hide',
      onlyGoodBases: true,
      fontSize: 30,
      textColor: [150, 150, 150, 180],
      borderColor: [80, 80, 80, 120],
      backgroundColor: [16, 16, 18, 180],
      playEffect: '',
      minimapIcon: null,
      alertSound: null
    }
  ];

  const built = buildMarketFilter(config, createMockSnapshot());
  assert.deepEqual(built.validationErrors, []);
  const t5Idx = built.filterText.indexOf('# Gear Tier T5: T5 Custom Purple (ilvl 80+)');
  const t2Idx = built.filterText.indexOf('# Gear Tier T2: T2 Hidden');
  assert.ok(t5Idx > -1, 'Expected Gear Tier T5 block');
  assert.ok(t2Idx > t5Idx, 'Gear Tier T5 must appear before Gear Tier T2');
  const t5Block = built.filterText.slice(t5Idx, t5Idx + 350);
  assert.match(t5Block, /UnidentifiedItemTier >= 5/);
  assert.match(t5Block, /ItemLevel >= 80/);
  assert.match(t5Block, /PlayEffect Purple/);
  assert.match(built.filterText.slice(t2Idx, t2Idx + 120), /Hide/);
});

test('strict selected-only mode highlights ONLY selected bases and hides all other gear and jewellery', () => {
  const config = createDefaultConfig();
  config.filter.strictness = 'soft';
  config.filter.useTierListMode = true;
  config.filter.tierListStyles = {
    chanceBases: {
      favourite: {
        hidden: false,
        customStyle: { fontSize: 42, playEffect: 'Orange' }
      }
    },
    gearBases: {
      master: { hidden: false, customStyle: { fontSize: 40 } },
      elite: { hidden: false, customStyle: { fontSize: 38 } },
      expert: { hidden: false, customStyle: { fontSize: 36 } },
      advanced: { hidden: false, customStyle: { fontSize: 34 } },
      basic: { hidden: false, customStyle: { fontSize: 32 } }
    },
    jewelleryBases: {
      excellent: { hidden: false, customStyle: { fontSize: 40 }, minItemLevel: 80 },
      good: { hidden: false, customStyle: { fontSize: 38 }, minItemLevel: 75 },
      special: { hidden: false, customStyle: { fontSize: 36 }, minItemLevel: 65 }
    },
    items: {
      S: { hidden: false, customStyle: { fontSize: 45 } },
      A: { hidden: false, customStyle: { fontSize: 42 } }
    }
  };
  config.filter.gearTiers = [
    {
      id: 'T5',
      label: 'T5 Hidden',
      minUnidentifiedTier: 5,
      minItemLevel: 81,
      action: 'Hide',
      onlyGoodBases: false,
      fontSize: 43,
      textColor: [255, 250, 120, 255],
      borderColor: [255, 235, 40, 255],
      backgroundColor: [135, 110, 10, 250],
      playEffect: 'Yellow',
      minimapIcon: null,
      alertSound: null
    }
  ];
  config.filter.gearRules = {
    ...config.filter.gearRules!,
    onlySelectedGearTiers: true,
    showMagicRareRings: true,
    showChanceBases: true,
    showAllNormal: true,
    showAllMagic: true,
    showAllRares: true,
    minQualityPercent: 1,
    minQualityIlvl: 75,
    slotRules: {
      rings: { enabled: true, minItemLevel: 80, rarity: 'all', onlyGoodBases: false }
    },
    selectedNormalBases: ['Warbow', 'Abyssal Cuirass', 'Utility Belt', 'Heavy Belt', 'Solar Amulet'],
    normalBaseHighlight: {
      enabled: true,
      minItemLevel: 79,
      customStyle: {
        fontSize: 38,
        textColor: [242, 244, 248, 255],
        borderColor: [255, 215, 75, 255],
        backgroundColor: [30, 36, 48, 242],
        playEffect: 'White Temp'
      }
    },
    magicBaseHighlight: {
      enabled: true,
      minItemLevel: 80,
      customStyle: {
        fontSize: 38,
        textColor: [136, 170, 255, 255],
        borderColor: [90, 170, 255, 255],
        backgroundColor: [16, 30, 68, 242],
        playEffect: 'Blue Temp'
      }
    }
  };

  const built = buildMarketFilter(config, createMockSnapshot());
  assert.deepEqual(built.validationErrors, []);

  // Selected Normal & Magic bases are emitted with exact ilvl thresholds
  assert.match(built.filterText, /Items Tab: Selected Normal Base \[ilvl 79\+\]\r?\nShow\r?\n    Rarity == Normal\r?\n    ItemLevel >= 79\r?\n    BaseType == "Warbow" "Abyssal Cuirass" "Utility Belt" "Heavy Belt" "Solar Amulet"/);
  assert.match(built.filterText, /Items Tab: Selected Magic Base \[ilvl 80\+\]\r?\nShow\r?\n    Rarity == Magic\r?\n    ItemLevel >= 80\r?\n    BaseType == "Warbow" "Abyssal Cuirass" "Utility Belt" "Heavy Belt" "Solar Amulet"/);

  // Zero unselected gear/jewellery/socket/quality/chance/crafting/soft-fallback leaks
  assert.doesNotMatch(built.filterText, /Tier List: Jewellery Bases/);
  assert.doesNotMatch(built.filterText, /Tier List: Gear Bases/);
  assert.doesNotMatch(built.filterText, /Tier List: Chance Bases \[Favourite\]/);
  assert.doesNotMatch(built.filterText, /Tier List: Items \[S-Tier Exceptional/);
  assert.doesNotMatch(built.filterText, /Tier List: Items \[A-Tier /);
  assert.doesNotMatch(built.filterText, /Slot Rule: Show Rings/);
  assert.doesNotMatch(built.filterText, /Good-Base Rings \(Magic & Rare/);
  assert.doesNotMatch(built.filterText, /Good-Base Endgame Rares/);
  assert.doesNotMatch(built.filterText, /Good Normal \(White\) Bases/);
  assert.doesNotMatch(built.filterText, /Good Magic \(Blue\) Bases/);
  assert.doesNotMatch(built.filterText, /Good Jewellery Bases ilvl/);
  assert.doesNotMatch(built.filterText, /Good Weapon & Armour Bases ilvl/);
  assert.doesNotMatch(built.filterText, /Top Endgame Good Crafting Bases/);
  assert.doesNotMatch(built.filterText, /Chance Bases: Headhunter/);
  assert.doesNotMatch(built.filterText, /Fallback Show \(Soft strictness/);
  assert.doesNotMatch(built.filterText, /Safety Fallback: New \/ Unlisted Gear Bases/);

  // Strict Hide covers Amulets, Rings, Belts AND Weapons/Armour
  const strictHideIdx = built.filterText.indexOf('# Only Selected Gear Tiers: Hide All Unselected Gear & Jewellery');
  const selectedNormalIdx = built.filterText.indexOf('# Items Tab: Selected Normal Base');
  assert.ok(strictHideIdx > selectedNormalIdx, 'Strict hide must follow selected base rules');
  const strictHideBlock = built.filterText.slice(strictHideIdx, strictHideIdx + 400);
  assert.match(strictHideBlock, /"Amulets" "Rings" "Belts"/);

  // New/unlisted currency safety fallback stays BEFORE the final Hide Rarity <= Rare
  const newCurrIdx = built.filterText.indexOf('# Safety Fallback: New / Unlisted Currency');
  const finalHideIdx = built.filterText.indexOf('# Strict Selected Mode: Hide all remaining non-unique gear & jewellery');
  assert.ok(newCurrIdx > -1 && finalHideIdx > newCurrIdx, 'New currency fallback must precede final Hide');
});

test('supports independent Life (HP) and Mana (MP) flask toggles in both normal and strict modes', () => {
  const baseConfig = createDefaultConfig();
  baseConfig.filter.useTierListMode = true;
  baseConfig.filter.tierListStyles = {
    items: { E: { hidden: false, customStyle: { fontSize: 30 } } }
  };

  // Only Life Flasks ON, Mana Flasks OFF (strict mode)
  const lifeOnly = createDefaultConfig();
  lifeOnly.filter.useTierListMode = true;
  lifeOnly.filter.tierListStyles = baseConfig.filter.tierListStyles;
  lifeOnly.filter.gearRules = {
    ...lifeOnly.filter.gearRules!,
    onlySelectedGearTiers: true,
    showFlasks: true,
    showLifeFlasks: true,
    showManaFlasks: false,
    minFlaskIlvl: 80
  };
  const lifeBuilt = buildMarketFilter(lifeOnly, createMockSnapshot());
  assert.deepEqual(lifeBuilt.validationErrors, []);
  assert.match(lifeBuilt.filterText, /Show\r?\n    Rarity <= Magic\r?\n    Class == "Life Flasks"\r?\n    ItemLevel >= 80/);
  assert.match(lifeBuilt.filterText, /Hide\r?\n    Rarity <= Magic\r?\n    Class == "Mana Flasks"/);
  assert.doesNotMatch(lifeBuilt.filterText, /Class == "Life Flasks" "Mana Flasks"\r?\n    Quality >= 1/);
  assert.match(lifeBuilt.filterText, /Class == "Life Flasks"\r?\n    Quality >= 1/);

  // Only Mana Flasks ON, Life Flasks OFF (normal mode)
  const manaOnly = createDefaultConfig();
  manaOnly.filter.useTierListMode = true;
  manaOnly.filter.tierListStyles = baseConfig.filter.tierListStyles;
  manaOnly.filter.gearRules = {
    ...manaOnly.filter.gearRules!,
    onlySelectedGearTiers: false,
    showFlasks: true,
    showLifeFlasks: false,
    showManaFlasks: true,
    minFlaskIlvl: 78
  };
  const manaBuilt = buildMarketFilter(manaOnly, createMockSnapshot());
  assert.deepEqual(manaBuilt.validationErrors, []);
  assert.match(manaBuilt.filterText, /Show\r?\n    Rarity <= Magic\r?\n    Class == "Mana Flasks"\r?\n    ItemLevel >= 78/);
  assert.match(manaBuilt.filterText, /Hide\r?\n    Rarity <= Magic\r?\n    Class == "Life Flasks"/);
  assert.match(manaBuilt.filterText, /Class == "Mana Flasks"\r?\n    Quality >= 1/);

  // Both OFF -> no Quality flask leak in E-Tier either
  const bothOff = createDefaultConfig();
  bothOff.filter.useTierListMode = true;
  bothOff.filter.tierListStyles = baseConfig.filter.tierListStyles;
  bothOff.filter.gearRules = {
    ...bothOff.filter.gearRules!,
    showFlasks: false,
    showLifeFlasks: false,
    showManaFlasks: false
  };
  const offBuilt = buildMarketFilter(bothOff, createMockSnapshot());
  assert.deepEqual(offBuilt.validationErrors, []);
  assert.match(offBuilt.filterText, /Hide\r?\n    Rarity <= Magic\r?\n    Class == "Life Flasks" "Mana Flasks"/);
  assert.doesNotMatch(offBuilt.filterText, /E-Tier Quality Flasks/);
});

test('supports dedicated crafting highlight and independent onlySelectedBases toggles for Normal/Magic/Tiers', () => {
  const snap = createMockSnapshot();

  // Case 1: craftingHighlight OFF completely suppresses legacy green BaseDefencePercentile rule even in normal mode
  const craftOff = createDefaultConfig();
  craftOff.filter.useTierListMode = true;
  craftOff.filter.gearRules = {
    ...craftOff.filter.gearRules!,
    onlySelectedGearTiers: false,
    craftingHighlight: {
      enabled: false,
      minItemLevel: 81,
      minDefencePercentile: 90,
      onlySelectedBases: false,
      customStyle: { backgroundColor: [18, 82, 46, 248] }
    }
  };
  const craftOffBuilt = buildMarketFilter(craftOff, snap);
  assert.deepEqual(craftOffBuilt.validationErrors, []);
  assert.doesNotMatch(craftOffBuilt.filterText, /BaseDefencePercentile >=/);

  // Case 2: craftingHighlight ON with custom style + onlySelectedBases=true,
  // Normal/Magic independent (onlySelectedBases=false), and T5 scoped to selectedNormalBases only
  const customCfg = createDefaultConfig();
  customCfg.filter.useTierListMode = true;
  customCfg.filter.gearTiers = [
    {
      id: 'T5',
      label: 'T5 Selected',
      minUnidentifiedTier: 5,
      minItemLevel: 82,
      action: 'Show',
      onlyGoodBases: false,
      onlySelectedBases: true,
      fontSize: 44,
      textColor: [255, 255, 255, 255],
      borderColor: [255, 0, 255, 255],
      backgroundColor: [60, 0, 60, 255],
      playEffect: 'Pink',
      minimapIcon: null,
      alertSound: null
    }
  ];
  customCfg.filter.gearRules = {
    ...customCfg.filter.gearRules!,
    onlySelectedGearTiers: true,
    selectedNormalBases: ['Warbow', 'Utzaal Cuirass'],
    craftingHighlight: {
      enabled: true,
      minItemLevel: 83,
      minDefencePercentile: 95,
      onlySelectedBases: true,
      customStyle: {
        fontSize: 42,
        textColor: [255, 255, 255, 255],
        borderColor: [0, 255, 255, 255],
        backgroundColor: [0, 60, 80, 250],
        playEffect: 'Cyan'
      }
    },
    normalBaseHighlight: {
      enabled: true,
      minItemLevel: 80,
      onlySelectedBases: false,
      customStyle: { fontSize: 38, playEffect: 'White Temp' }
    },
    magicBaseHighlight: {
      enabled: true,
      minItemLevel: 81,
      onlySelectedBases: false,
      customStyle: { fontSize: 38, playEffect: 'Blue Temp' }
    }
  };
  const customBuilt = buildMarketFilter(customCfg, snap);
  assert.deepEqual(customBuilt.validationErrors, []);
  assert.match(customBuilt.filterText, /Items Tab: Crafting Bases \[Selected, Def 95%\+, ilvl 83\+\]\r?\nShow\r?\n    Rarity <= Rare\r?\n    BaseDefencePercentile >= 95\r?\n    ItemLevel >= 83\r?\n    BaseType == "Warbow" "Utzaal Cuirass"\r?\n    SetFontSize 42/);
  assert.match(customBuilt.filterText, /PlayEffect Cyan/);
  assert.match(customBuilt.filterText, /Items Tab: All Normal Bases \[ilvl 80\+\]\r?\nShow\r?\n    Rarity == Normal\r?\n    ItemLevel >= 80\r?\n    Class == "Amulets" "Rings"/);
  assert.match(customBuilt.filterText, /Items Tab: All Magic Bases \[ilvl 81\+\]\r?\nShow\r?\n    Rarity == Magic\r?\n    ItemLevel >= 81\r?\n    Class == "Amulets" "Rings"/);
  assert.match(customBuilt.filterText, /Gear Tier T5 \(Rare\): T5 Selected \(Selected bases, ilvl 82\+\)\r?\nShow\r?\n    Rarity == Rare\r?\n    UnidentifiedItemTier >= 5\r?\n    ItemLevel >= 82\r?\n    BaseType == "Warbow" "Utzaal Cuirass"/);

  // Case 3: craftingHighlight ON with onlySelectedBases=false applies to all defence classes independently
  const craftAll = createDefaultConfig();
  craftAll.filter.useTierListMode = true;
  craftAll.filter.gearRules = {
    ...craftAll.filter.gearRules!,
    onlySelectedGearTiers: true,
    selectedNormalBases: [],
    craftingHighlight: {
      enabled: true,
      minItemLevel: 82,
      minDefencePercentile: 92,
      onlySelectedBases: false,
      customStyle: { fontSize: 40, playEffect: 'Green' }
    }
  };
  const craftAllBuilt = buildMarketFilter(craftAll, snap);
  assert.deepEqual(craftAllBuilt.validationErrors, []);
  assert.match(craftAllBuilt.filterText, /Items Tab: Crafting Bases \[All, Def 92%\+, ilvl 82\+\]\r?\nShow\r?\n    Rarity <= Rare\r?\n    BaseDefencePercentile >= 92\r?\n    ItemLevel >= 82\r?\n    Class == "Body Armours" "Helmets" "Gloves" "Boots"/);
});

test('renders Quest Items green with green beam by default and supports configurable Quest and Chance highlights', () => {
  const snap = createMockSnapshot();
  snap.items.push({
    id: 'scout:unique:sunsplinter_test',
    name: 'Sunsplinter',
    baseType: 'Array Buckler',
    category: 'uniques',
    rawCategory: 'armour',
    itemKind: 'unique',
    exaltedValue: 108,
    divineValue: 0.31,
    chaosValue: 16,
    volume: 10,
    change7d: 0,
    sparkline: [],
    iconUrl: null,
    source: 'poe2scout',
    isChanceable: true
  });

  // Default Quest Items are GREEN with GREEN beam even without explicit questItemsHighlight
  const defCfg = createDefaultConfig();
  const defBuilt = buildMarketFilter(defCfg, snap);
  assert.deepEqual(defBuilt.validationErrors, []);
  assert.match(
    defBuilt.filterText,
    /Class == "Quest Items" "Instance Local Items" "Wombgifts"\r?\n    SetFontSize 42\r?\n    SetTextColor 110 255 140 255\r?\n    SetBorderColor 34 197 94 255\r?\n    SetBackgroundColor 10 56 26 250\r?\n    PlayEffect Green\r?\n    MinimapIcon 0 Green Star/
  );

  // Configurable Chance Bases (default RED, works in strict mode, supports all chanceable when minUniqueDivine = 0)
  const customCfg = createDefaultConfig();
  customCfg.filter.useTierListMode = true;
  customCfg.filter.gearRules = {
    ...customCfg.filter.gearRules!,
    onlySelectedGearTiers: true,
    questItemsHighlight: {
      enabled: true,
      customStyle: {
        fontSize: 44,
        textColor: [0, 255, 100, 255],
        borderColor: [0, 255, 100, 255],
        backgroundColor: [0, 40, 20, 255],
        playEffect: 'Green'
      }
    },
    chanceBasesHighlight: {
      enabled: true,
      minUniqueDivine: 0,
      onlySelectedBases: false,
      customStyle: {
        fontSize: 42,
        textColor: [255, 255, 255, 255],
        borderColor: [255, 55, 55, 255],
        backgroundColor: [185, 20, 20, 252],
        playEffect: 'Red',
        minimapIcon: { size: 0, color: 'Red', shape: 'Star' },
        alertSound: { id: 1, volume: 280 }
      }
    }
  };
  const customBuilt = buildMarketFilter(customCfg, snap);
  assert.deepEqual(customBuilt.validationErrors, []);
  assert.match(customBuilt.filterText, /Class == "Quest Items" "Instance Local Items" "Wombgifts"\r?\n    SetFontSize 44\r?\n    SetTextColor 0 255 100 255/);
  assert.match(customBuilt.filterText, /Items Tab: Chance Bases \[All, All Chanceable\]\r?\nShow\r?\n    Rarity == Normal\r?\n    BaseType == "Heavy Belt" "Utility Belt" "Array Buckler"\r?\n    SetFontSize 42\r?\n    SetTextColor 255 255 255 255\r?\n    SetBorderColor 255 55 55 255\r?\n    SetBackgroundColor 185 20 20 252\r?\n    PlayEffect Red\r?\n    MinimapIcon 0 Red Star\r?\n    PlayAlertSound 1 280/);
  // No duplicate legacy chance blocks
  assert.doesNotMatch(customBuilt.filterText, /Chance Bases: Headhunter/);
  assert.doesNotMatch(customBuilt.filterText, /Expensive Normal Chance Bases/);

  // Disabled chanceBasesHighlight & disabled questItemsHighlight hide cleanly
  customCfg.filter.gearRules.questItemsHighlight!.enabled = false;
  customCfg.filter.gearRules.chanceBasesHighlight!.enabled = false;
  const offBuilt = buildMarketFilter(customCfg, snap);
  assert.deepEqual(offBuilt.validationErrors, []);
  assert.match(offBuilt.filterText, /Hide\r?\n    Class == "Quest Items" "Instance Local Items" "Wombgifts"/);
  assert.doesNotMatch(offBuilt.filterText, /Items Tab: Chance Bases/);
});

test('supports dedicated Exceptional highlight (3S/2S/Quality) in normal and strict modes with selected-only option', () => {
  const snap = createMockSnapshot();

  // ON for all gear (strict mode), purple style, Quality >= 21, ilvl >= 80
  const allCfg = createDefaultConfig();
  allCfg.filter.useTierListMode = true;
  allCfg.filter.gearRules = {
    ...allCfg.filter.gearRules!,
    onlySelectedGearTiers: true,
    exceptionalHighlight: {
      enabled: true,
      minItemLevel: 80,
      minQuality: 21,
      onlySelectedBases: false,
      customStyle: {
        fontSize: 43,
        textColor: [255, 255, 255, 255],
        borderColor: [192, 132, 252, 255],
        backgroundColor: [88, 28, 135, 252],
        playEffect: 'Purple',
        minimapIcon: { size: 0, color: 'Purple', shape: 'Star' },
        alertSound: { id: 6, volume: 280 }
      }
    }
  };
  const allBuilt = buildMarketFilter(allCfg, snap);
  assert.deepEqual(allBuilt.validationErrors, []);
  assert.match(allBuilt.filterText, /Items Tab: Exceptional 3-Socket \[All, ilvl 80\+\]\r?\nShow\r?\n    Rarity <= Rare\r?\n    Sockets >= 3\r?\n    ItemLevel >= 80/);
  assert.match(allBuilt.filterText, /Items Tab: Exceptional 2-Socket \[All, ilvl 80\+\]\r?\nShow\r?\n    Rarity <= Rare\r?\n    Sockets >= 2\r?\n    ItemLevel >= 80/);
  assert.match(allBuilt.filterText, /Items Tab: Exceptional 21%\+ Quality \[All, ilvl 80\+\]\r?\nShow\r?\n    Rarity <= Rare\r?\n    Quality >= 21\r?\n    ItemLevel >= 80/);
  assert.match(allBuilt.filterText, /PlayEffect Purple/);
  assert.doesNotMatch(allBuilt.filterText, /Tier List: Items \[S-Tier Exceptional/);

  // ON for selected bases only, Quality disabled (0)
  allCfg.filter.gearRules.selectedNormalBases = ['Warbow', 'Abyssal Cuirass'];
  allCfg.filter.gearRules.exceptionalHighlight!.onlySelectedBases = true;
  allCfg.filter.gearRules.exceptionalHighlight!.minQuality = 0;
  const selBuilt = buildMarketFilter(allCfg, snap);
  assert.deepEqual(selBuilt.validationErrors, []);
  assert.match(selBuilt.filterText, /Items Tab: Exceptional 3-Socket \[Selected, ilvl 80\+\]\r?\nShow\r?\n    Rarity <= Rare\r?\n    Sockets >= 3\r?\n    ItemLevel >= 80\r?\n    BaseType == "Warbow" "Abyssal Cuirass"/);
  assert.doesNotMatch(selBuilt.filterText, /Items Tab: Exceptional \d+%\+ Quality/);

  // OFF suppresses ALL legacy socket & quality rules even in normal mode
  allCfg.filter.gearRules.onlySelectedGearTiers = false;
  allCfg.filter.gearRules.exceptionalHighlight!.enabled = false;
  const offBuilt = buildMarketFilter(allCfg, snap);
  assert.deepEqual(offBuilt.validationErrors, []);
  assert.doesNotMatch(offBuilt.filterText, /Items Tab: Exceptional/);
  assert.doesNotMatch(offBuilt.filterText, /Tier List: Items \[S-Tier Exceptional/);
  assert.doesNotMatch(offBuilt.filterText, /Exceptional 3-Socket gear/);
  assert.doesNotMatch(offBuilt.filterText, /Exceptional >20% Quality gear/);
});

test('hiddenItemsStyle configures font size and opacity on Hide blocks for ALT view', () => {
  const config = createDefaultConfig();
  const snap = createMockSnapshot();

  // Default disabled: Hide blocks omit style overrides
  const defBuilt = buildMarketFilter(config, snap);
  assert.deepEqual(defBuilt.validationErrors, []);
  const defWisdomBlock = defBuilt.filterText.split('\n\n').find((b) => b.includes('Hide\n    BaseType == "Scroll of Wisdom"'))!;
  assert.ok(defWisdomBlock);
  assert.doesNotMatch(defWisdomBlock, /SetFontSize|SetBackgroundColor|SetBorderColor|SetTextColor/);

  // Enabled with custom fontSize + full opacity overrides
  config.filter.hiddenItemsStyle = {
    enabled: true,
    fontSize: 18,
    keepNativeTextColor: false,
    textOpacity: 150,
    borderOpacity: 0,
    backgroundOpacity: 60,
    textColor: [185, 185, 195, 150],
    borderColor: [60, 60, 70, 0],
    backgroundColor: [12, 12, 14, 60]
  };
  const customBuilt = buildMarketFilter(config, snap);
  assert.deepEqual(customBuilt.validationErrors, []);
  const wisdomBlock = customBuilt.filterText.split('\n\n').find((b) => b.includes('Hide\n    BaseType == "Scroll of Wisdom"'))!;
  assert.ok(wisdomBlock);
  assert.match(wisdomBlock, /SetFontSize 18/);
  assert.match(wisdomBlock, /SetTextColor 185 185 195 150/);
  assert.match(wisdomBlock, /SetBorderColor 60 60 70 0/);
  assert.match(wisdomBlock, /SetBackgroundColor 12 12 14 60/);

  // Enabled with keepNativeTextColor: omits SetTextColor while shrinking font & box opacity
  config.filter.hiddenItemsStyle = {
    ...config.filter.hiddenItemsStyle,
    fontSize: 20,
    keepNativeTextColor: true,
    borderOpacity: 0,
    backgroundOpacity: 40
  };
  const nativeBuilt = buildMarketFilter(config, snap);
  assert.deepEqual(nativeBuilt.validationErrors, []);
  const nativeWisdomBlock = nativeBuilt.filterText.split('\n\n').find((b) => b.includes('Hide\n    BaseType == "Scroll of Wisdom"'))!;
  assert.ok(nativeWisdomBlock);
  assert.match(nativeWisdomBlock, /SetFontSize 20/);
  assert.doesNotMatch(nativeWisdomBlock, /SetTextColor/);
  assert.match(nativeWisdomBlock, /SetBorderColor 60 60 70 0/);
  assert.match(nativeWisdomBlock, /SetBackgroundColor 12 12 14 40/);
});

test('gold group customStyle applies fontSize and RGBA opacity to highlighted gold', () => {
  const config = createDefaultConfig();
  config.filter.groupRules = {
    gold: {
      visibility: 'auto',
      customStyle: {
        fontSize: 24,
        textColor: [255, 225, 110, 180],
        borderColor: [220, 175, 45, 90],
        backgroundColor: [38, 30, 8, 70]
      }
    }
  };
  const built = buildMarketFilter(config, createMockSnapshot());
  assert.deepEqual(built.validationErrors, []);
  const goldBlock = built.filterText.split('\n\n').find((b) => b.includes('Highlighted Gold Piles'))!;
  assert.ok(goldBlock);
  assert.match(goldBlock, /SetFontSize 24/);
  assert.match(goldBlock, /SetTextColor 255 225 110 180/);
  assert.match(goldBlock, /SetBorderColor 220 175 45 90/);
  assert.match(goldBlock, /SetBackgroundColor 38 30 8 70/);
});
