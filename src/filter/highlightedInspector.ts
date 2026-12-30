import type {
  AppConfig,
  FilterEffectColor,
  MarketItem,
  MarketSnapshot,
  MinimapShape,
  RgbaColor
} from '../config/types.js';
import { buildMarketFilter } from './filterGenerator.js';

export interface ParsedFilterStyle {
  fontSize: number;
  textColor: RgbaColor;
  borderColor: RgbaColor;
  backgroundColor: RgbaColor;
  playEffect?: string;
  minimapIcon?: { size: 0 | 1 | 2; color: FilterEffectColor; shape: MinimapShape };
  alertSound?: { id: number; volume: number };
  disableDropSound?: boolean;
}

export interface ParsedFilterBlock {
  section: string;
  comment: string;
  action: 'Show' | 'Hide';
  conditions: string[];
  style: ParsedFilterStyle;
  isHighlighted: boolean;
}

export interface ItemInGameEvaluation {
  action: 'Show' | 'Hide';
  isHighlighted: boolean;
  reason: string;
  style: ParsedFilterStyle;
}

export interface StaticHighlightRule {
  section: string;
  comment: string;
  conditions: string[];
  style: ParsedFilterStyle;
}

const DEFAULT_STYLE: ParsedFilterStyle = {
  fontSize: 32,
  textColor: [200, 200, 200, 255],
  borderColor: [100, 100, 100, 200],
  backgroundColor: [16, 16, 20, 220]
};

function parseRgba(raw: string): RgbaColor | null {
  const parts = raw.trim().split(/\s+/).map(Number);
  if (parts.length < 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return [parts[0], parts[1], parts[2], parts.length >= 4 ? parts[3] : 255];
}

function extractQuotedTokens(raw: string): string[] {
  const tokens: string[] = [];
  const regex = /"([^"]*)"/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    tokens.push(match[1]);
  }
  return tokens;
}

function compareNumber(actual: number, op: string, target: number): boolean {
  switch (op) {
    case '==':
    case '=':
      return actual === target;
    case '!=':
      return actual !== target;
    case '>=':
      return actual >= target;
    case '<=':
      return actual <= target;
    case '>':
      return actual > target;
    case '<':
      return actual < target;
    default:
      return false;
  }
}

export function parseFilterBlocks(filterText: string): ParsedFilterBlock[] {
  const lines = filterText.split(/\r?\n/);
  const blocks: ParsedFilterBlock[] = [];

  let currentSection = '';
  let pendingComment = '';
  let currentBlock: {
    section: string;
    comment: string;
    action: 'Show' | 'Hide';
    conditions: string[];
    style: ParsedFilterStyle;
  } | null = null;

  const flush = () => {
    if (!currentBlock) return;
    const isHighlighted =
      currentBlock.action === 'Show' &&
      Boolean(
        currentBlock.style.playEffect ||
          currentBlock.style.minimapIcon ||
          currentBlock.style.fontSize >= 36
      );
    blocks.push({ ...currentBlock, isHighlighted });
    currentBlock = null;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flush();
      continue;
    }

    if (trimmed.startsWith('#')) {
      flush();
      const text = trimmed.replace(/^#+\s*/, '');
      if (text.startsWith('--- SECTION ')) {
        currentSection = text.replace(/^-+\s*/, '').replace(/\s*-+$/, '');
        pendingComment = '';
      } else if (!text.startsWith('====')) {
        pendingComment = text;
      }
      continue;
    }

    if (trimmed === 'Show' || trimmed === 'Hide') {
      flush();
      currentBlock = {
        section: currentSection,
        comment: pendingComment,
        action: trimmed,
        conditions: [],
        style: {
          ...DEFAULT_STYLE,
          textColor: [...DEFAULT_STYLE.textColor] as RgbaColor,
          borderColor: [...DEFAULT_STYLE.borderColor] as RgbaColor,
          backgroundColor: [...DEFAULT_STYLE.backgroundColor] as RgbaColor
        }
      };
      pendingComment = '';
      continue;
    }

    if (!currentBlock) continue;

    if (trimmed.startsWith('SetFontSize ')) {
      const n = Number(trimmed.slice('SetFontSize '.length).trim());
      if (Number.isFinite(n)) currentBlock.style.fontSize = n;
    } else if (trimmed.startsWith('SetTextColor ')) {
      const rgba = parseRgba(trimmed.slice('SetTextColor '.length));
      if (rgba) currentBlock.style.textColor = rgba;
    } else if (trimmed.startsWith('SetBorderColor ')) {
      const rgba = parseRgba(trimmed.slice('SetBorderColor '.length));
      if (rgba) currentBlock.style.borderColor = rgba;
    } else if (trimmed.startsWith('SetBackgroundColor ')) {
      const rgba = parseRgba(trimmed.slice('SetBackgroundColor '.length));
      if (rgba) currentBlock.style.backgroundColor = rgba;
    } else if (trimmed.startsWith('PlayEffect ')) {
      currentBlock.style.playEffect = trimmed.slice('PlayEffect '.length).trim();
    } else if (trimmed.startsWith('MinimapIcon ')) {
      const parts = trimmed.slice('MinimapIcon '.length).trim().split(/\s+/);
      if (parts.length >= 3) {
        const sizeNum = Number(parts[0]);
        const size = (sizeNum === 0 || sizeNum === 1 || sizeNum === 2 ? sizeNum : 1) as 0 | 1 | 2;
        currentBlock.style.minimapIcon = {
          size,
          color: parts[1] as FilterEffectColor,
          shape: parts[2] as MinimapShape
        };
      }
    } else if (trimmed.startsWith('PlayAlertSound ')) {
      const parts = trimmed.slice('PlayAlertSound '.length).trim().split(/\s+/).map(Number);
      if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
        currentBlock.style.alertSound = { id: parts[0], volume: parts[1] };
      }
    } else if (trimmed === 'DisableDropSound') {
      currentBlock.style.disableDropSound = true;
    } else {
      currentBlock.conditions.push(trimmed);
    }
  }

  flush();
  return blocks;
}

