import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createBaseDefaultConfig } from './sharedDefaults.js';
import type { AppConfig } from './types.js';

export {
  createBaseDefaultConfig,
  createClassicHighlightTiers,
  createCurrencyHighlightTier,
  createDefaultGearRules,
  createDefaultGearTiers,
  createDefaultLevelStages,
  createDefaultStylePresets,
  createDefaultTiers,
  createNeverSinkGroupRules,
  strictnessDefaults
} from './sharedDefaults.js';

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

export function createDefaultConfig(): AppConfig {
  return createBaseDefaultConfig(detectPoe2FilterDirectory());
}
