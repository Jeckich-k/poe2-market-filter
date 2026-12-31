import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultConfig } from '../config/defaults.js';
import {
  SETTINGS_BUNDLE_FORMAT,
  SETTINGS_BUNDLE_VERSION,
  applySettingsImport,
  buildExportBundle,
  buildSettingsExportFilename,
  parseSettingsBundle
} from '../config/settingsBundle.js';

test('special styles survive export, replacement and merging independent rules', () => {
  const source = createDefaultConfig();
  source.filter.tierListStyles = { gemsByTier: false, special: {
    gem20: { hidden: false, customStyle: { textColor: [1, 2, 3, 255], alertSound: null } }
  } };
  const dest = createDefaultConfig();
  dest.filter.tierListStyles = { special: { runes: { hidden: true, customStyle: {} } } };
  const { bundle } = parseSettingsBundle(buildExportBundle(source));
  const merged = applySettingsImport(dest, bundle, { mode: 'merge', applyLeague: false });
  assert.equal(merged.filter?.tierListStyles?.special?.runes?.hidden, true);
  assert.equal(merged.filter?.tierListStyles?.special?.gem20?.customStyle.alertSound, null);
  const replaced = applySettingsImport(dest, bundle, { mode: 'replace', applyLeague: false });
  assert.deepEqual(replaced.filter?.tierListStyles, source.filter.tierListStyles);
});

test('buildExportBundle omits secrets and machine-specific paths', () => {
  const config = createDefaultConfig();
  config.poeSessId = 'super-secret-session-cookie';
  config.port = 9999;
  config.filter.outputDirectory = 'C:\\Users\\Alice\\Documents\\My Games\\Path of Exile 2';
  config.filter.patchSourcePath = 'C:\\Users\\Alice\\NeverSink.filter';
  config.filter.mode = 'patch';
  config.filter.itemRules = {
    'base:Heavy Belt': {
      key: 'base:Heavy Belt',
      name: 'Heavy Belt',
      baseType: 'Heavy Belt',
      kind: 'other',
      visibility: 'show'
    }
  };

  const bundle = buildExportBundle(config, new Date('2026-12-27T01:20:00.000Z'));

  assert.equal(bundle.format, SETTINGS_BUNDLE_FORMAT);
  assert.equal(bundle.version, SETTINGS_BUNDLE_VERSION);
  assert.equal(bundle.exportedAt, '2026-12-27T01:20:00.000Z');
  assert.equal(bundle.league, config.league);
  assert.equal('poeSessId' in bundle, false);
  assert.equal('port' in bundle, false);
  assert.equal('outputDirectory' in bundle.filter, false);
  assert.equal('patchSourcePath' in bundle.filter, false);
  assert.equal('mode' in bundle.filter, false);
  assert.deepEqual(bundle.filter.itemRules['base:Heavy Belt'], config.filter.itemRules['base:Heavy Belt']);
});

test('applySettingsImport preserves local paths/secrets in replace mode', () => {
  const alice = createDefaultConfig();
  alice.league = 'Other League';
  alice.filter.strictness = 'very-strict';
  alice.filter.filterName = 'AliceStrict';
  alice.filter.itemRules = {
    'currency:Exalted Orb': {
      key: 'currency:Exalted Orb',
      name: 'Exalted Orb',
      baseType: 'Exalted Orb',
      kind: 'currency',
      visibility: 'show'
    }
  };
  alice.filter.baseLists = {
    rings: { added: ['Sapphire Ring'], removed: ['Iron Ring'] }
  };

  const bob = createDefaultConfig();
  bob.poeSessId = 'bob-secret';
  bob.port = 3845;
  bob.filter.outputDirectory = 'C:\\Users\\Bob\\PoE2';
  bob.filter.patchSourcePath = 'C:\\Users\\Bob\\Base.filter';
  bob.filter.mode = 'patch';
  bob.filter.itemRules = {
    'base:Old Rule': {
      key: 'base:Old Rule',
      name: 'Old Rule',
      baseType: 'Old Rule',
      kind: 'other',
      visibility: 'hide'
    }
  };

  const bundle = buildExportBundle(alice);
  const { bundle: parsed, summary } = parseSettingsBundle(bundle);
  assert.equal(summary.sourceFormat, 'bundle');
  assert.equal(summary.itemRulesCount, 1);
  assert.equal(summary.baseListOverridesCount, 2);

  const patch = applySettingsImport(bob, parsed, { mode: 'replace', applyLeague: false });
  assert.equal(patch.league, undefined);
  assert.equal(patch.poeSessId, undefined);
  assert.equal(patch.port, undefined);
  assert.equal(patch.filter?.outputDirectory, 'C:\\Users\\Bob\\PoE2');
  assert.equal(patch.filter?.patchSourcePath, 'C:\\Users\\Bob\\Base.filter');
  assert.equal(patch.filter?.mode, 'patch');
  assert.equal(patch.filter?.filterName, 'AliceStrict');
  assert.equal(patch.filter?.strictness, 'very-strict');
  assert.deepEqual(Object.keys(patch.filter?.itemRules ?? {}), ['currency:Exalted Orb']);

  const patchWithLeague = applySettingsImport(bob, parsed, { mode: 'replace', applyLeague: true });
  assert.equal(patchWithLeague.league, 'Other League');
});