function guessItemClasses(item: MarketItem): Set<string> {
  const classes = new Set<string>();
  const base = item.baseType.trim().toLowerCase();

  if (item.category === 'uncut_gems' || item.category === 'lineage_gems' || item.itemKind === 'gem') {
    if (base.includes('support')) {
      classes.add('support gems');
    } else {
      classes.add('skill gems');
    }
  } else if (item.category === 'fragments') {
    classes.add('map fragments');
    classes.add('stackable currency');
  } else if (
    item.category === 'currency' ||
    item.category === 'essences' ||
    item.category === 'runes' ||
    item.category === 'soul_cores' ||
    item.category === 'delirium' ||
    item.category === 'breach' ||
    item.category === 'ritual' ||
    item.category === 'expedition' ||
    item.category === 'abyss' ||
    item.itemKind === 'currency'
  ) {
    classes.add('stackable currency');
  }

  if (item.rawCategory === 'map' && item.itemKind === 'unique') {
    classes.add('tablet');
  }

  return classes;
}

function guessItemRarity(item: MarketItem): string {
  if (item.itemKind === 'unique') return 'unique';
  if (item.category === 'uncut_gems' || item.category === 'lineage_gems' || item.itemKind === 'gem') return 'gem';
  if (
    item.category === 'currency' ||
    item.category === 'fragments' ||
    item.category === 'essences' ||
    item.category === 'runes' ||
    item.category === 'soul_cores' ||
    item.category === 'delirium' ||
    item.category === 'breach' ||
    item.category === 'ritual' ||
    item.category === 'expedition' ||
    item.category === 'abyss' ||
    item.itemKind === 'currency'
  ) {
    return 'currency';
  }
  return 'normal';
}

function itemMatchesBlock(
  item: MarketItem,
  block: ParsedFilterBlock,
  areaLevel: number
): boolean {
  const itemBaseLower = item.baseType.trim().toLowerCase();
  const itemRarity = guessItemRarity(item);
  const itemClasses = guessItemClasses(item);

  for (const cond of block.conditions) {
    if (cond.startsWith('BaseType ')) {
      const rest = cond.slice('BaseType '.length).trim();
      const isExact = rest.startsWith('==');
      const tokens = extractQuotedTokens(isExact ? rest.slice(2) : rest).map((t) => t.toLowerCase());
      if (tokens.length === 0) return false;
      const matched = isExact
        ? tokens.includes(itemBaseLower)
        : tokens.some((tok) => itemBaseLower.includes(tok));
      if (!matched) return false;
      continue;
    }

    if (cond.startsWith('Class ')) {
      const rest = cond.slice('Class '.length).trim();
      const isExact = rest.startsWith('==');
      const tokens = extractQuotedTokens(isExact ? rest.slice(2) : rest).map((t) => t.toLowerCase());
      if (tokens.length === 0 || itemClasses.size === 0) return false;
      const matched = isExact
        ? tokens.some((tok) => itemClasses.has(tok))
        : tokens.some((tok) => Array.from(itemClasses).some((c) => c.includes(tok)));
      if (!matched) return false;
      continue;
    }

    const rarityMatch = cond.match(/^Rarity\s*(==|=|!=)\s*(\w+)/i);
    if (rarityMatch) {
      const op = rarityMatch[1];
      const target = rarityMatch[2].toLowerCase();
      if (op === '!=' ? itemRarity === target : itemRarity !== target) return false;
      continue;
    }

    const areaMatch = cond.match(/^AreaLevel\s*(==|=|!=|>=|<=|>|<)\s*(\d+)/i);
    if (areaMatch) {
      if (!compareNumber(areaLevel, areaMatch[1], Number(areaMatch[2]))) return false;
      continue;
    }

    const gemMatch = cond.match(/^GemLevel\s*(==|=|!=|>=|<=|>|<)\s*(\d+)/i);
    if (gemMatch) {
      if (typeof item.gemLevel !== 'number') return false;
      if (!compareNumber(item.gemLevel, gemMatch[1], Number(gemMatch[2]))) return false;
      continue;
    }

    const stackMatch = cond.match(/^StackSize\s*(==|=|!=|>=|<=|>|<)\s*(\d+)/i);
    if (stackMatch) {
      // Single drop evaluation: assume StackSize == 1
      if (!compareNumber(1, stackMatch[1], Number(stackMatch[2]))) return false;
      continue;
    }

    // Conditions like ItemLevel, Quality, Sockets, WaystoneTier, UnidentifiedItemTier, etc.
    // do not apply to single market-item catalog evaluation.
    return false;
  }

  return true;
}

