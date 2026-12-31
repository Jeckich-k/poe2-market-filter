import fs from 'node:fs/promises';
import path from 'node:path';
import {
  createDefaultConfig,
  createDefaultGearRules,
  createDefaultGearTiers,
  createDefaultLevelStages,
  createDefaultStylePresets,
  detectPoe2FilterDirectory
} from './defaults.js';
import type { AppConfig } from './types.js';

export class ConfigManager {
  private readonly configPath: string;
  private config: AppConfig;

  constructor(dataDir = path.resolve(process.cwd(), 'data')) {
    this.configPath = path.join(dataDir, 'config.json');
    this.config = createDefaultConfig();
  }

  /**
   * Loads persisted configuration or initializes defaults on first run.
   */
  async load(): Promise<AppConfig> {
    try {
      const raw = await fs.readFile(this.configPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<AppConfig>;
      const defaults = createDefaultConfig();
      const workspaceFallback = path.resolve(process.cwd(), 'output');
      const detectedDir = detectPoe2FilterDirectory();

      this.config = {
        ...defaults,
        ...parsed,
        filter: {
          ...defaults.filter,
          ...(parsed.filter ?? {}),
          outputDirectory:
            parsed.filter?.outputDirectory &&
            path.resolve(parsed.filter.outputDirectory) !== workspaceFallback
              ? parsed.filter.outputDirectory
              : detectedDir,
          tiers: Array.isArray(parsed.filter?.tiers) && parsed.filter.tiers.length > 0
            ? parsed.filter.tiers
            : defaults.filter.tiers,
          appendDateTime: parsed.filter?.appendDateTime ?? defaults.filter.appendDateTime,
          useTierListMode: parsed.filter?.useTierListMode ?? false,
          tierListStyles: parsed.filter?.tierListStyles ?? {},
          autoLevelScaling: parsed.filter?.autoLevelScaling ?? defaults.filter.autoLevelScaling,
          promoteCuratedUniques: parsed.filter?.promoteCuratedUniques ?? defaults.filter.promoteCuratedUniques,
          hideUniquesBelowHighlight: parsed.filter?.hideUniquesBelowHighlight ?? defaults.filter.hideUniquesBelowHighlight,
          currencyHighlightThreshold: parsed.filter?.currencyHighlightThreshold ?? defaults.filter.currencyHighlightThreshold,
          highlightThreshold: parsed.filter?.highlightThreshold ?? defaults.filter.highlightThreshold,
          levelStages:
            Array.isArray(parsed.filter?.levelStages) && parsed.filter.levelStages.length > 0
              ? parsed.filter.levelStages
              : createDefaultLevelStages(parsed.filter?.strictness ?? defaults.filter.strictness),
          groupRules: parsed.filter?.groupRules ?? {},
          itemRules: parsed.filter?.itemRules ?? {},
          gearRules: {
            ...createDefaultGearRules(),
            ...(parsed.filter?.gearRules ?? {})
          },
          gearTiers:
            Array.isArray(parsed.filter?.gearTiers) && parsed.filter.gearTiers.length > 0
              ? parsed.filter.gearTiers
              : createDefaultGearTiers(),
          baseLists: parsed.filter?.baseLists ?? {},
          hiddenItemsStyle: parsed.filter?.hiddenItemsStyle,
          stylePresets: Array.isArray(parsed.filter?.stylePresets)
            ? parsed.filter.stylePresets
            : createDefaultStylePresets()
        }
      };
    } catch {
      this.config = createDefaultConfig();
    }
    return this.config;
  }

  get(): AppConfig {
    return this.config;
  }

  /**
   * Returns a sanitized config safe for sending to the browser UI.
   */
  getPublicConfig(): Omit<AppConfig, 'poeSessId'> & { hasPoeSessId: boolean } {
    const { poeSessId, ...rest } = this.config;
    return {
      ...rest,
      hasPoeSessId: Boolean(poeSessId && poeSessId.trim().length > 0)
    };
  }

  async update(patch: Partial<AppConfig> & { clearPoeSessId?: boolean }): Promise<AppConfig> {
    const next: AppConfig = {
      ...this.config,
      ...patch,
      filter: {
        ...this.config.filter,
        ...(patch.filter ?? {}),
          tiers: patch.filter?.tiers ?? this.config.filter.tiers,
          levelStages:
            Array.isArray(patch.filter?.levelStages) && patch.filter.levelStages.length > 0
              ? patch.filter.levelStages
              : this.config.filter.levelStages.length > 0
                ? this.config.filter.levelStages
                : createDefaultLevelStages(patch.filter?.strictness ?? this.config.filter.strictness),
        groupRules: patch.filter?.groupRules ?? this.config.filter.groupRules,
        itemRules: patch.filter?.itemRules ?? this.config.filter.itemRules,
        gearRules: patch.filter?.gearRules
          ? {
              ...createDefaultGearRules(),
              ...(this.config.filter.gearRules ?? {}),
              ...patch.filter.gearRules
            }
          : (this.config.filter.gearRules ?? createDefaultGearRules()),
        gearTiers:
          Array.isArray(patch.filter?.gearTiers) && patch.filter.gearTiers.length > 0
            ? patch.filter.gearTiers
            : (this.config.filter.gearTiers ?? createDefaultGearTiers()),
        baseLists: patch.filter?.baseLists ?? this.config.filter.baseLists ?? {},
        hiddenItemsStyle:
          patch.filter && 'hiddenItemsStyle' in patch.filter
            ? patch.filter.hiddenItemsStyle
            : this.config.filter.hiddenItemsStyle,
        stylePresets:
          patch.filter?.stylePresets ?? this.config.filter.stylePresets ?? createDefaultStylePresets(),
        useTierListMode:
          patch.filter?.useTierListMode ?? this.config.filter.useTierListMode ?? false,
        tierListStyles:
          patch.filter?.tierListStyles ?? this.config.filter.tierListStyles ?? {}
      }
    };

    if (patch.clearPoeSessId) {
      next.poeSessId = '';
    } else if (typeof patch.poeSessId === 'string' && patch.poeSessId.trim().length > 0) {
      next.poeSessId = patch.poeSessId.trim();
    } else {
      next.poeSessId = this.config.poeSessId;
    }

    await this.save(next);
    this.config = next;
    return this.config;
  }

  private async save(config: AppConfig): Promise<void> {
    await fs.mkdir(path.dirname(this.configPath), { recursive: true });
    await fs.writeFile(this.configPath, JSON.stringify(config, null, 2), 'utf8');
  }
}
