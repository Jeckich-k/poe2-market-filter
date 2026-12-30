import fs from 'node:fs/promises';
import path from 'node:path';
import type { MarketItem } from '../config/types.js';
import { fetchJson } from './httpClient.js';

interface Trade2ItemsGroup {
  id: string;
  label: string;
  entries: Array<{
    name?: string;
    type?: string;
    text?: string;
    flags?: { unique?: boolean };
  }>;
}

export interface OfficialItemCatalog {
  updatedAt: string;
  validBaseTypes: string[];
  uniqueBasesByName: Record<string, string[]>;
  baseTypesByGroup?: Record<string, string[]>;
  ruBaseTypes?: Record<string, string>;
  ruUniqueNames?: Record<string, string>;
}

export interface CompiledCatalog {
  validBaseTypes: Set<string>;
  uniqueBasesByName: Map<string, string[]>;
  baseTypesByGroup: Map<string, string[]>;
  ruBaseTypes: Map<string, string>;
  ruUniqueNames: Map<string, string>;
}

const UNCUT_GEM_RU_NAMES: Record<string, string> = {
  'Uncut Skill Gem': 'Неогранённый камень умений',
  'Uncut Support Gem': 'Неогранённый камень поддержки',
  'Uncut Spirit Gem': 'Неогранённый камень духа'
};

const PLACEHOLDER_UNIQUE_NAME_RE = /^(incomplete|placeholder|tbd|unknown|test)$/i;

function isPlaceholderItemName(name: string): boolean {
  return PLACEHOLDER_UNIQUE_NAME_RE.test(name.trim());
}

export function compileCatalog(catalog: OfficialItemCatalog): CompiledCatalog {
  return {
    validBaseTypes: new Set(catalog.validBaseTypes),
    uniqueBasesByName: new Map(
      Object.entries(catalog.uniqueBasesByName)
        .filter(([name]) => !isPlaceholderItemName(name))
        .map(([name, bases]) => [name.toLowerCase(), bases])
    ),
    baseTypesByGroup: new Map(
      Object.entries(catalog.baseTypesByGroup ?? {})
    ),
    ruBaseTypes: new Map(
      Object.entries(catalog.ruBaseTypes ?? {}).map(([en, ru]) => [en.toLowerCase(), ru])
    ),
    ruUniqueNames: new Map(
      Object.entries(catalog.ruUniqueNames ?? {}).map(([en, ru]) => [en.toLowerCase(), ru])
    )
  };
}

/**
 * Reconciles market prices against the live official PoE 2 Trade2 items catalog so stale
 * renames/removals (e.g., Rune of Acrobatics or old Unique base types) never break .filter loading.
 */
