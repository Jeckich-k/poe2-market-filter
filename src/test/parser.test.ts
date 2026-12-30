import assert from 'node:assert/strict';
import test from 'node:test';
import { isPoeItemText, normalizeModText, parsePoeItemText } from '../parser/itemParser.js';

test('parses PoE 2 Unique item clipboard text', () => {
  const raw = `Item Class: Belts
Rarity: Unique
Headhunter
Heavy Belt
--------
Requirements:
Level: 50
--------
Item Level: 80
--------
24% increased Stun Threshold (implicit)
--------
+52 to maximum Life
+31 to Strength`;

  assert.equal(isPoeItemText(raw), true);
  const parsed = parsePoeItemText(raw);
  assert.ok(parsed);
  assert.equal(parsed.itemClass, 'Belts');
  assert.equal(parsed.rarity, 'Unique');
  assert.equal(parsed.name, 'Headhunter');
  assert.equal(parsed.baseType, 'Heavy Belt');
  assert.equal(parsed.itemLevel, 80);
  assert.equal(parsed.mods.length, 3);
  assert.equal(parsed.mods[0].section, 'implicit');
  assert.equal(parsed.mods[1].section, 'explicit');
  assert.equal(parsed.mods[1].normalizedTemplate, '+# to maximum Life');
});

test('parses PoE 2 Currency stack and Waystone tier', () => {
  const currencyRaw = `Item Class: Stackable Currency
Rarity: Currency
Divine Orb
--------
Stack Size: 4/20`;

  const currency = parsePoeItemText(currencyRaw);
  assert.ok(currency);
  assert.equal(currency.rarity, 'Currency');
  assert.equal(currency.baseType, 'Divine Orb');
  assert.deepEqual(currency.stackSize, { current: 4, max: 20 });

  const waystoneRaw = `Item Class: Waystones
Rarity: Rare
Grim Path
Waystone (Tier 15)
--------
Waystone Tier: 15
--------
Item Level: 81
--------
72% increased Waystone Drop Chance`;

  const waystone = parsePoeItemText(waystoneRaw);
  assert.ok(waystone);
  assert.equal(waystone.waystoneTier, 15);
  assert.equal(waystone.itemLevel, 81);
});

test('parses Russian item headers and normalizes mod numbers', () => {
  const ruRaw = `Класс предмета: Сапоги
Редкость: Редкий
Буря Шага
Обувь
--------
Уровень предмета: 82
--------
+34% к сопротивлению холоду`;

  const parsed = parsePoeItemText(ruRaw);
  assert.ok(parsed);
  assert.equal(parsed.rarity, 'Rare');
  assert.equal(parsed.itemLevel, 82);
  assert.equal(parsed.mods.length, 1);

  const norm = normalizeModText('+34% to Cold Resistance');
  assert.equal(norm.template, '+#% to Cold Resistance');
  assert.deepEqual(norm.numbers, [34]);
});
