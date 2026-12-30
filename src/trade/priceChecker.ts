import crypto from 'node:crypto';
import type {
  AppConfig,
  MarketComparisonMatch,
  MarketSnapshot,
  PriceCheckResult,
  TierId
} from '../config/types.js';
import { groupUniquesByBaseType, resolveTier } from '../filter/tierResolver.js';
import { parsePoeItemText } from '../parser/itemParser.js';
import { Trade2Client } from './trade2Client.js';

/**
 * Evaluates a copied PoE 2 item against cached market snapshots and prepares Trade2 search links.
 */
export function evaluateItemPrice(
  rawText: string,
  snapshot: MarketSnapshot | null,
  config: AppConfig,
  tradeClient: Trade2Client,
  source: 'clipboard' | 'manual'
): PriceCheckResult | null {
  const parsed = parsePoeItemText(rawText);
  if (!parsed) return null;

  const marketMatches: MarketComparisonMatch[] = [];
  const notes: string[] = [];
  let assignedFilterTier: TierId | undefined;
  let ambiguousUniqueGroup;

  if (snapshot) {
    const nameLower = parsed.name.trim().toLowerCase();
    const baseLower = parsed.baseType.trim().toLowerCase();

    // 1. Uncut Gem match (baseType + itemLevel)
    if (baseLower.startsWith('uncut ') && parsed.itemLevel) {
      const gemMatch = snapshot.items.find(
        (i) =>
          i.category === 'uncut_gems' &&
          i.baseType.toLowerCase() === baseLower &&
          i.gemLevel === parsed.itemLevel
      );
      if (gemMatch) {
        marketMatches.push({
          item: gemMatch,
          matchType: 'uncut_gem_level'
        });
      }
    }

    // 2. Exact name match (Currency, Fragments, Runes, Soul Cores, identified Uniques)
    for (const item of snapshot.items) {
      const itemNameLower = item.name.trim().toLowerCase();
      if (itemNameLower === nameLower || (parsed.rarity === 'Currency' && itemNameLower === baseLower)) {
        const stackMultiplier = parsed.stackSize?.current ?? 1;
        marketMatches.push({
          item,
          matchType: 'exact_name',
          stackTotalExalted: stackMultiplier > 1 ? item.exaltedValue * stackMultiplier : undefined,
          stackTotalDivine: stackMultiplier > 1 ? item.divineValue * stackMultiplier : undefined
        });
      }
    }

    // 3. Unique BaseType group check (especially for Unidentified Uniques or shared bases)
    if (parsed.rarity === 'Unique') {
      const groups = groupUniquesByBaseType(snapshot.items, config.filter.tiers, snapshot.rates);
      const group = groups.find((g) => g.baseType.toLowerCase() === baseLower);
      if (group) {
        ambiguousUniqueGroup = group;
        assignedFilterTier = group.assignedTier;

        if (parsed.unidentified) {
          notes.push(
            `Unidentified Unique on base "${group.baseType}" — possible values up to ${group.maxExaltedValue.toFixed(1)} Ex.`
          );
          for (const u of group.uniques) {
            const found = snapshot.items.find(
              (i) => i.itemKind === 'unique' && i.name === u.name
            );
            if (found && !marketMatches.some((m) => m.item.id === found.id)) {
              marketMatches.push({
                item: found,
                matchType: 'base_type_unique'
              });
            }
          }
        } else if (group.isAmbiguous) {
          notes.push(
            `BaseType "${group.baseType}" is shared by ${group.uniques.length} uniques; loot filter uses max price (${group.assignedTier}-Tier).`
          );
        }
      }
    }

    if (!assignedFilterTier && marketMatches.length > 0) {
      assignedFilterTier = resolveTier(
        marketMatches[0].item.exaltedValue,
        config.filter.tiers,
        snapshot.rates
      );
    }
  } else {
    notes.push('Market snapshot not loaded yet — sync market prices first.');
  }

  if (parsed.rarity === 'Rare' || parsed.rarity === 'Magic') {
    notes.push(
      'Rare/Magic item value depends on modifiers — use "Search Trade2 by Mods" below to compare live listings.'
    );
  }

  const queryPayload = tradeClient.buildQueryPayload(parsed, []);
  const tradeSearchUrl = tradeClient.buildWebSearchUrl(config.league, queryPayload);

  return {
    id: crypto.randomUUID(),
    checkedAt: new Date().toISOString(),
    source,
    parsed,
    marketMatches,
    ambiguousUniqueGroup,
    tradeSearchUrl,
    assignedFilterTier,
    notes
  };
}
