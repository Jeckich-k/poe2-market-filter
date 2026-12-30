import React from 'react';
import { EyeOff } from 'lucide-react';
import type { RgbaColor } from '../types';
import { EFFECT_COLOR_HEX } from './StyleEditorModal';
import { rgbaCss } from './StyleEditor';

export interface TierPreviewStyle {
  label: string;
  hidden: boolean;
  fontSize: number;
  textColor: RgbaColor;
  borderColor: RgbaColor;
  backgroundColor: RgbaColor;
  playEffect?: string;
}

interface Props {
  style: TierPreviewStyle;
  anchorRect: DOMRect;
}

/**
 * Floating live in-game drop preview shown when hovering any column tier header
 * across Currency, Uniques, Chance Bases, Gear Bases, Jewellery Bases, and Items.
 */
export const TierHeaderPreview: React.FC<Props> = ({ style, anchorRect }) => {
  const beamRaw = (style.playEffect ?? '').trim();
  const beamParts = beamRaw ? beamRaw.split(/\s+/) : [];
  const beamColorName = beamParts[0] ?? '';
  const beamTemp = beamParts[1]?.toLowerCase() === 'temp';
  const beamHex = beamColorName ? EFFECT_COLOR_HEX[beamColorName] ?? '#a855f7' : null;

  const width = Math.max(220, Math.min(340, anchorRect.width));
  const height = 82;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const left = Math.max(8, Math.min(anchorRect.left + (anchorRect.width - width) / 2, vw - width - 8));
  const top = anchorRect.bottom + 4;
  const fontPx = Math.max(12, Math.min(18, Math.round(style.fontSize * 0.42)));

  return (
    <div
      className="thp-wrap"
      style={{ left, top, width, height }}
      aria-hidden="true"
    >
      <div className="csm-preview-ground" />
      {!style.hidden && beamHex && (
        <>
          <div
            className={`csm-preview-beam ${beamTemp ? 'is-temp' : ''}`}
            style={{
              background: `linear-gradient(180deg, transparent 0%, ${beamHex} 16%, ${beamHex} 100%)`,
              boxShadow: `0 0 14px ${beamHex}, 0 0 28px ${beamHex}`
            }}
          />
          <div
            className="csm-preview-glow"
            style={{
              width: 180,
              height: 68,
              background: `radial-gradient(ellipse at center, ${beamHex}aa 0%, ${beamHex}33 48%, transparent 74%)`
            }}
          />
        </>
      )}
      {style.hidden && (
        <div className="thp-hidden-tag">
          <EyeOff size={10} />
          HIDDEN
        </div>
      )}
      <div
        className="csm-preview-label thp-label"
        style={{
          fontSize: `${fontPx}px`,
          color: rgbaCss(style.textColor),
          borderColor: rgbaCss(style.borderColor),
          backgroundColor: rgbaCss(style.backgroundColor),
          opacity: style.hidden ? 0.35 : 1,
          textDecoration: style.hidden ? 'line-through' : 'none',
          boxShadow:
            !style.hidden && beamHex
              ? `0 0 18px ${beamHex}66, 0 4px 12px rgba(0,0,0,0.85)`
              : '0 4px 12px rgba(0,0,0,0.85)'
        }}
      >
        {style.label}
      </div>
    </div>
  );
};