export function reconcileWithOfficialCatalog(
  items: MarketItem[],
  compiled: CompiledCatalog
): { items: MarketItem[]; removedLegacyCount: number } {
  const reconciled: MarketItem[] = [];
  let removedLegacyCount = 0;

  for (const item of items) {
    if (item.category === 'uncut_gems') {
      if (compiled.validBaseTypes.has(item.baseType)) {
        const ruGemBase = UNCUT_GEM_RU_NAMES[item.baseType] ?? compiled.ruBaseTypes.get(item.baseType.toLowerCase());
        const ruName =
          ruGemBase && typeof item.gemLevel === 'number'
            ? `${ruGemBase} (Уровень ${item.gemLevel})`
            : ruGemBase;
        reconciled.push({
          ...item,
          ruBaseType: ruGemBase,
          ruName,
          verifiedInGame: true
        });
      } else {
        removedLegacyCount += 1;
      }
      continue;
    }

    if (item.itemKind === 'unique') {
      if (isPlaceholderItemName(item.name)) {
        removedLegacyCount += 1;
        continue;
      }
      const officialBases = compiled.uniqueBasesByName.get(item.name.trim().toLowerCase());
      const ruUniqueName = compiled.ruUniqueNames.get(item.name.trim().toLowerCase());
      if (officialBases && officialBases.length > 0) {
        for (const officialBase of officialBases) {
          const ruBaseType = compiled.ruBaseTypes.get(officialBase.toLowerCase());
          reconciled.push({
            ...item,
            id: officialBases.length > 1 ? `${item.id}:${officialBase}` : item.id,
            baseType: officialBase,
            ruName: ruUniqueName ?? item.ruName,
            ruBaseType: ruBaseType ?? item.ruBaseType,
            verifiedInGame: true
          });
        }
      } else if (compiled.validBaseTypes.has(item.baseType)) {
        const ruBaseType = compiled.ruBaseTypes.get(item.baseType.toLowerCase());
        reconciled.push({
          ...item,
          ruName: ruUniqueName ?? item.ruName,
          ruBaseType: ruBaseType ?? item.ruBaseType,
          verifiedInGame: true
        });
      } else {
        removedLegacyCount += 1;
      }
      continue;
    }

    if (compiled.validBaseTypes.has(item.baseType)) {
      const ruBaseType = compiled.ruBaseTypes.get(item.baseType.toLowerCase());
      reconciled.push({
        ...item,
        ruName: ruBaseType ?? item.ruName,
        ruBaseType: ruBaseType ?? item.ruBaseType,
        verifiedInGame: true
      });
    } else {
      removedLegacyCount += 1;
    }
  }

  return { items: reconciled, removedLegacyCount };
}

export class OfficialItemCatalogClient {
  private readonly cachePath: string;
  private memoryCache: CompiledCatalog | null = null;

  constructor(dataDir = path.resolve(process.cwd(), 'data')) {
    this.cachePath = path.join(dataDir, 'cache', 'trade2-items.json');
  }

