import type { ParsedMod, ParsedPoeItem } from '../config/types.js';

const SECTION_DIVIDER = '--------';

const RARITY_MAP: Record<string, ParsedPoeItem['rarity']> = {
  normal: 'Normal',
  magic: 'Magic',
  rare: 'Rare',
  unique: 'Unique',
  currency: 'Currency',
  gem: 'Gem',
  обычный: 'Normal',
  волшебный: 'Magic',
  редкий: 'Rare',
  уникальный: 'Unique',
  валюта: 'Currency',
  камень: 'Gem'
};

export function isPoeItemText(text: string): boolean {
  const trimmed = text.trim();
  return (
    (trimmed.includes('Item Class:') || trimmed.includes('Класс предмета:')) &&
    (trimmed.includes('Rarity:') || trimmed.includes('Редкость:'))
  );
}

/**
 * Normalizes a numeric modifier line into a Trade2 stat template (`#` placeholders).
 */
export function normalizeModText(line: string): { template: string; numbers: number[] } {
  const numbers: number[] = [];
  const cleaned = line
    .replace(/\s*\((?:implicit|enchant|rune|fractured|desecrated|crafted|scourge)\)\s*$/i, '')
    .trim();

  const template = cleaned.replace(/[+-]?\d+(?:\.\d+)?/g, (match) => {
    const num = Number.parseFloat(match);
    if (!Number.isNaN(num)) numbers.push(num);
    return match.startsWith('+') ? '+#' : '#';
  });

  return { template, numbers };
}

function detectModSection(rawLine: string): ParsedMod['section'] {
  if (/\(implicit\)/i.test(rawLine)) return 'implicit';
  if (/\(enchant\)/i.test(rawLine)) return 'enchant';
  if (/\(rune\)/i.test(rawLine)) return 'rune';
  if (/\(fractured\)/i.test(rawLine)) return 'fractured';
  if (/\(desecrated\)/i.test(rawLine)) return 'desecrated';
  return 'explicit';
}

function isNonModMetadataLine(line: string): boolean {
  return (
    line.startsWith('{') ||
    line.startsWith('Requirements:') ||
    line.startsWith('Требования:') ||
    line.startsWith('Item Level:') ||
    line.startsWith('Уровень предмета:') ||
    line.startsWith('Waystone Tier:') ||
    line.startsWith('Level:') ||
    line.startsWith('Уровень:') ||
    line.startsWith('Sockets:') ||
    line.startsWith('Гнезда:') ||
    line.startsWith('Quality:') ||
    line.startsWith('Качество:') ||
    line.startsWith('Stack Size:') ||
    line.startsWith('Размер стопки:') ||
    line.startsWith('Armour:') ||
    line.startsWith('Evasion Rating:') ||
    line.startsWith('Energy Shield:') ||
    line.startsWith('Physical Damage:') ||
    line.startsWith('Elemental Damage:') ||
    line.startsWith('Critical Hit Chance:') ||
    line.startsWith('Attacks per Second:') ||
    line.startsWith('Spirit:') ||
    line.startsWith('Charm Slots:') ||
    line.startsWith('Note:') ||
    /^(Corrupted|Mirrored|Unidentified|Split|Осквернено|Отражено|Неопознано)$/i.test(line) ||
    /^(Str|Dex|Int|Level):\s*\d+/i.test(line)
  );
}

/**
 * Parses PoE 2 Ctrl+C / Ctrl+Alt+C item clipboard text into structured fields and modifiers.
 */
