import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeMarketItems } from '../market/marketAggregator.js';
import { compileCatalog, reconcileWithOfficialCatalog } from '../market/officialItemCatalog.js';
import { normalizeScoutItems } from '../market/poe2ScoutClient.js';
import { normalizeNinjaOverview, parseUncutGemName } from '../market/poeNinjaClient.js';
import { matchesMarketSearch } from '../market/searchMatcher.js';
import { publishNinjaIcons } from '../market/pagesIcons.js';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('Pages deduplicates and caches local icons, rejecting HTML and unrelated hosts', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'pages-icons-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const url = 'https://assets.poe.ninja/poe2/items/currency/a.webp';
  const other = 'https://web.poecdn.com/test.png';
  const webp = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64');
  const fetched: string[] = [];
  t.mock.method(globalThis, 'fetch', async (src: string) => {
    fetched.push(src);
    return new Response(src === url ? webp : '<html>Blocked</html>');
  });
  const items = [url, url, other, url.replace('a.webp', 'bad.webp')].map(iconUrl => ({ iconUrl }));
  await publishNinjaIcons(items, join(dir, 'cache'), join(dir, 'data'));
  assert.match(items[0].iconUrl, /^\.\/data\/icons\/[0-9a-f]+\.webp$/);
  assert.deepEqual(await readFile(join(dir, items[0].iconUrl)), webp);
  assert.equal(items[1].iconUrl, items[0].iconUrl);
  assert.equal(items[2].iconUrl, other);
  assert.equal(items[3].iconUrl, null);
  await publishNinjaIcons([{ iconUrl: url }], join(dir, 'cache'), join(dir, 'data'));
  assert.equal(fetched.filter(x => x === url).length, 1);
  assert.equal(fetched.includes(other), false);
});

test('parses Uncut Gem level names accurately', () => {
  assert.deepEqual(parseUncutGemName('Uncut Skill Gem (Level 20)'), {
    baseType: 'Uncut Skill Gem',
    gemLevel: 20
  });
  assert.deepEqual(parseUncutGemName('Uncut Spirit Gem (Level 14)'), {
    baseType: 'Uncut Spirit Gem',
    gemLevel: 14
  });
});

test('normalizes and merges poe.ninja and poe2scout items without duplicating', () => {
  const rates = { divineInExalted: 160, divineInChaos: 26, chaosInExalted: 160 / 26 };

  const ninjaItems = normalizeNinjaOverview(
    {
      lines: [
        { id: 'divine', primaryValue: 1, volumePrimaryValue: 1000, sparkline: { totalChange: 15, data: [0, 15] } }
      ],
      items: [{ id: 'divine', name: 'Divine Orb', image: 'https://img/div.png' }]
    },
    'currency',
    'Currency',
    'currency',
    rates
  );

  const scoutItems = normalizeScoutItems(
    [
      {
        ItemId: 1,
        CategoryApiId: 'currency',
        Text: 'Divine Orb',
        Name: 'Divine Orb',
        Type: 'Divine Orb',
        ApiId: 'divine',
        BaseItemTypeId: null,
        CurrentPrice: 170,
        IconUrl: 'https://img/scout-div.png'
      },
      {
        ItemId: 22,
        CategoryApiId: 'accessory',
        Text: 'Headhunter Heavy Belt',
        Name: 'Headhunter',
        Type: 'Heavy Belt',
        ApiId: null,
        BaseItemTypeId: null,
        CurrentPrice: 30000,
        IconUrl: 'https://img/hh.png'
      }
    ],
    rates
  );

  const merged = mergeMarketItems(ninjaItems, scoutItems, rates);
  assert.equal(merged.length, 2);
  const hh = merged.find((i) => i.name === 'Headhunter');
  const div = merged.find((i) => i.name === 'Divine Orb');
  assert.ok(hh && div);
  assert.equal(hh.baseType, 'Heavy Belt');
  assert.equal(div.secondarySource, 'poe2scout');
  assert.equal(div.exaltedValue, 160);
});