  async getCatalog(forceRefresh = false): Promise<CompiledCatalog | null> {
    if (!forceRefresh && this.memoryCache) {
      return this.memoryCache;
    }

    if (!forceRefresh) {
      try {
        const raw = await fs.readFile(this.cachePath, 'utf8');
        const cached = JSON.parse(raw) as OfficialItemCatalog;
        const ageHours = (Date.now() - Date.parse(cached.updatedAt)) / 3_600_000;
        if (
          Number.isFinite(ageHours) &&
          ageHours < 1 &&
          cached.validBaseTypes.length > 0 &&
          cached.ruBaseTypes &&
          Object.keys(cached.ruBaseTypes).length > 0 &&
          cached.baseTypesByGroup &&
          Object.keys(cached.baseTypesByGroup).length > 0
        ) {
          this.memoryCache = compileCatalog(cached);
          return this.memoryCache;
        }
      } catch {
        // cache miss
      }
    }

    try {
      const [res, ruRes] = await Promise.all([
        fetchJson<{ result: Trade2ItemsGroup[] }>(
          'https://www.pathofexile.com/api/trade2/data/items'
        ),
        fetchJson<{ result: Trade2ItemsGroup[] }>(
          'https://ru.pathofexile.com/api/trade2/data/items'
        ).catch(() => null)
      ]);

      const validBaseTypes = new Set<string>();
      const uniqueMap = new Map<string, Set<string>>();
      const baseGroupSets = new Map<string, Set<string>>();
      const trackedBaseGroups = new Set(['weapon', 'armour', 'accessory', 'flask', 'jewel']);
      const ruBaseTypes: Record<string, string> = {};
      const ruUniqueNames: Record<string, string> = {};
      const ruGroupsById = new Map((ruRes?.result ?? []).map((g) => [g.id, g]));

      for (const group of res.result ?? []) {
        const enEntries = group.entries ?? [];
        const ruEntries = ruGroupsById.get(group.id)?.entries ?? [];

        for (const entry of enEntries) {
          const baseName = entry.type ?? (!entry.flags?.unique ? entry.text : undefined);
          if (baseName) {
            validBaseTypes.add(baseName);
            if (!entry.flags?.unique && trackedBaseGroups.has(group.id)) {
              const gSet = baseGroupSets.get(group.id) ?? new Set<string>();
              gSet.add(baseName);
              baseGroupSets.set(group.id, gSet);
            }
          }

          if (entry.flags?.unique && entry.name && entry.type && !isPlaceholderItemName(entry.name)) {
            const set = uniqueMap.get(entry.name) ?? new Set<string>();
            set.add(entry.type);
            uniqueMap.set(entry.name, set);
          }
        }

        // Align EN <-> RU unique entries (1:1 per group)
        const enUniques = enEntries.filter((e) => e.flags?.unique);
        const ruUniques = ruEntries.filter((e) => e.flags?.unique);
        if (enUniques.length > 0 && enUniques.length === ruUniques.length) {
          for (let i = 0; i < enUniques.length; i += 1) {
            const eu = enUniques[i];
            const ru = ruUniques[i];
            if (eu.name && ru.name) ruUniqueNames[eu.name] = ru.name;
            if (eu.type && ru.type) ruBaseTypes[eu.type] = ru.type;
          }
        }

        // Align EN <-> RU non-unique entries
        const enNonUniques = enEntries.filter((e) => !e.flags?.unique);
        const ruNonUniques = ruEntries.filter((e) => !e.flags?.unique);
        if (enNonUniques.length > 0 && enNonUniques.length === ruNonUniques.length) {
          for (let i = 0; i < enNonUniques.length; i += 1) {
            const enKey = enNonUniques[i].type ?? enNonUniques[i].text;
            const ruVal = ruNonUniques[i].type ?? ruNonUniques[i].text;
            if (enKey && ruVal) ruBaseTypes[enKey] = ruVal;
          }
        } else if (group.id === 'gem' && enNonUniques.length > 0 && ruNonUniques.length > 0) {
          // Gem group differs by 1 early entry; align Lineage/Support tail entries from end
          const offset = ruNonUniques.length - enNonUniques.length;
          for (let i = 100; i < enNonUniques.length; i += 1) {
            const ruIdx = i + offset;
            if (ruIdx < 0 || ruIdx >= ruNonUniques.length) continue;
            const enKey = enNonUniques[i].type ?? enNonUniques[i].text;
            const ruVal = ruNonUniques[ruIdx].type ?? ruNonUniques[ruIdx].text;
            if (enKey && ruVal && !/^Uncut /i.test(enKey)) {
              ruBaseTypes[enKey] = ruVal;
            }
          }
        }
      }

      for (const [enGem, ruGem] of Object.entries(UNCUT_GEM_RU_NAMES)) {
        ruBaseTypes[enGem] = ruGem;
      }

      const baseTypesByGroup: Record<string, string[]> = {};
      for (const [groupId, set] of baseGroupSets.entries()) {
        baseTypesByGroup[groupId] = Array.from(set).sort((a, b) => {
          const ar = /^rune(?:forged|mastered)\s+/i.test(a) ? 1 : 0;
          const br = /^rune(?:forged|mastered)\s+/i.test(b) ? 1 : 0;
          if (ar !== br) return ar - br;
          return a.localeCompare(b);
        });
      }

      const serialized: OfficialItemCatalog = {
        updatedAt: new Date().toISOString(),
        validBaseTypes: Array.from(validBaseTypes),
        uniqueBasesByName: Object.fromEntries(
          Array.from(uniqueMap.entries()).map(([k, v]) => [k, Array.from(v)])
        ),
        baseTypesByGroup,
        ruBaseTypes,
        ruUniqueNames
      };

      await fs.mkdir(path.dirname(this.cachePath), { recursive: true });
      await fs.writeFile(this.cachePath, JSON.stringify(serialized), 'utf8');

      this.memoryCache = compileCatalog(serialized);
      return this.memoryCache;
    } catch {
      // Fallback to stale cache if offline
      try {
        const raw = await fs.readFile(this.cachePath, 'utf8');
        const stale = JSON.parse(raw) as OfficialItemCatalog;
        this.memoryCache = compileCatalog(stale);
        return this.memoryCache;
      } catch {
        return null;
      }
    }
  }
}