export function parsePoeItemText(rawText: string): ParsedPoeItem | null {
  if (!isPoeItemText(rawText)) {
    return null;
  }

  const sections = rawText
    .replace(/\r\n/g, '\n')
    .split(SECTION_DIVIDER)
    .map((s) =>
      s
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
    )
    .filter((s) => s.length > 0);

  if (sections.length === 0) return null;

  const headerLines = sections[0];
  let itemClass = '';
  let rarity: ParsedPoeItem['rarity'] = 'Unknown';
  const nameLines: string[] = [];

  for (const line of headerLines) {
    const classMatch = /^(?:Item Class|Класс предмета):\s*(.+)$/i.exec(line);
    if (classMatch) {
      itemClass = classMatch[1].trim();
      continue;
    }

    const rarityMatch = /^(?:Rarity|Редкость):\s*(.+)$/i.exec(line);
    if (rarityMatch) {
      rarity = RARITY_MAP[rarityMatch[1].trim().toLowerCase()] ?? 'Unknown';
      continue;
    }

    nameLines.push(line);
  }

  let name = nameLines[0] ?? '';
  let baseType = nameLines[1] ?? nameLines[0] ?? '';
  if ((rarity === 'Normal' || rarity === 'Magic' || rarity === 'Currency' || rarity === 'Gem') && nameLines.length === 1) {
    baseType = nameLines[0];
  }

  let itemLevel: number | null = null;
  let quality: number | null = null;
  let sockets: string | null = null;
  let stackSize: { current: number; max: number } | null = null;
  let gemLevel: number | null = null;
  let waystoneTier: number | null = null;
  let corrupted = false;
  let mirrored = false;
  let unidentified = false;
  const mods: ParsedMod[] = [];

  let seenItemLevel = false;

  for (let sIdx = 1; sIdx < sections.length; sIdx += 1) {
    const lines = sections[sIdx];
    const joined = lines.join(' ');

    if (lines.some((l) => /^(Unidentified|Неопознано)$/i.test(l))) {
      unidentified = true;
    }
    if (lines.some((l) => /^(Corrupted|Осквернено)$/i.test(l))) {
      corrupted = true;
    }
    if (lines.some((l) => /^(Mirrored|Отражено)$/i.test(l))) {
      mirrored = true;
    }

    // Flavor text on uniques comes in its own trailing quote section or after lore
    const looksLikeFlavorText =
      rarity === 'Unique' &&
      sIdx === sections.length - 1 &&
      lines.some((l) => l.startsWith('"') || l.startsWith('«'));

    if (looksLikeFlavorText) continue;

    // Tutorial / currency description section check
    if (rarity === 'Currency' && sIdx > 1 && lines.some((l) => l.includes('Right click') || l.includes('Shift click'))) {
      continue;
    }

    for (const line of lines) {
      const ilvlMatch = /^(?:Item Level|Уровень предмета):\s*(\d+)/i.exec(line);
      if (ilvlMatch) {
        itemLevel = Number.parseInt(ilvlMatch[1], 10);
        seenItemLevel = true;
        continue;
      }

      const qualMatch = /^(?:Quality|Качество):\s*\+?(\d+)%/i.exec(line);
      if (qualMatch) {
        quality = Number.parseInt(qualMatch[1], 10);
        continue;
      }

      const sockMatch = /^(?:Sockets|Гнезда):\s*(.+)$/i.exec(line);
      if (sockMatch) {
        sockets = sockMatch[1].trim();
        continue;
      }

      const stackMatch = /^(?:Stack Size|Размер стопки):\s*([\d,]+)\s*\/\s*([\d,]+)/i.exec(line);
      if (stackMatch) {
        stackSize = {
          current: Number.parseInt(stackMatch[1].replace(/,/g, ''), 10),
          max: Number.parseInt(stackMatch[2].replace(/,/g, ''), 10)
        };
        continue;
      }

      const waystoneMatch = /^Waystone Tier:\s*(\d+)/i.exec(line);
      if (waystoneMatch) {
        waystoneTier = Number.parseInt(waystoneMatch[1], 10);
        continue;
      }

      const lvlMatch = /^(?:Level|Уровень):\s*(\d+)(?:\s*\(Max\))?$/i.exec(line);
      if (lvlMatch && (rarity === 'Gem' || itemClass.toLowerCase().includes('gem')) && !joined.includes('Requirements:')) {
        gemLevel = Number.parseInt(lvlMatch[1], 10);
        continue;
      }

      if (!seenItemLevel || isNonModMetadataLine(line)) {
        continue;
      }

      const section = detectModSection(line);
      const cleanLine = line.replace(/\s*\((?:implicit|enchant|rune|fractured|desecrated|crafted)\)\s*$/i, '').trim();
      if (!cleanLine || cleanLine.startsWith('Place into') || cleanLine.startsWith('Right click')) {
        continue;
      }

      const { template, numbers } = normalizeModText(line);
      mods.push({
        raw: cleanLine,
        section,
        normalizedTemplate: template,
        numbers
      });
    }
  }

  return {
    rawText,
    itemClass,
    rarity,
    name,
    baseType,
    itemLevel,
    quality,
    sockets,
    stackSize,
    gemLevel,
    waystoneTier,
    corrupted,
    mirrored,
    unidentified,
    mods
  };
}
