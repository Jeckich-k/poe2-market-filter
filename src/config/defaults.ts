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

export function getPoe2DefaultFilterDirInfo(): { defaultDir: string; exists: boolean } {
  const home = os.homedir();
  const primary = path.join(home, 'Documents', 'My Games', 'Path of Exile 2');
  const onedrive = path.join(home, 'OneDrive', 'Documents', 'My Games', 'Path of Exile 2');

  if (fs.existsSync(primary)) {
    return { defaultDir: primary, exists: true };
  }
  if (fs.existsSync(onedrive)) {
    return { defaultDir: onedrive, exists: true };
  }

  return { defaultDir: primary, exists: false };
}

export function detectPoe2FilterDirectory(): string {
  const info = getPoe2DefaultFilterDirInfo();
  if (info.exists) {
    return info.defaultDir;
  }

  return path.resolve(process.cwd(), 'output');
}

export function createDefaultConfig(): AppConfig {
  return createBaseDefaultConfig(detectPoe2FilterDirectory());
}
