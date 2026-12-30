import React from 'react';

interface Props {
  subtype: string;
  size?: number;
  className?: string;
}

/**
 * Clean monochrome silver/white PoE 2-style Normal (white) base silhouettes.
 * Never shows unique artwork or broken external images.
 */
export const NormalBaseIcon: React.FC<Props> = ({ subtype, size = 18, className }) => {
  const s = subtype.toLowerCase();

  const stroke = '#c9c6be';
  const fill = 'rgba(205, 202, 194, 0.14)';

  const renderShape = () => {
    // Bows (graceful PoE 2 recurve silhouette)
    if (s.includes('bow') && !s.includes('crossbow')) {
      return (
        <>
          <path
            d="M15.5 2.5C13 4.2 12.6 6.8 11.4 8.6C10.1 10.6 9.8 13.4 11.4 15.4C12.6 17.2 13 19.8 15.5 21.5"
            fill="none"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <line x1="15.4" y1="3" x2="15.4" y2="21" stroke="#7d7a73" strokeWidth="0.75" strokeOpacity="0.8" />
        </>
      );
    }
    // Crossbows
    if (s.includes('crossbow')) {
      return (
        <>
          <path d="M4 9c5-3 11-3 16 0" fill="none" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
          <line x1="12" y1="5" x2="12" y2="20" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
          <line x1="4" y1="9" x2="12" y2="12" stroke="#8f8c85" strokeWidth="1" />
          <line x1="20" y1="9" x2="12" y2="12" stroke="#8f8c85" strokeWidth="1" />
        </>
      );
    }
    // Quivers (tilted PoE 2 silhouette with feathered arrows)
    if (s.includes('quiver')) {
      return (
        <>
          <g transform="rotate(-18 12 12)">
            <path d="M9.5 8.5h5l-1 11.5h-3L9.5 8.5z" fill={fill} stroke={stroke} strokeWidth="1.3" strokeLinejoin="round" />
            <line x1="10.5" y1="4.5" x2="11" y2="8.5" stroke={stroke} strokeWidth="1.2" />
            <line x1="13" y1="3.5" x2="12.8" y2="8.5" stroke={stroke} strokeWidth="1.2" />
            <line x1="14.6" y1="5.2" x2="13.8" y2="8.5" stroke="#9b9890" strokeWidth="1.1" />
          </g>
        </>
      );
    }
    // Swords / Daggers / Blades
    if (s.includes('sword') || s.includes('dagger') || s.includes('blade') || s.includes('dirk') || s.includes('flail')) {
      return (
        <>
          <path d="M19 4l1 1-9.5 10.5-2-2L19 4z" fill={fill} stroke={stroke} strokeWidth="1.4" strokeLinejoin="round" />
          <line x1="6.5" y1="12.5" x2="11.5" y2="17.5" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <line x1="8" y1="16" x2="4.5" y2="19.5" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    }
    // Maces / Sceptres / Clubs / Hammers / Mauls / Axes
    if (s.includes('mace') || s.includes('sceptre') || s.includes('club') || s.includes('hammer') || s.includes('maul') || s.includes('sledge') || s.includes('axe')) {
      return (
        <>
          <line x1="6" y1="19" x2="15" y2="10" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="16.5" cy="7.5" r="3.6" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <line x1="16.5" y1="3.5" x2="16.5" y2="11.5" stroke={stroke} strokeWidth="1" />
        </>
      );
    }
    // Spears / Staves / Quarterstaves
    if (s.includes('spear') || s.includes('staff') || s.includes('stave')) {
      return (
        <>
          <line x1="5" y1="20" x2="18" y2="5" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          {s.includes('spear') ? (
            <path d="M18 5l2-3-4 1 2 2z" fill={stroke} />
          ) : (
            <circle cx="18" cy="5" r="2" fill={fill} stroke={stroke} strokeWidth="1.3" />
          )}
        </>
      );
    }
    // Wands
    if (s.includes('wand')) {
      return (
        <>
          <line x1="6" y1="19" x2="18" y2="6" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M18 4l.8 1.5L20.5 6l-1.5.8L18.5 8.5l-.8-1.5L16 6.5l1.5-.8z" fill="#e5e3dc" />
        </>
      );
    }
    // Shields / Bucklers / Targes
    if (s.includes('shield') || s.includes('targe') || s.includes('buckler')) {
      return (
        <path
          d={s.includes('buckler')
            ? 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z'
            : 'M6 4h12v7c0 4.5-3 7.5-6 9-3-1.5-6-4.5-6-9V4z'}
          fill={fill}
          stroke={stroke}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      );
    }
    // Helmets
    if (s.includes('helmet') || s.includes('helm') || s.includes('tiara') || s.includes('crown') || s.includes('hood') || s.includes('cap') || s.includes('mask') || s.includes('visor') || s.includes('coif') || s.includes('circlet')) {
      return (
        <path
          d="M6 15v-3a6 6 0 1 1 12 0v3l-2 4h-2.5v-4h-3v4H8l-2-4z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      );
    }
    // Gloves
    if (s.includes('glove') || s.includes('mitt') || s.includes('gauntlet') || s.includes('wrap') || s.includes('bracer') || s.includes('manchette') || s.includes('cuff')) {
      return (
        <path
          d="M7 11V6h2v5h1V4h2v7h1V5h2v6h1V8h2v7a5 5 0 0 1-5 5h-2a4 4 0 0 1-4-4v-5z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
      );
    }
    // Boots
    if (s.includes('boot') || s.includes('greave') || s.includes('sandal') || s.includes('shoe') || s.includes('legging') || s.includes('sabatons')) {
      return (
        <path
          d="M9 4h6v10l3.5 2.5V20H6.5v-3l2.5-2V4z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      );
    }
    // Body Armour
    if (s.includes('armour') || s.includes('body') || s.includes('cuirass') || s.includes('plate') || s.includes('vest') || s.includes('robe') || s.includes('mantle') || s.includes('garb') || s.includes('raiment') || s.includes('coat') || s.includes('mail') || s.includes('regalia') || s.includes('garment')) {
      return (
        <path
          d="M8 4h8l3 4-2 2-1.5-1.5V20h-7V8.5L7 10 5 8l3-4z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      );
    }
    // Rings
    if (s.includes('ring') || s.includes('signet') || s.includes('band')) {
      return (
        <>
          <circle cx="12" cy="13" r="6" fill="none" stroke={stroke} strokeWidth="2.1" />
          <path d="M9.5 6.5L12 4l2.5 2.5-2.5 2-2.5-2z" fill={fill} stroke={stroke} strokeWidth="1.2" />
        </>
      );
    }
    // Amulets
    if (s.includes('amulet')) {
      return (
        <>
          <path d="M8 4c0 4 1.5 6.5 4 7.5 2.5-1 4-3.5 4-7.5" fill="none" stroke="#9b9890" strokeWidth="1.2" />
          <circle cx="12" cy="15" r="4.2" fill={fill} stroke={stroke} strokeWidth="1.6" />
        </>
      );
    }
    // Belts
    if (s.includes('belt')) {
      return (
        <>
          <rect x="3" y="9" width="18" height="6" rx="1.5" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <rect x="9.5" y="8" width="5" height="8" rx="1" fill="#18191e" stroke={stroke} strokeWidth="1.4" />
        </>
      );
    }
    // Focus / Talisman / Trap / fallback
    return (
      <path
        d="M12 3l6 5-2 11H8L6 8l6-5z"
        fill={fill}
        stroke={stroke}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    );
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      {renderShape()}
    </svg>
  );
};