test('reconciles items against official 1.0.0 catalog and updates renamed unique bases', () => {
  const catalog = compileCatalog({
    updatedAt: '2026-12-15T00:00:00.000Z',
    validBaseTypes: ['Divine Orb', 'Plumed Cap', 'Runemastered Plumed Cap', 'Rune of Liberation'],
    uniqueBasesByName: {
      "Alpha's Howl": ['Plumed Cap', 'Runemastered Plumed Cap']
    }
  });

  const { items, removedLegacyCount } = reconcileWithOfficialCatalog(
    [
      {
        id: 'scout:rune:old',
        name: 'Rune of Acrobatics',
        baseType: 'Rune of Acrobatics',
        category: 'runes',
        rawCategory: 'runes',
        itemKind: 'currency',
        exaltedValue: 5,
        divineValue: 0.03,
        chaosValue: 0.8,
        volume: null,
        change7d: null,
        sparkline: [],
        iconUrl: null,
        source: 'poe2scout'
      },
      {
        id: 'scout:unique:alpha',
        name: "Alpha's Howl",
        baseType: 'Armoured Cap',
        category: 'uniques',
        rawCategory: 'armour',
        itemKind: 'unique',
        exaltedValue: 120,
        divineValue: 0.75,
        chaosValue: 19,
        volume: null,
        change7d: null,
        sparkline: [],
        iconUrl: null,
        source: 'poe2scout'
      }
    ],
    catalog
  );

  assert.equal(removedLegacyCount, 1);
  assert.equal(items.length, 2);
  assert.deepEqual(
    items.map((i) => i.baseType),
    ['Plumed Cap', 'Runemastered Plumed Cap']
  );
});

test('matches market items in both Russian and English queries', () => {
  const hh = { name: 'Headhunter', baseType: 'Heavy Belt', category: 'uniques' };
  const mb = { name: 'Mageblood', baseType: 'Utility Belt', category: 'uniques' };
  const div = { name: 'Divine Orb', baseType: 'Divine Orb', category: 'currency' };

  assert.equal(matchesMarketSearch(hh, 'хедхантер'), true);
  assert.equal(matchesMarketSearch(hh, 'тяжелый пояс'), true);
  assert.equal(matchesMarketSearch(hh, 'Headhunter'), true);
  assert.equal(matchesMarketSearch(mb, 'меджблад'), true);
  assert.equal(matchesMarketSearch(mb, 'пояс'), true);
  assert.equal(matchesMarketSearch(div, 'дивайн'), true);
  assert.equal(matchesMarketSearch(div, 'божеств'), true);
  assert.equal(matchesMarketSearch(div, 'пояс'), false);
});

test('filters out INCOMPLETE placeholder uniques from catalog and scout normalization', () => {
  const rates = { divineInExalted: 340, divineInChaos: 30, chaosInExalted: 340 / 30 };
  const scoutItems = normalizeScoutItems(
    [
      {
        ItemId: 999,
        CategoryApiId: 'weapon',
        Text: 'INCOMPLETE',
        Name: 'INCOMPLETE',
        Type: 'Dull Hatchet',
        CurrentPrice: 60000,
        IconUrl: null
      }
    ],
    rates
  );
  assert.equal(scoutItems.length, 0);

  const catalog = compileCatalog({
    updatedAt: '2026-12-26T00:00:00.000Z',
    validBaseTypes: ['Dull Hatchet', 'Heavy Belt'],
    uniqueBasesByName: {
      INCOMPLETE: ['Dull Hatchet', 'Simple Dagger'],
      Headhunter: ['Heavy Belt']
    }
  });
  assert.equal(catalog.uniqueBasesByName.has('incomplete'), false);

  const { items, removedLegacyCount } = reconcileWithOfficialCatalog(
    [
      {
        id: 'scout:weapon:999',
        name: 'INCOMPLETE',
        baseType: 'Dull Hatchet',
        category: 'uniques',
        rawCategory: 'weapon',
        itemKind: 'unique',
        exaltedValue: 60000,
        divineValue: 176,
        chaosValue: 5000,
        volume: null,
        change7d: null,
        sparkline: [],
        iconUrl: null,
        source: 'poe2scout'
      }
    ],
    catalog
  );
  assert.equal(items.length, 0);
  assert.equal(removedLegacyCount, 1);
});
