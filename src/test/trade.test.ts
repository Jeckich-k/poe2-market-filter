import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultConfig } from '../config/defaults.js';
import type { MarketSnapshot } from '../config/types.js';
import { evaluateItemPrice } from '../trade/priceChecker.js';
import { Trade2Client } from '../trade/trade2Client.js';

test('evaluates Currency stack and Unidentified Unique against market snapshot', () => {
  const config = createDefaultConfig();
  const trade2 = new Trade2Client();
  const snapshot: MarketSnapshot = {
    league: 'Conquerors of Wraeclast',
    updatedAt: '2026-12-15T12:00:00.000Z',
    rates: { divineInExalted: 160, divineInChaos: 25, chaosInExalted: 6.4 },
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
        volume: 1000,
        change7d: 5,
        sparkline: [],
        iconUrl: null,
        source: 'poe.ninja'
      },
      {
        id: 'scout:unique:hh',
        name: 'Headhunter',
        baseType: 'Heavy Belt',
        category: 'uniques',
        rawCategory: 'accessory',
        itemKind: 'unique',
        exaltedValue: 20000,
        divineValue: 125,
        chaosValue: 3125,
        volume: null,
        change7d: null,
        sparkline: [],
        iconUrl: null,
        source: 'poe2scout'
      }
    ]
  };

  const stackCheck = evaluateItemPrice(
    `Item Class: Stackable Currency\nRarity: Currency\nDivine Orb\n--------\nStack Size: 3/20`,
    snapshot,
    config,
    trade2,
    'manual'
  );
  assert.ok(stackCheck);
  assert.equal(stackCheck.assignedFilterTier, 'S');
  assert.equal(stackCheck.marketMatches[0].stackTotalExalted, 480);

  const unidUnique = evaluateItemPrice(
    `Item Class: Belts\nRarity: Unique\nHeavy Belt\n--------\nUnidentified`,
    snapshot,
    config,
    trade2,
    'clipboard'
  );
  assert.ok(unidUnique);
  assert.equal(unidUnique.assignedFilterTier, 'S');
  assert.ok(unidUnique.notes.some((n) => n.includes('Unidentified Unique')));
  assert.ok(unidUnique.tradeSearchUrl.includes('pathofexile.com/trade2/search/poe2/'));
});
