const VALID_COLORS = new Set([
  'Red',
  'Green',
  'Blue',
  'Brown',
  'White',
  'Yellow',
  'Cyan',
  'Grey',
  'Orange',
  'Pink',
  'Purple'
]);

const VALID_SHAPES = new Set([
  'Circle',
  'Diamond',
  'Hexagon',
  'Pentagon',
  'Square',
  'Star',
  'Triangle',
  'Cross',
  'Moon',
  'Kite',
  'Raindrop',
  'UpsideDownHouse'
]);

const VALID_POE2_CLASSES = new Set([
  'Amulets', 'Augment', 'Belts', 'Body Armours', 'Boots', 'Bows', 'Bucklers',
  'Charms', 'Coin', 'Crest Shields', 'Crossbows', 'Daggers', 'Expedition Logbook',
  'Fishing Rods', 'Foci', 'Gloves', 'Helmets', 'Incubators', 'Instance Local Items',
  'Jewels', 'Life Flasks', 'Mana Flasks', 'Map Fragments', 'Omen', 'One Hand Maces',
  'One Hand Swords', 'Pinnacle Keys', 'Quarterstaves', 'Quest Items', 'Quivers',
  'Rings', 'Sceptres', 'Skill Gems', 'Spears', 'Stackable Currency', 'Staves',
  'Support Gems', 'Tablet', 'Talismans', 'Targes', 'Tower Shields', 'Traps',
  'Two Hand Maces', 'Two Hand Swords', 'Vault Keys', 'Wands', 'Waystones', 'Wombgifts'
]);

/**
 * Performs static syntax and value-range checks on generated PoE 2 .filter text.
 */
export function validateFilterText(filterText: string): {
  valid: boolean;
  blockCount: number;
  errors: string[];
} {
  const errors: string[] = [];
  const lines = filterText.split(/\r?\n/);
  let blockCount = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i].trim();
    if (!rawLine || rawLine.startsWith('#')) continue;

    if (rawLine === 'Show' || rawLine === 'Hide') {
      blockCount += 1;
      continue;
    }

    const quoteMatches = rawLine.match(/"/g);
    if (quoteMatches && quoteMatches.length % 2 !== 0) {
      errors.push(`Line ${i + 1}: unbalanced quotes (${rawLine})`);
    }

    if (/^(BaseType|Class)\s*(==|!=|<=|>=|<|>)?\s*$/.test(rawLine)) {
      errors.push(`Line ${i + 1}: empty condition (${rawLine})`);
    }

    const classMatch = /^Class\s+(?:==\s+)?(.+)$/.exec(rawLine);
    if (classMatch) {
      for (const m of classMatch[1].matchAll(/"([^"]+)"/g)) {
        if (!VALID_POE2_CLASSES.has(m[1])) {
          errors.push(`Line ${i + 1}: unknown PoE 2 1.0.0 Item Class "${m[1]}"`);
        }
      }
    }

    const fontMatch = /^SetFontSize\s+(\d+)$/.exec(rawLine);
    if (fontMatch) {
      const size = Number.parseInt(fontMatch[1], 10);
      if (size < 18 || size > 45) {
        errors.push(`Line ${i + 1}: SetFontSize ${size} out of PoE 2 bounds [18..45]`);
      }
    }

    const colorMatch = /^Set(?:Text|Border|Background)Color\s+(.+)$/.exec(rawLine);
    if (colorMatch) {
      const nums = colorMatch[1].trim().split(/\s+/).map(Number);
      if (nums.length < 3 || nums.length > 4 || nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
        errors.push(`Line ${i + 1}: invalid RGBA color (${rawLine})`);
      }
    }

    const effectMatch = /^PlayEffect\s+(\S+)(?:\s+(\S+))?$/.exec(rawLine);
    if (effectMatch) {
      if (!VALID_COLORS.has(effectMatch[1])) {
        errors.push(`Line ${i + 1}: invalid PlayEffect color ${effectMatch[1]}`);
      }
      if (effectMatch[2] && effectMatch[2] !== 'Temp') {
        errors.push(`Line ${i + 1}: invalid PlayEffect modifier ${effectMatch[2]}`);
      }
    }

    const iconMatch = /^MinimapIcon\s+(\d+)\s+(\S+)\s+(\S+)$/.exec(rawLine);
    if (iconMatch) {
      const size = Number.parseInt(iconMatch[1], 10);
      if (size < 0 || size > 2 || !VALID_COLORS.has(iconMatch[2]) || !VALID_SHAPES.has(iconMatch[3])) {
        errors.push(`Line ${i + 1}: invalid MinimapIcon (${rawLine})`);
      }
    }

    const soundMatch = /^PlayAlertSound\s+(\d+)\s+(\d+)$/.exec(rawLine);
    if (soundMatch) {
      const id = Number.parseInt(soundMatch[1], 10);
      const vol = Number.parseInt(soundMatch[2], 10);
      if (id < 1 || id > 16 || vol < 0 || vol > 300) {
        errors.push(`Line ${i + 1}: invalid PlayAlertSound (${rawLine})`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    blockCount,
    errors
  };
}