export function formatFriendlyReason(comment: string, action: 'Show' | 'Hide', isHighlighted: boolean): string {
  if (!comment) {
    if (action === 'Hide') return 'Скрыто фильтром';
    return isHighlighted ? 'Подсвечено фильтром' : 'Показывается (обычно)';
  }
  return comment;
}

export function evaluateMarketItemsInFilter(
  items: MarketItem[],
  blocks: ParsedFilterBlock[],
  areaLevel = 80
): Map<string, ItemInGameEvaluation> {
  const result = new Map<string, ItemInGameEvaluation>();

  for (const item of items) {
    let matched: ParsedFilterBlock | null = null;
    for (const block of blocks) {
      if (itemMatchesBlock(item, block, areaLevel)) {
        matched = block;
        break;
      }
    }

    if (!matched) {
      result.set(item.id, {
        action: 'Show',
        isHighlighted: false,
        reason: 'Показывается по умолчанию (без правила)',
        style: DEFAULT_STYLE
      });
    } else {
      result.set(item.id, {
        action: matched.action,
        isHighlighted: matched.isHighlighted,
        reason: formatFriendlyReason(matched.comment, matched.action, matched.isHighlighted),
        style: matched.style
      });
    }
  }

  return result;
}

export function extractStaticHighlightRules(blocks: ParsedFilterBlock[]): StaticHighlightRule[] {
  const seen = new Set<string>();
  const rules: StaticHighlightRule[] = [];

  for (const block of blocks) {
    if (block.action !== 'Show' || !block.isHighlighted) continue;

    const isSection0 = block.section.startsWith('SECTION 0');
    const isSection4 = block.section.startsWith('SECTION 4');
    const isSpecialFallback =
      block.comment.includes('Unique Tablets') ||
      block.comment.includes('All Essences Fallback') ||
      block.comment.includes('All Map Fragments Fallback') ||
      block.comment.includes('Unpriced / Newly added Uniques') ||
      block.comment.includes('All Uncut Gems Level 20') ||
      block.comment.includes('Uncut Skill Gems Level 15+') ||
      block.comment.includes('Uncut Support Gems Level 4+') ||
      block.comment.includes('All Uncut Skill / Support / Spirit Gems (Exact');

    if (!isSection0 && !isSection4 && !isSpecialFallback) continue;

    const key = `${block.comment}|${block.conditions.join(';')}`;
    if (seen.has(key)) continue;
    seen.add(key);

    rules.push({
      section: block.section,
      comment: block.comment || block.conditions.join(' • '),
      conditions: block.conditions,
      style: block.style
    });
  }

  return rules;
}

export function inspectActiveFilterHighlights(
  config: AppConfig,
  snapshot: MarketSnapshot,
  areaLevel = 80
): {
  filterText: string;
  evaluations: Map<string, ItemInGameEvaluation>;
  staticRules: StaticHighlightRule[];
  highlightedCount: number;
} {
  const built = buildMarketFilter(config, snapshot);
  const blocks = parseFilterBlocks(built.filterText);
  const evaluations = evaluateMarketItemsInFilter(snapshot.items, blocks, areaLevel);
  const staticRules = extractStaticHighlightRules(blocks);

  let highlightedCount = 0;
  for (const ev of evaluations.values()) {
    if (ev.isHighlighted) highlightedCount += 1;
  }

  return {
    filterText: built.filterText,
    evaluations,
    staticRules,
    highlightedCount
  };
}
