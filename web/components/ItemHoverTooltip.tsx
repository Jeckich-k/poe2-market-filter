import React from 'react';
import type { ExchangeRates, MarketItemRow, PriceUnit } from '../types';
import { ItemIcon } from './ItemIcon';

interface TooltipDescription {
  summary: string;
  usage: string;
}

const KNOWN_DESCRIPTIONS: Record<string, TooltipDescription> = {
  'Mirror of Kalandra': {
    summary: 'Creates a Mirrored copy of an item',
    usage: 'Right click this item then left click an equipable non-unique item to apply it. Mirrored copies cannot be modified.'
  },
  "Hinekora's Lock": {
    summary: 'Allows foreseeing the result of the next Currency item',
    usage: 'Right click this item then left click an item to foresee the outcome of applying a currency item to it.'
  },
  'Divine Orb': {
    summary: 'Randomises the numeric values of modifiers on an item',
    usage: 'Right click this item then left click a magic, rare or unique item to reroll its explicit modifier values.'
  },
  'Exalted Orb': {
    summary: 'Augments a rare item with a new random modifier',
    usage: 'Right click this item then left click a rare item to add a new random modifier (up to the maximum allowed).'
  },
  'Perfect Exalted Orb': {
    summary: 'Augments a rare item with a high-tier modifier',
    usage: 'Right click this item then left click a rare item to add a guaranteed higher-tier random modifier.'
  },
  'Greater Exalted Orb': {
    summary: 'Augments a rare item with an elevated modifier',
    usage: 'Right click this item then left click a rare item to add a random modifier of improved minimum tier.'
  },
  'Chaos Orb': {
    summary: 'Removes a random modifier and augments a rare item with a new one',
    usage: 'Right click this item then left click a rare item to replace one random modifier with a new random modifier.'
  },
  'Perfect Chaos Orb': {
    summary: 'Replaces a random modifier on a rare item with a high-tier modifier',
    usage: 'Right click this item then left click a rare item to swap a modifier for a stronger random modifier.'
  },
  'Greater Chaos Orb': {
    summary: 'Replaces a random modifier with an improved modifier',
    usage: 'Right click this item then left click a rare item to replace a random modifier with a higher minimum tier.'
  },
  'Orb of Annulment': {
    summary: 'Removes a random modifier from an item',
    usage: 'Right click this item then left click a magic or rare item to remove one random modifier.'
  },
  'Fracturing Orb': {
    summary: 'Locks a random modifier permanently on an item',
    usage: 'Right click this item then left click a rare item with at least 4 modifiers to fracture one of them.'
  },
  'Orb of Chance': {
    summary: 'Unpredictably transforms a Normal item into a Unique or destroys it',
    usage: 'Right click this item then left click a normal item with a matching Unique base to attempt upgrading it.'
  },
  'Vaal Orb': {
    summary: 'Corrupts an item, modifying it unpredictably',
    usage: 'Right click this item then left click an item to corrupt it. Corrupted items cannot be modified again.'
  },
  'Regal Orb': {
    summary: 'Upgrades a magic item to a rare item',
    usage: 'Right click this item then left click a magic item to preserve its modifiers and add one new random modifier.'
  },
  'Orb of Alchemy': {
    summary: 'Upgrades a normal item to a rare item',
    usage: 'Right click this item then left click a normal item to upgrade it to rare with four random modifiers.'
  },
  'Orb of Transmutation': {
    summary: 'Upgrades a normal item to a magic item',
    usage: 'Right click this item then left click a normal item to grant it one random modifier.'
  },
  'Orb of Augmentation': {
    summary: 'Augments a magic item with a new random modifier',
    usage: 'Right click this item then left click a magic item with one modifier to add a second random modifier.'
  },
  "Gemcutter's Prism": {
    summary: 'Improves the quality of a Gem',
    usage: 'Right click this item then left click a skill or spirit gem to improve its quality up to 20%.'
  },
  "Glassblower's Bauble": {
    summary: 'Improves the quality of a Flask',
    usage: 'Right click this item then left click a life or mana flask to increase its quality up to 20%.'
  },
  "Artificer's Orb": {
    summary: 'Adds a Rune Socket to an item',
    usage: 'Right click this item then left click martial weapon or armour to add an empty socket.'
  },
  "Armourer's Scrap": {
    summary: 'Improves the quality of Armour',
    usage: 'Right click this item then left click a piece of armour to improve its quality.'
  },
  "Blacksmith's Whetstone": {
    summary: 'Improves the quality of a Martial Weapon',
    usage: 'Right click this item then left click a martial weapon to improve its quality.'
  },
  "Arcanist's Etcher": {
    summary: 'Improves the quality of a Wand or Staff',
    usage: 'Right click this item then left click a caster weapon to improve its quality.'
  },
  "Perfect Jeweller's Orb": {
    summary: 'Sets a Skill Gem to have 5 Support Sockets',
    usage: 'Right click this item then left click a Skill Gem with 4 support sockets to unlock its 5th socket.'
  },
  "Greater Jeweller's Orb": {
    summary: 'Sets a Skill Gem to have 4 Support Sockets',
    usage: 'Right click this item then left click a Skill Gem with 3 support sockets to unlock its 4th socket.'
  },
  "Lesser Jeweller's Orb": {
    summary: 'Sets a Skill Gem to have 3 Support Sockets',
    usage: 'Right click this item then left click a Skill Gem with 2 support sockets to unlock its 3rd socket.'
  },
  'Scroll of Wisdom': {
    summary: 'Identifies an item',
    usage: 'Right click this item then left click an unidentified item to reveal its modifiers.'
  },
  'Simulacrum': {
    summary: 'Opens a portal to the Delirium Simulacrum encounter',
    usage: 'Place into a Realmgate on the Atlas to face escalating waves of Delirium monsters.'
  },
  'Breachstone': {
    summary: 'Opens a portal to the Breachlord domain',
    usage: 'Place into a Realmgate on the Atlas to challenge Xesht and earn Breach rewards.'
  },
  'An Audience with the King': {
    summary: 'Opens a portal to the King in the Mists',
    usage: 'Place into a Realmgate on the Atlas to challenge the Ritual pinnacle boss.'
  }
};