test('applySettingsImport merges itemRules, groupRules, baseLists, and stylePresets', () => {
  const incomingConfig = createDefaultConfig();
  incomingConfig.filter.itemRules = {
    'item:B': {
      key: 'item:B',
      name: 'B',
      baseType: 'B',
      kind: 'currency',
      visibility: 'show'
    },
    'item:Shared': {
      key: 'item:Shared',
      name: 'Shared',
      baseType: 'Shared',
      kind: 'currency',
      visibility: 'hide'
    }
  };
  incomingConfig.filter.groupRules = {
    runes: { visibility: 'hide' }
  };
  incomingConfig.filter.baseLists = {
    rings: { added: ['Ruby Ring'], removed: ['Gold Ring'] }
  };
  incomingConfig.filter.stylePresets = [
    {
      id: 'preset_custom',
      name: 'Friend Preset',
      visibility: 'show',
      customStyle: { fontSize: 42 }
    }
  ];

  const current = createDefaultConfig();
  current.filter.itemRules = {
    'item:A': {
      key: 'item:A',
      name: 'A',
      baseType: 'A',
      kind: 'currency',
      visibility: 'show'
    },
    'item:Shared': {
      key: 'item:Shared',
      name: 'Shared',
      baseType: 'Shared',
      kind: 'currency',
      visibility: 'show'
    }
  };
  current.filter.groupRules = {
    essences: { visibility: 'show' }
  };
  current.filter.baseLists = {
    rings: { added: ['Gold Ring', 'Topaz Ring'], removed: ['Ruby Ring'] }
  };
  current.filter.stylePresets = [
    {
      id: 'preset_existing',
      name: 'Existing Preset',
      visibility: 'show',
      customStyle: { fontSize: 38 }
    }
  ];

  const { bundle: parsed } = parseSettingsBundle(buildExportBundle(incomingConfig));
  const patch = applySettingsImport(current, parsed, { mode: 'merge', applyLeague: false });

  assert.equal(patch.filter?.itemRules?.['item:A']?.visibility, 'show');
  assert.equal(patch.filter?.itemRules?.['item:B']?.visibility, 'show');
  assert.equal(patch.filter?.itemRules?.['item:Shared']?.visibility, 'hide');
  assert.equal(patch.filter?.groupRules?.essences?.visibility, 'show');
  assert.equal(patch.filter?.groupRules?.runes?.visibility, 'hide');

  // Incoming Ruby Ring moved from removed -> added, Gold Ring moved from added -> removed
  assert.deepEqual(patch.filter?.baseLists?.rings?.added?.sort(), ['Ruby Ring', 'Topaz Ring']);
  assert.deepEqual(patch.filter?.baseLists?.rings?.removed, ['Gold Ring']);

  const presetIds = (patch.filter?.stylePresets ?? []).map((p) => p.id);
  assert.ok(presetIds.includes('preset_existing'));
  assert.ok(presetIds.includes('preset_custom'));
});