function getContextualDescription(item: MarketItemRow): TooltipDescription {
  const known = KNOWN_DESCRIPTIONS[item.name.trim()];
  if (known) return known;

  if (item.category === 'uniques') {
    return {
      summary: `Unique ${item.baseType}`,
      usage: item.ruName
        ? `${item.ruName} · ${item.rawCategory || 'Unique Equipment'}`
        : `Category: ${item.rawCategory || 'Unique Equipment'}`
    };
  }
  if (item.category === 'runes') {
    return {
      summary: 'Socketable Rune augmentation',
      usage: 'Can be socketed into an empty Rune Socket on Weapons or Armour to grant bonus properties.'
    };
  }
  if (item.category === 'soul_cores') {
    return {
      summary: 'Socketable Soul Core or Vaal Thesis',
      usage: 'Can be socketed into an empty Socket on Weapons or Armour for specialized endgame modifiers.'
    };
  }
  if (item.category === 'essences') {
    return {
      summary: 'Upgrades or modifies an item with guaranteed stats',
      usage: 'Right click this item then left click an eligible item to apply its Essence modifier.'
    };
  }
  if (item.category === 'ritual') {
    return {
      summary: 'Ritual Omen — triggers a crafting or combat effect',
      usage: 'Right click to activate in your inventory; consumed automatically when its condition occurs.'
    };
  }
  if (item.category === 'breach') {
    return {
      summary: 'Enhances Jewellery quality for a specific modifier tag',
      usage: 'Right click then left click a Ring or Amulet to boost matching modifiers up to 20% quality.'
    };
  }
  if (item.category === 'delirium') {
    return {
      summary: 'Distilled Emotion / Delirium crafting item',
      usage: 'Combine to instil Amulets with notable passives or apply layers of Delirium to Waystones.'
    };
  }
  if (item.category === 'abyss') {
    return {
      summary: item.name.endsWith("'s Gaze") ? 'Abyssal Eye Jewel / Socketable' : 'Abyssal Bone crafting material',
      usage: 'Used with Abyssal crafting mechanics to augment items with Desecrated modifiers.'
    };
  }
  if (item.category === 'lineage_gems' || item.category === 'uncut_gems') {
    return {
      summary: item.category === 'lineage_gems' ? 'Lineage Support Gem' : `Uncut Gem${item.gemLevel ? ` (Level ${item.gemLevel})` : ''}`,
      usage: 'Engrave or socket to enhance your character skills.'
    };
  }
  return {
    summary: item.baseType && item.baseType !== item.name ? item.baseType : item.rawCategory || item.category,
    usage: item.ruName ? `${item.ruName} · Market tracked item` : 'Path of Exile 2 market-tracked item.'
  };
}