test('parseSettingsBundle accepts raw config.json and rejects invalid payloads', () => {
  const rawConfig = {
    league: 'Standard',
    poeSessId: 'ignored-secret',
    filter: {
      outputDirectory: 'C:\\Ignored',
      minWaystoneTier: 12,
      itemRules: {}
    }
  };

  const { bundle, summary } = parseSettingsBundle(rawConfig);
  assert.equal(summary.sourceFormat, 'raw-config');
  assert.equal(bundle.league, 'Standard');
  assert.equal(bundle.filter.minWaystoneTier, 12);
  assert.equal('outputDirectory' in bundle.filter, false);

  assert.throws(() => parseSettingsBundle('not-an-object'), /JSON-объектом/);
  assert.throws(() => parseSettingsBundle({ hello: 'world' }), /не похож/);
  assert.throws(
    () =>
      parseSettingsBundle({
        format: SETTINGS_BUNDLE_FORMAT,
        version: 1,
        filter: { tiers: [{ id: 'INVALID', unit: 'exalted', minValue: 1, action: 'Show' }] }
      }),
    /Неизвестный тир/
  );
});

test('buildSettingsExportFilename creates safe timestamped filename', () => {
  const date = new Date(2026, 11, 27, 8, 5);
  assert.equal(
    buildSettingsExportFilename('My Cool Filter.filter', date),
    'poe2-settings_My_Cool_Filter_2026-12-27_08-05.json'
  );
});

test('export and import preserve tierListStyles, gearTiers, classicHighlightTheme, and whitelisted uiState', () => {
  const config = createDefaultConfig();
  config.filter.classicHighlightTheme = true;
  config.filter.useTierListMode = true;
  config.filter.tierListStyles = {
    uniques: {
      excellent: { hidden: false, customStyle: { fontSize: 45 } }
    }
  };
  config.filter.gearTiers = [
    {
      id: 'T5',
      label: 'Custom T5',
      minUnidentifiedTier: 5,
      minItemLevel: 80,
      action: 'Show',
      onlyGoodBases: false,
      fontSize: 44,
      textColor: [255, 255, 255, 255],
      borderColor: [255, 215, 0, 255],
      backgroundColor: [100, 80, 0, 240]
    }
  ];

  const bundle = buildExportBundle(config, new Date('2026-12-31T10:00:00.000Z'), {
    poe2_unique_tier_pins_v1: { 'Headhunter': 'excellent' },
    poe2_chance_base_pins_v1: { 'Heavy Belt': 'favourite' },
    ...({ 'unknown_secret_key': 'should-be-dropped' } as Record<string, unknown>)
  });

  assert.equal(bundle.filter.classicHighlightTheme, true);
  assert.equal(bundle.filter.useTierListMode, true);
  assert.deepEqual(bundle.uiState, {
    poe2_unique_tier_pins_v1: { 'Headhunter': 'excellent' },
    poe2_chance_base_pins_v1: { 'Heavy Belt': 'favourite' }
  });

  const { bundle: parsed, summary } = parseSettingsBundle(bundle);
  assert.equal(summary.uiStateKeysCount, 2);
  assert.equal(parsed.filter.classicHighlightTheme, true);
  assert.equal(parsed.filter.useTierListMode, true);
  assert.equal(parsed.filter.gearTiers?.[0]?.label, 'Custom T5');

  const current = createDefaultConfig();
  const patch = applySettingsImport(current, parsed, { mode: 'replace', applyLeague: false });
  assert.equal(patch.filter?.classicHighlightTheme, true);
  assert.equal(patch.filter?.useTierListMode, true);
  assert.equal(patch.filter?.gearTiers?.[0]?.minItemLevel, 80);
  assert.deepEqual(patch.filter?.tierListStyles?.uniques?.excellent?.customStyle, { fontSize: 45 });
});

test('exports and imports hiddenItemsStyle cleanly', () => {
  const config = createDefaultConfig();
  config.filter.hiddenItemsStyle = {
    enabled: true,
    fontSize: 19,
    keepNativeTextColor: true,
    borderOpacity: 0,
    backgroundOpacity: 55
  };

  const bundle = buildExportBundle(config, new Date('2026-12-31T12:00:00.000Z'));
  const { bundle: parsed } = parseSettingsBundle(bundle);
  assert.deepEqual(parsed.filter.hiddenItemsStyle, config.filter.hiddenItemsStyle);

  const patch = applySettingsImport(createDefaultConfig(), parsed, { mode: 'replace', applyLeague: false });
  assert.deepEqual(patch.filter?.hiddenItemsStyle, config.filter.hiddenItemsStyle);
});