interface TooltipSparklineProps {
  data?: number[];
  change7d: number | null;
}

const TooltipSparkline: React.FC<TooltipSparklineProps> = ({ data, change7d }) => {
  const pts = (data ?? []).filter((n) => Number.isFinite(n));
  if (pts.length < 2) return null;

  const width = 104;
  const height = 22;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const range = max - min || 1;
  const coords = pts.map((val, idx) => {
    const x = (idx / (pts.length - 1)) * width;
    const y = 3 + (height - 6) * (1 - (val - min) / range);
    return [x, y] as const;
  });

  const midIdx = Math.max(1, Math.floor(coords.length * 0.6));
  const earlyPath = coords
    .slice(0, midIdx + 1)
    .map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');
  const latePath = coords
    .slice(midIdx)
    .map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');

  const isNeg = (change7d ?? 0) < 0;
  const tailColor = isNeg ? '#e05b5b' : '#58a65c';

  return (
    <div className="poe-tip-trend">
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <path d={earlyPath} fill="none" stroke="#c8c8cc" strokeWidth={1.6} strokeLinejoin="round" />
        <path d={latePath} fill="none" stroke={tailColor} strokeWidth={1.8} strokeLinejoin="round" />
      </svg>
      {change7d !== null && Number.isFinite(change7d) && (
        <span className="poe-tip-pct tabular" style={{ color: tailColor }}>
          {change7d > 0 ? `+${change7d.toFixed(1)}%` : `${change7d.toFixed(1)}%`}
        </span>
      )}
    </div>
  );
};

interface Props {
  item: MarketItemRow;
  x: number;
  y: number;
  orbIcons: Record<PriceUnit, string | null>;
  rates?: ExchangeRates | null;
}

export const ItemHoverTooltip: React.FC<Props> = ({ item, x, y, orbIcons }) => {
  const isUnique = item.category === 'uniques';
  const showInDiv = item.divineValue >= 0.95;
  const primaryIcon = showInDiv ? orbIcons.divine : orbIcons.exalted;
  const primaryVal = showInDiv
    ? item.divineValue.toFixed(2)
    : item.exaltedValue >= 10
      ? item.exaltedValue.toFixed(1)
      : item.exaltedValue.toFixed(2);
  const secondaryVal = showInDiv
    ? `${item.exaltedValue.toLocaleString('en-US', { maximumFractionDigits: 0 })} Ex`
    : `${item.divineValue.toFixed(2)} Div`;

  const desc = getContextualDescription(item);

  // Smart clamp within viewport so tooltip never clips off-screen
  const tipW = 320;
  const tipH = 215;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  let left = x + 18;
  let top = y + 18;
  if (left + tipW > vw - 12) left = Math.max(12, x - tipW - 14);
  if (top + tipH > vh - 12) top = Math.max(12, y - tipH - 14);

  return (
    <div
      className={`poe-tip ${isUnique ? 'is-unique' : ''}`}
      style={{ left, top, width: tipW }}
      role="tooltip"
    >
      <div className="poe-tip-header">
        {item.iconUrl && <ItemIcon src={item.iconUrl} className="poe-tip-icon" loading="eager" />}
        <div className="poe-tip-title">{item.name}</div>
      </div>

      <div className="poe-tip-sep" />

      <div className="poe-tip-price-row">
        <div className="poe-tip-price-main tabular">
          {primaryIcon && <ItemIcon src={primaryIcon} className="poe-tip-orb" loading="eager" />}
          <span>{primaryVal}</span>
        </div>
        <span className="poe-tip-price-sub tabular">{secondaryVal}</span>
      </div>

      <TooltipSparkline data={item.sparkline} change7d={item.change7d} />

      <div className="poe-tip-sep" />

      <div className="poe-tip-summary">{desc.summary}</div>
      <div className="poe-tip-usage">{desc.usage}</div>

      {(item.volume !== null || item.baseType) && (
        <div className="poe-tip-meta">
          {item.ruName && <span>{item.ruName}</span>}
          {item.volume !== null && item.volume > 0 && (
            <span className="tabular">Vol: {item.volume.toLocaleString('en-US')}</span>
          )}
        </div>
      )}
    </div>
  );
};
