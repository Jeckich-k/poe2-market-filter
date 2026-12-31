import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bookmark,
  Check,
  ClipboardCopy,
  ClipboardPaste,
  EyeOff,
  HelpCircle,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  X
} from 'lucide-react';
import type {
  AlertSoundConfig,
  BelowLevelMode,
  CustomItemStyle,
  MinimapIconConfig,
  PriceUnit,
  RgbaColor,
  StylePreset,
  TierId
} from '../types';

export const DEFAULT_BELOW_LEVEL_STYLE: CustomItemStyle = {
  fontSize: 28,
  textColor: [175, 175, 175, 255],
  borderColor: [110, 110, 110, 200],
  backgroundColor: [20, 20, 20, 210],
  playEffect: '',
  minimapIcon: null,
  alertSound: null,
  disableDropSound: true
};
import { EFFECT_COLORS, MINIMAP_SHAPES, hexToRgba, rgbaCss, rgbaToHex } from './StyleEditor';

export const EFFECT_COLOR_HEX: Record<string, string> = {
  Red: '#ef4444',
  Yellow: '#facc15',
  Orange: '#f97316',
  Cyan: '#22d3ee',
  Green: '#4ade80',
  Blue: '#3b82f6',
  Purple: '#a855f7',
  Pink: '#f472b6',
  White: '#f1f5f9',
  Brown: '#b45309',
  Grey: '#94a3b8'
};

export interface EditableStyleState {
  hidden: boolean;
  mapIconEnabled: boolean;
  mapIconColor: string;
  mapIconSize: 0 | 1 | 2;
  mapIconShape: string;
  beamEnabled: boolean;
  beamColor: string;
  beamTemp: boolean;
  soundEnabled: boolean;
  soundId: number;
  soundVolume: number;
  disableDropSound: boolean;
  bgEnabled: boolean;
  bgColor: RgbaColor;
  borderEnabled: boolean;
  borderColor: RgbaColor;
  textEnabled: boolean;
  textColor: RgbaColor;
  sizeEnabled: boolean;
  fontSize: number;
}

export interface StyleModalExtraConditions {
  tierOverride?: TierId;
  minPrice?: { value: number; unit: PriceUnit };
  minItemLevel?: number;
  maxItemLevel?: number;
  minAreaLevel?: number;
  maxAreaLevel?: number;
  minStackSize?: number;
  minQuality?: number;
  minSockets?: number;
  belowLevelMode?: BelowLevelMode;
  belowLevelStyle?: CustomItemStyle;
}

export interface StyleEditorModalResult {
  hidden: boolean;
  customStyle: CustomItemStyle;
  fullStyle: {
    fontSize: number;
    textColor: RgbaColor;
    borderColor: RgbaColor;
    backgroundColor: RgbaColor;
    playEffect?: string;
    minimapIcon?: MinimapIconConfig;
    alertSound?: AlertSoundConfig;
    disableDropSound?: boolean;
  };
  conditions?: StyleModalExtraConditions;
}

export interface StyleEditorModalProps {
  open: boolean;
  titlePrefix?: string;
  targetName: string;
  targetKind: 'tier' | 'category' | 'item';
  previewLabel: string;
  subtitle?: string;
  initialHidden: boolean;
  initialStyle: {
    fontSize: number;
    textColor: RgbaColor;
    borderColor: RgbaColor;
    backgroundColor: RgbaColor;
    playEffect?: string;
    minimapIcon?: MinimapIconConfig | null;
    alertSound?: AlertSoundConfig | null;
    disableDropSound?: boolean;
  };
  /** Tracks which channels were explicitly overridden (for category/item rules) */
  initialOverrideFlags?: CustomItemStyle | null;
  initialConditions?: StyleModalExtraConditions;
  showLevelRow?: boolean;
  allowHide?: boolean;
  hasCustomOverride?: boolean;
  presets: StylePreset[];
  busy?: boolean;
  onClose: () => void;
  onApply: (result: StyleEditorModalResult) => Promise<void> | void;
  onReset?: () => Promise<void> | void;
  onSavePreset?: (preset: StylePreset) => Promise<void> | void;
}

const CLIPBOARD_STORAGE_KEY = 'poe2_filter_copied_style_v1';

const BUILTIN_LIBRARY: Array<{ id: string; name: string; style: CustomItemStyle; hidden?: boolean }> = [
  {
    id: 'builtin_s_purple',
    name: 'S-Tier Purple',
    style: {
      fontSize: 45,
      textColor: [110, 0, 175, 255],
      borderColor: [110, 0, 175, 255],
      backgroundColor: [255, 255, 255, 255],
      playEffect: 'Purple',
      minimapIcon: { size: 0, color: 'Purple', shape: 'Circle' },
      alertSound: { id: 6, volume: 300 }
    }
  },
  {
    id: 'builtin_s_red',
    name: 'S-Tier Red (Jackpot)',
    style: {
      fontSize: 45,
      textColor: [255, 0, 0, 255],
      borderColor: [255, 0, 0, 255],
      backgroundColor: [255, 255, 255, 255],
      playEffect: 'Red',
      minimapIcon: { size: 0, color: 'Red', shape: 'Star' },
      alertSound: { id: 6, volume: 300 }
    }
  },
  {
    id: 'builtin_a_red',
    name: 'A-Tier Red',
    style: {
      fontSize: 43,
      textColor: [255, 255, 255, 255],
      borderColor: [255, 240, 0, 255],
      backgroundColor: [215, 32, 32, 252],
      playEffect: 'Red',
      minimapIcon: { size: 0, color: 'Red', shape: 'Diamond' },
      alertSound: { id: 1, volume: 300 }
    }
  },
  {
    id: 'builtin_b_orange',
    name: 'B-Tier Orange',
    style: {
      fontSize: 41,
      textColor: [0, 0, 0, 255],
      borderColor: [0, 0, 0, 255],
      backgroundColor: [245, 139, 87, 255],
      playEffect: 'Orange',
      minimapIcon: { size: 1, color: 'Orange', shape: 'Circle' },
      alertSound: { id: 2, volume: 250 }
    }
  },
  {
    id: 'builtin_c_yellow',
    name: 'C-Tier Yellow',
    style: {
      fontSize: 38,
      textColor: [0, 0, 0, 255],
      borderColor: [0, 0, 0, 255],
      backgroundColor: [240, 195, 95, 255],
      playEffect: 'Yellow Temp',
      minimapIcon: { size: 2, color: 'Yellow', shape: 'Circle' },
      alertSound: { id: 2, volume: 200 }
    }
  },
  {
    id: 'builtin_d_white',
    name: 'D-Tier White',
    style: {
      fontSize: 34,
      textColor: [240, 207, 132, 255],
      borderColor: [240, 207, 132, 255],
      backgroundColor: [20, 20, 10, 225],
      playEffect: 'White Temp',
      minimapIcon: { size: 2, color: 'White', shape: 'Circle' },
      alertSound: null
    }
  },
  {
    id: 'builtin_cyan_beam',
    name: 'Cyan Highlight',
    style: {
      fontSize: 40,
      textColor: [20, 240, 240, 255],
      borderColor: [20, 240, 240, 255],
      backgroundColor: [8, 22, 52, 250],
      playEffect: 'Cyan',
      minimapIcon: { size: 1, color: 'Cyan', shape: 'Triangle' },
      alertSound: { id: 2, volume: 220 }
    }
  },
  {
    id: 'builtin_hidden',
    name: 'Hidden',
    hidden: true,
    style: {
      fontSize: 22,
      textColor: [140, 140, 140, 180],
      borderColor: [60, 60, 60, 120],
      backgroundColor: [12, 12, 16, 170],
      playEffect: '',
      minimapIcon: null,
      alertSound: null
    }
  }
];

const VOLUME_OPTIONS = [
  { label: 'Max', value: 300 },
  { label: 'High', value: 220 },
  { label: 'Medium', value: 150 },
  { label: 'Low', value: 80 },
  { label: 'Mute', value: 0 }
];

const FONT_SIZE_OPTIONS = [
  { label: 'Large (45)', value: 45 },
  { label: 'Big (42)', value: 42 },
  { label: 'Medium (38)', value: 38 },
  { label: 'Normal (34)', value: 34 },
  { label: 'Small (28)', value: 28 },
  { label: 'Tiny (22)', value: 22 }
];

const SHAPE_SYMBOL: Record<string, string> = {
  Circle: '●',
  Diamond: '◆',
  Star: '★',
  Square: '■',
  Triangle: '▲',
  Cross: '✚',
  Hexagon: '⬢',
  Kite: '◈',
  Moon: '☾',
  Raindrop: '💧'
};

function parsePlayEffect(raw?: string): { color: string; temp: boolean; enabled: boolean } {
  if (!raw || !raw.trim()) {
    return { color: 'Purple', temp: false, enabled: false };
  }
  const parts = raw.trim().split(/\s+/);
  const color = EFFECT_COLORS.includes(parts[0] as (typeof EFFECT_COLORS)[number]) ? parts[0] : 'Purple';
  const temp = parts[1]?.toLowerCase() === 'temp';
  return { color, temp, enabled: true };
}

function playAlertTone(soundId: number, volume: number): void {
  if (volume <= 0 || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const baseFreqs = [523, 587, 659, 698, 784, 880, 987, 1046, 440, 493, 622, 740, 830, 932, 1108, 1174];
    const freq = baseFreqs[(Math.max(1, Math.min(16, soundId)) - 1) % baseFreqs.length];
    const gainLevel = Math.min(0.28, (volume / 300) * 0.22);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = soundId === 6 ? 'triangle' : 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(soundId === 6 ? freq * 1.5 : freq * 1.25, now + 0.05);
    osc1.frequency.exponentialRampToValueAtTime(freq * (soundId === 6 ? 2 : 1.5), now + 0.22);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainLevel, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now + 0.05);
    osc1.stop(now + 0.58);
    osc2.stop(now + 0.58);
    window.setTimeout(() => void ctx.close().catch(() => {}), 700);
  } catch {
    // ignore audio block errors
  }
}

function closestVolumeOption(v: number): number {
  let best = VOLUME_OPTIONS[0].value;
  let minDiff = Math.abs(v - best);
  for (const opt of VOLUME_OPTIONS) {
    const diff = Math.abs(v - opt.value);
    if (diff < minDiff) {
      best = opt.value;
      minDiff = diff;
    }
  }
  return best;
}

const ColorSwatchPopover: React.FC<{
  label: string;
  checked: boolean;
  onToggleChecked: (next: boolean) => void;
  color: RgbaColor;
  onChangeColor: (next: RgbaColor) => void;
}> = ({ label, checked, onToggleChecked, color, onChangeColor }) => {
  const [open, setOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', handler);
    return () => window.removeEventListener('mousedown', handler);
  }, [open]);

  return (
    <div className="csm-label-swatch" ref={popRef}>
      <label className="csm-check">
        <input type="checkbox" checked={checked} onChange={(e) => onToggleChecked(e.target.checked)} />
        <span>{label}</span>
      </label>
      <button
        type="button"
        className={`csm-color-dot ${checked ? '' : 'dim'}`}
        style={{ backgroundColor: rgbaCss(color) }}
        title={`${label}: ${rgbaToHex(color)} (alpha ${color[3]})`}
        onClick={() => setOpen((v) => !v)}
      />
      {open && (
        <div className="csm-color-pop">
          <div className="csm-color-pop-row">
            <span>Цвет</span>
            <input
              type="color"
              value={rgbaToHex(color)}
              onChange={(e) => {
                onToggleChecked(true);
                onChangeColor(hexToRgba(e.target.value, color[3]));
              }}
            />
          </div>
          <div className="csm-color-pop-row">
            <span>HEX</span>
            <span className="tabular muted" style={{ fontSize: '0.72rem' }}>
              {rgbaToHex(color).toUpperCase()}
            </span>
          </div>
          <div className="csm-color-pop-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem' }}>
              <span>Alpha</span>
              <span className="tabular">{color[3]}</span>
            </div>
            <input
              type="range"
              min={0}
              max={255}
              value={color[3]}
              onChange={(e) => {
                onToggleChecked(true);
                onChangeColor([color[0], color[1], color[2], Number(e.target.value)]);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export const StyleEditorModal: React.FC<StyleEditorModalProps> = ({
  open,
  titlePrefix = 'Change Style:',
  targetName,
  targetKind,
  previewLabel,
  subtitle,
  initialHidden,
  initialStyle,
  initialOverrideFlags,
  initialConditions,
  showLevelRow = false,
  allowHide = true,
  hasCustomOverride = false,
  presets,
  busy = false,
  onClose,
  onApply,
  onReset,
  onSavePreset
}) => {
  const buildState = (): EditableStyleState => {
    const parsedBeam = parsePlayEffect(initialStyle.playEffect);
    const hasFlags = Boolean(initialOverrideFlags && targetKind !== 'tier');
    return {
      hidden: initialHidden,
      mapIconEnabled: hasFlags
        ? initialOverrideFlags?.minimapIcon !== undefined
          ? initialOverrideFlags.minimapIcon !== null
          : Boolean(initialStyle.minimapIcon)
        : Boolean(initialStyle.minimapIcon),
      mapIconColor: initialStyle.minimapIcon?.color ?? parsedBeam.color ?? 'Purple',
      mapIconSize: initialStyle.minimapIcon?.size ?? 0,
      mapIconShape: initialStyle.minimapIcon?.shape ?? 'Circle',
      beamEnabled: parsedBeam.enabled,
      beamColor: parsedBeam.color,
      beamTemp: parsedBeam.temp,
      soundEnabled: Boolean(initialStyle.alertSound),
      soundId: initialStyle.alertSound?.id ?? 6,
      soundVolume: initialStyle.alertSound?.volume ?? 300,
      disableDropSound: Boolean(initialStyle.disableDropSound),
      bgEnabled: hasFlags ? initialOverrideFlags?.backgroundColor !== undefined || true : true,
      bgColor: [...initialStyle.backgroundColor] as RgbaColor,
      borderEnabled: hasFlags ? initialOverrideFlags?.borderColor !== undefined || true : true,
      borderColor: [...initialStyle.borderColor] as RgbaColor,
      textEnabled: hasFlags ? initialOverrideFlags?.textColor !== undefined || true : true,
      textColor: [...initialStyle.textColor] as RgbaColor,
      sizeEnabled: true,
      fontSize: initialStyle.fontSize || 40
    };
  };

  const [state, setState] = useState<EditableStyleState>(buildState);
  const [conditions, setConditions] = useState<StyleModalExtraConditions>(initialConditions ?? {});
  const [showConditions, setShowConditions] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [hasClipboard, setHasClipboard] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');

  useEffect(() => {
    if (!open) return;
    setState(buildState());
    setConditions(initialConditions ?? {});
    setShowConditions(false);
    setLibraryOpen(false);
    try {
      setHasClipboard(Boolean(window.localStorage.getItem(CLIPBOARD_STORAGE_KEY)));
    } catch {
      setHasClipboard(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, targetName, initialHidden]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const beamColorHex = EFFECT_COLOR_HEX[state.beamColor] ?? '#a855f7';
  const mapIconColorHex = EFFECT_COLOR_HEX[state.mapIconColor] ?? '#a855f7';

  if (!open) return null;

  const patch = (partial: Partial<EditableStyleState>) =>
    setState((prev) => ({ ...prev, ...partial }));

  const serializeCurrent = (): StyleEditorModalResult => {
    const playEffect = state.beamEnabled
      ? `${state.beamColor}${state.beamTemp ? ' Temp' : ''}`
      : '';
    const minimapIcon: MinimapIconConfig | null = state.mapIconEnabled
      ? {
          size: state.mapIconSize,
          color: state.mapIconColor,
          shape: state.mapIconShape
        }
      : null;
    const alertSound: AlertSoundConfig | null = state.soundEnabled
      ? { id: state.soundId, volume: state.soundVolume }
      : null;

    const customStyle: CustomItemStyle = {
      fontSize: state.sizeEnabled ? state.fontSize : initialStyle.fontSize,
      textColor: state.textEnabled ? state.textColor : initialStyle.textColor,
      borderColor: state.borderEnabled ? state.borderColor : initialStyle.borderColor,
      backgroundColor: state.bgEnabled ? state.bgColor : initialStyle.backgroundColor,
      playEffect,
      minimapIcon,
      alertSound,
      disableDropSound: state.disableDropSound
    };

    return {
      hidden: state.hidden,
      customStyle,
      fullStyle: {
        fontSize: customStyle.fontSize ?? initialStyle.fontSize,
        textColor: customStyle.textColor ?? initialStyle.textColor,
        borderColor: customStyle.borderColor ?? initialStyle.borderColor,
        backgroundColor: customStyle.backgroundColor ?? initialStyle.backgroundColor,
        playEffect: playEffect || undefined,
        minimapIcon: minimapIcon ?? undefined,
        alertSound: alertSound ?? undefined,
        disableDropSound: state.disableDropSound || undefined
      },
      conditions: targetKind === 'item' || showLevelRow ? conditions : undefined
    };
  };

  const applyFromStyleObject = (styleObj: CustomItemStyle, hiddenFlag?: boolean) => {
    const parsedBeam = parsePlayEffect(styleObj.playEffect);
    setState((prev) => ({
      hidden: allowHide && (hiddenFlag ?? prev.hidden),
      mapIconEnabled:
        styleObj.minimapIcon === null ? false : Boolean(styleObj.minimapIcon),
      mapIconColor: styleObj.minimapIcon?.color ?? prev.mapIconColor,
      beamColor: parsedBeam.enabled ? parsedBeam.color : prev.beamColor,
      mapIconSize: styleObj.minimapIcon?.size ?? prev.mapIconSize,
      mapIconShape: styleObj.minimapIcon?.shape ?? prev.mapIconShape,
      beamEnabled: styleObj.playEffect !== undefined ? parsedBeam.enabled : prev.beamEnabled,
      beamTemp: styleObj.playEffect !== undefined ? parsedBeam.temp : prev.beamTemp,
      soundEnabled:
        styleObj.alertSound === null ? false : Boolean(styleObj.alertSound),
      soundId: styleObj.alertSound?.id ?? prev.soundId,
      soundVolume: styleObj.alertSound?.volume ?? prev.soundVolume,
      disableDropSound: styleObj.disableDropSound ?? prev.disableDropSound,
      bgEnabled: true,
      bgColor: styleObj.backgroundColor ? ([...styleObj.backgroundColor] as RgbaColor) : prev.bgColor,
      borderEnabled: true,
      borderColor: styleObj.borderColor ? ([...styleObj.borderColor] as RgbaColor) : prev.borderColor,
      textEnabled: true,
      textColor: styleObj.textColor ? ([...styleObj.textColor] as RgbaColor) : prev.textColor,
      sizeEnabled: true,
      fontSize: styleObj.fontSize ?? prev.fontSize
    }));
  };

  const handleCopy = () => {
    try {
      const payload = serializeCurrent();
      window.localStorage.setItem(
        CLIPBOARD_STORAGE_KEY,
        JSON.stringify({ hidden: payload.hidden, customStyle: payload.customStyle })
      );
      setHasClipboard(true);
      setCopiedNotice(true);
      window.setTimeout(() => setCopiedNotice(false), 1600);
    } catch {
      // ignore storage errors
    }
  };

  const handlePaste = () => {
    try {
      const raw = window.localStorage.getItem(CLIPBOARD_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { hidden?: boolean; customStyle?: CustomItemStyle };
      if (parsed.customStyle) {
        applyFromStyleObject(parsed.customStyle, parsed.hidden);
      }
    } catch {
      // ignore parse errors
    }
  };

  const handleSaveToLibrary = async () => {
    const clean = newPresetName.trim();
    if (!clean || !onSavePreset) return;
    const payload = serializeCurrent();
    await onSavePreset({
      id: `preset_${Date.now()}`,
      name: clean,
      visibility: payload.hidden ? 'hide' : 'show',
      customStyle: payload.customStyle
    });
    setNewPresetName('');
  };

  const fontPx = Math.max(12, Math.min(26, Math.round(state.fontSize * 0.49)));

  return createPortal(
    <div className="csm-overlay" onClick={onClose}>
      <div className="csm-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="csm-header">
          <div>
            <h2 className="csm-title">
              <span className="csm-title-prefix">{titlePrefix}</span>{' '}
              <span className="csm-title-target">{targetName}</span>
            </h2>
            {subtitle && <div className="csm-subtitle">{subtitle}</div>}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {hasCustomOverride && onReset && (
              <button
                type="button"
                className="csm-btn ghost sm"
                disabled={busy}
                onClick={() => void onReset()}
                title="Сбросить на стиль по умолчанию"
              >
                <RotateCcw size={13} />
                Сбросить
              </button>
            )}
            <button type="button" className="csm-close" onClick={onClose} aria-label="Закрыть">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Live In-Game Preview Banner */}
        <div className={`csm-preview ${state.hidden ? 'is-hidden' : ''}`}>
          <div className="csm-preview-ground" />
          {!state.hidden && state.beamEnabled && (
            <>
              <div
                className={`csm-preview-beam ${state.beamTemp ? 'is-temp' : ''}`}
                style={{
                  background: `linear-gradient(180deg, transparent 0%, ${beamColorHex} 18%, ${beamColorHex} 100%)`,
                  boxShadow: `0 0 18px ${beamColorHex}, 0 0 36px ${beamColorHex}`
                }}
              />
              <div
                className="csm-preview-glow"
                style={{
                  background: `radial-gradient(ellipse at center, ${beamColorHex}aa 0%, ${beamColorHex}33 45%, transparent 74%)`
                }}
              />
            </>
          )}
          {!state.hidden && state.mapIconEnabled && (
            <div
              className="csm-preview-minimap-badge"
              style={{ color: mapIconColorHex, borderColor: `${mapIconColorHex}66` }}
              title={`MinimapIcon: ${state.mapIconSize === 0 ? 'Large' : state.mapIconSize === 1 ? 'Medium' : 'Small'} ${state.mapIconColor} ${state.mapIconShape}`}
            >
              <span style={{ fontSize: state.mapIconSize === 0 ? '1.1rem' : state.mapIconSize === 1 ? '0.92rem' : '0.74rem' }}>
                {SHAPE_SYMBOL[state.mapIconShape] ?? '●'}
              </span>
              <span className="csm-minimap-meta">{state.mapIconShape}</span>
            </div>
          )}
          {state.hidden && (
            <div className="csm-preview-hidden-tag">
              <EyeOff size={13} />
              HIDDEN (видно только по Alt)
            </div>
          )}
          <div
            className="csm-preview-label"
            style={{
              fontSize: `${fontPx}px`,
              color: state.textEnabled ? rgbaCss(state.textColor) : rgbaCss(initialStyle.textColor),
              borderColor: state.borderEnabled ? rgbaCss(state.borderColor) : rgbaCss(initialStyle.borderColor),
              backgroundColor: state.bgEnabled ? rgbaCss(state.bgColor) : rgbaCss(initialStyle.backgroundColor),
              opacity: state.hidden ? 0.32 : 1,
              textDecoration: state.hidden ? 'line-through' : 'none',
              boxShadow: state.hidden
                ? 'none'
                : state.beamEnabled
                  ? `0 0 24px ${beamColorHex}55, 0 4px 18px rgba(0,0,0,0.85)`
                  : '0 4px 16px rgba(0,0,0,0.85)'
            }}
          >
            {previewLabel}
          </div>
        </div>

        {/* Settings Matrix (matching screenshot 4) */}
        <div className="csm-grid">
          {allowHide && <div className="csm-row">
            <div className="csm-row-key">Hidden</div>
            <div className="csm-row-controls">
              <label className="csm-check csm-hidden-box">
                <input
                  type="checkbox"
                  checked={state.hidden}
                  onChange={(e) => patch({ hidden: e.target.checked })}
                />
                <span className="muted" style={{ fontSize: '0.76rem' }}>
                  {state.hidden ? 'Скрывать на земле' : 'Показывать'}
                </span>
              </label>
            </div>
          </div>}

          {/* HIGHLIGHT row */}
          <div className="csm-row">
            <div className="csm-row-key">Highlight</div>
            <div className="csm-row-controls">
              <label className="csm-check csm-cell">
                <input
                  type="checkbox"
                  checked={state.mapIconEnabled}
                  onChange={(e) => patch({ mapIconEnabled: e.target.checked })}
                />
                <span>Map Icon</span>
              </label>

              <select
                className="csm-select"
                style={{ color: mapIconColorHex, fontWeight: 600 }}
                value={state.mapIconColor}
                aria-label="Цвет значка на мини-карте"
                disabled={!state.mapIconEnabled}
                onChange={(e) => patch({ mapIconColor: e.target.value })}
              >
                {EFFECT_COLORS.map((c) => (
                  <option key={c} value={c} style={{ color: EFFECT_COLOR_HEX[c], background: '#0f1014' }}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                className="csm-select"
                value={state.mapIconSize}
                disabled={!state.mapIconEnabled}
                onChange={(e) => patch({ mapIconSize: Number(e.target.value) as 0 | 1 | 2 })}
              >
                <option value={0}>Large</option>
                <option value={1}>Medium</option>
                <option value={2}>Small</option>
              </select>

              <select
                className="csm-select csm-shape-select"
                value={state.mapIconShape}
                disabled={!state.mapIconEnabled}
                onChange={(e) => patch({ mapIconShape: e.target.value })}
              >
                {MINIMAP_SHAPES.map((s) => (
                  <option key={s} value={s} style={{ background: '#0f1014', color: '#eceff4' }}>
                    {SHAPE_SYMBOL[s] ?? '●'} {s}
                  </option>
                ))}
              </select>

            </div>
          </div>
          <div className="csm-row">
            <div className="csm-row-key">Луч</div>
            <div className="csm-row-controls">
              <label className="csm-check csm-cell">
                <input
                  type="checkbox"
                  checked={state.beamEnabled}
                  onChange={(e) => patch({ beamEnabled: e.target.checked })}
                />
                <span>Beam</span>
              </label>
              <select
                className="csm-select"
                aria-label="Цвет луча"
                style={{ color: beamColorHex, fontWeight: 600 }}
                value={state.beamColor}
                disabled={!state.beamEnabled}
                onChange={(e) => patch({ beamColor: e.target.value })}
              >
                {EFFECT_COLORS.map(c => (
                  <option key={c} value={c} style={{ color: EFFECT_COLOR_HEX[c], background: '#0f1014' }}>{c}</option>
                ))}
              </select>

              <label
                className="csm-check csm-cell"
                title="Temp: луч света исчезает через пару секунд после выпадения предмета"
              >
                <input
                  type="checkbox"
                  checked={state.beamTemp}
                  disabled={!state.beamEnabled}
                  onChange={(e) => patch({ beamTemp: e.target.checked })}
                />
                <span>Temp</span>
                <HelpCircle size={12} className="csm-help" />
              </label>
            </div>
          </div>

          {/* SOUND row */}
          <div className="csm-row">
            <div className="csm-row-key" title="Звуковой сигнал PoE 2 (PlayAlertSound 1–16)">
              Sound <HelpCircle size={12} className="csm-help" />
            </div>
            <div className="csm-row-controls">
              <label className="csm-check csm-cell">
                <input
                  type="checkbox"
                  checked={state.soundEnabled}
                  onChange={(e) => patch({ soundEnabled: e.target.checked })}
                />
                <span>Alert Sound</span>
              </label>

              <select
                className="csm-select csm-sound-id"
                value={state.soundId}
                disabled={!state.soundEnabled}
                onChange={(e) => patch({ soundId: Number(e.target.value) })}
              >
                {Array.from({ length: 16 }, (_, i) => i + 1).map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="csm-icon-btn"
                disabled={!state.soundEnabled}
                title="Прослушать пример звука"
                onClick={() => playAlertTone(state.soundId, state.soundVolume)}
              >
                {state.soundEnabled ? <Play size={13} /> : <Volume2 size={13} />}
              </button>

              <span className="csm-inline-key" title="Громкость сигнала (0–300)">
                Volume <HelpCircle size={11} className="csm-help" />
              </span>

              <select
                className="csm-select"
                value={closestVolumeOption(state.soundVolume)}
                disabled={!state.soundEnabled}
                onChange={(e) => patch({ soundVolume: Number(e.target.value) })}
              >
                {VOLUME_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <label
                className="csm-check csm-cell"
                title="DisableDropSound: отключает стандартный игровой звук падения предмета"
              >
                <input
                  type="checkbox"
                  checked={state.disableDropSound}
                  onChange={(e) => patch({ disableDropSound: e.target.checked })}
                />
                <span>Disable Drop Sound</span>
                <HelpCircle size={12} className="csm-help" />
              </label>
            </div>
          </div>

          {/* LABEL row */}
          <div className="csm-row">
            <div className="csm-row-key">Label</div>
            <div className="csm-row-controls">
              <ColorSwatchPopover
                label="BG"
                checked={state.bgEnabled}
                onToggleChecked={(v) => patch({ bgEnabled: v })}
                color={state.bgColor}
                onChangeColor={(c) => patch({ bgColor: c })}
              />
              <ColorSwatchPopover
                label="Border"
                checked={state.borderEnabled}
                onToggleChecked={(v) => patch({ borderEnabled: v })}
                color={state.borderColor}
                onChangeColor={(c) => patch({ borderColor: c })}
              />
              <ColorSwatchPopover
                label="Text"
                checked={state.textEnabled}
                onToggleChecked={(v) => patch({ textEnabled: v })}
                color={state.textColor}
                onChangeColor={(c) => patch({ textColor: c })}
              />
              <label className="csm-check csm-cell">
                <input
                  type="checkbox"
                  checked={state.sizeEnabled}
                  onChange={(e) => patch({ sizeEnabled: e.target.checked })}
                />
                <span>Size</span>
              </label>
              <select
                className="csm-select"
                value={FONT_SIZE_OPTIONS.some((o) => o.value === state.fontSize) ? state.fontSize : state.fontSize}
                disabled={!state.sizeEnabled}
                onChange={(e) => patch({ fontSize: Number(e.target.value) })}
              >
                {!FONT_SIZE_OPTIONS.some((o) => o.value === state.fontSize) && (
                  <option value={state.fontSize}>Custom ({state.fontSize})</option>
                )}
                {FONT_SIZE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {showLevelRow && (
            <div className="csm-row">
              <div className="csm-row-key" title="Зависимость показа/стиля от ItemLevel и уровня локации AreaLevel">
                Level <HelpCircle size={12} className="csm-help" />
              </div>
              <div className="csm-row-controls" style={{ gap: 10, paddingLeft: 10 }}>
                <label className="csm-extra-field">
                  <span>iLvl ≥</span>
                  <input
                    type="number"
                    min={1}
                    max={86}
                    placeholder="—"
                    className="csm-num"
                    value={conditions.minItemLevel ?? ''}
                    onChange={(e) =>
                      setConditions((prev) => ({
                        ...prev,
                        minItemLevel: e.target.value ? Math.max(1, Math.min(86, Number(e.target.value))) : undefined
                      }))
                    }
                  />
                </label>
                <label className="csm-extra-field">
                  <span>iLvl ≤</span>
                  <input
                    type="number"
                    min={1}
                    max={86}
                    placeholder="—"
                    className="csm-num"
                    value={conditions.maxItemLevel ?? ''}
                    onChange={(e) =>
                      setConditions((prev) => ({
                        ...prev,
                        maxItemLevel: e.target.value ? Math.max(1, Math.min(86, Number(e.target.value))) : undefined
                      }))
                    }
                  />
                </label>
                <label className="csm-extra-field">
                  <span>Area ≥</span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    placeholder="—"
                    className="csm-num"
                    value={conditions.minAreaLevel ?? ''}
                    onChange={(e) =>
                      setConditions((prev) => ({
                        ...prev,
                        minAreaLevel: e.target.value ? Math.max(1, Math.min(100, Number(e.target.value))) : undefined
                      }))
                    }
                  />
                </label>
                <label className="csm-extra-field">
                  <span>Area ≤</span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    placeholder="—"
                    className="csm-num"
                    value={conditions.maxAreaLevel ?? ''}
                    onChange={(e) =>
                      setConditions((prev) => ({
                        ...prev,
                        maxAreaLevel: e.target.value ? Math.max(1, Math.min(100, Number(e.target.value))) : undefined
                      }))
                    }
                  />
                </label>
              </div>
            </div>
          )}

          {showLevelRow &&
            Boolean(
              conditions.minItemLevel ||
                conditions.maxItemLevel ||
                conditions.minAreaLevel ||
                conditions.maxAreaLevel
            ) && (() => {
              const belowMode: BelowLevelMode = conditions.belowLevelMode ?? 'small_gray';
              const bs: CustomItemStyle = {
                ...DEFAULT_BELOW_LEVEL_STYLE,
                ...(conditions.belowLevelStyle ?? {})
              };
              const updateBelowStyle = (patchBelow: Partial<CustomItemStyle>) => {
                setConditions((prev) => ({
                  ...prev,
                  belowLevelMode: 'custom',
                  belowLevelStyle: {
                    ...DEFAULT_BELOW_LEVEL_STYLE,
                    ...(prev.belowLevelStyle ?? {}),
                    ...patchBelow
                  }
                }));
              };
              const previewText = bs.textColor ?? DEFAULT_BELOW_LEVEL_STYLE.textColor!;
              const previewBorder = bs.borderColor ?? DEFAULT_BELOW_LEVEL_STYLE.borderColor!;
              const previewBg = bs.backgroundColor ?? DEFAULT_BELOW_LEVEL_STYLE.backgroundColor!;
              const previewFont = bs.fontSize ?? 28;
              return (
                <div className="csm-row">
                  <div
                    className="csm-row-key"
                    title="Как показывать предметы этой категории, если их iLvl или AreaLevel не попадает в указанный диапазон"
                  >
                    Below Lv <HelpCircle size={12} className="csm-help" />
                  </div>
                  <div
                    className="csm-row-controls"
                    style={{ gap: 8, paddingLeft: 10, flexWrap: 'wrap', alignItems: 'center' }}
                  >
                    <select
                      className="csm-select"
                      value={belowMode}
                      onChange={(e) => {
                        const nextMode = e.target.value as BelowLevelMode;
                        setConditions((prev) => ({
                          ...prev,
                          belowLevelMode: nextMode,
                          belowLevelStyle:
                            nextMode === 'custom'
                              ? { ...DEFAULT_BELOW_LEVEL_STYLE, ...(prev.belowLevelStyle ?? {}) }
                              : prev.belowLevelStyle
                        }));
                      }}
                    >
                      <option value="small_gray">Маленький серый</option>
                      <option value="custom">Свой стиль</option>
                      <option value="hide">Скрывать (Hide)</option>
                      <option value="default">По общему правилу</option>
                    </select>

                    {belowMode === 'custom' && (
                      <>
                        <label className="csm-extra-field" title="Цвет текста">
                          <span>Текст</span>
                          <input
                            type="color"
                            value={rgbaToHex(previewText)}
                            onChange={(e) => updateBelowStyle({ textColor: hexToRgba(e.target.value, previewText[3]) })}
                            style={{ width: 24, height: 22, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                          />
                        </label>
                        <label className="csm-extra-field" title="Цвет рамки">
                          <span>Рамка</span>
                          <input
                            type="color"
                            value={rgbaToHex(previewBorder)}
                            onChange={(e) => updateBelowStyle({ borderColor: hexToRgba(e.target.value, previewBorder[3]) })}
                            style={{ width: 24, height: 22, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                          />
                        </label>
                        <label className="csm-extra-field" title="Цвет фона">
                          <span>Фон</span>
                          <input
                            type="color"
                            value={rgbaToHex(previewBg)}
                            onChange={(e) => updateBelowStyle({ backgroundColor: hexToRgba(e.target.value, previewBg[3]) })}
                            style={{ width: 24, height: 22, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                          />
                        </label>
                        <label className="csm-extra-field" title="Размер шрифта (18–45)">
                          <span>Шрифт</span>
                          <input
                            type="number"
                            min={18}
                            max={45}
                            className="csm-num"
                            style={{ width: 52 }}
                            value={previewFont}
                            onChange={(e) =>
                              updateBelowStyle({
                                fontSize: Math.max(18, Math.min(45, Number(e.target.value) || 28))
                              })
                            }
                          />
                        </label>
                        <label className="csm-check" style={{ fontSize: '0.76rem' }}>
                          <input
                            type="checkbox"
                            checked={bs.disableDropSound ?? true}
                            onChange={(e) => updateBelowStyle({ disableDropSound: e.target.checked })}
                          />
                          <span>Тихо</span>
                        </label>
                      </>
                    )}

                    {(belowMode === 'small_gray' || belowMode === 'custom') && (
                      <span
                        title="Предпросмотр предмета вне указанного уровня"
                        style={{
                          padding: '2px 8px',
                          borderRadius: 2,
                          border: `1px solid ${rgbaCss(
                            belowMode === 'small_gray' ? DEFAULT_BELOW_LEVEL_STYLE.borderColor! : previewBorder
                          )}`,
                          backgroundColor: rgbaCss(
                            belowMode === 'small_gray' ? DEFAULT_BELOW_LEVEL_STYLE.backgroundColor! : previewBg
                          ),
                          color: rgbaCss(
                            belowMode === 'small_gray' ? DEFAULT_BELOW_LEVEL_STYLE.textColor! : previewText
                          ),
                          fontSize: Math.max(
                            10,
                            Math.min(18, Math.round((belowMode === 'small_gray' ? 28 : previewFont) * 0.44))
                          ),
                          fontFamily: 'Cinzel, serif',
                          lineHeight: 1.25
                        }}
                      >
                        {previewLabel}
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}
        </div>

        {/* Optional Conditions toggle for individual items */}
        {targetKind === 'item' && (
          <div className="csm-extra-wrap">
            <button
              type="button"
              className="csm-extra-toggle"
              onClick={() => setShowConditions((v) => !v)}
            >
              <SlidersHorizontal size={12} />
              {showConditions ? 'Скрыть доп. условия (Тир / Цена / ilvl / Стак)' : 'Доп. условия (Тир / Цена / ilvl / Стак)'}
            </button>
            {showConditions && (
              <div className="csm-extra-grid">
                <label className="csm-extra-field">
                  <span>Тир</span>
                  <select
                    className="csm-select"
                    value={conditions.tierOverride ?? ''}
                    onChange={(e) =>
                      setConditions((prev) => ({
                        ...prev,
                        tierOverride: (e.target.value || undefined) as TierId | undefined
                      }))
                    }
                  >
                    <option value="">По рынку</option>
                    <option value="S">S-Tier</option>
                    <option value="A">A-Tier</option>
                    <option value="B">B-Tier</option>
                    <option value="C">C-Tier</option>
                    <option value="D">D-Tier</option>
                    <option value="HIDE">HIDE</option>
                  </select>
                </label>
                <label className="csm-extra-field">
                  <span>От цены</span>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    placeholder="—"
                    className="csm-num"
                    value={conditions.minPrice?.value ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      setConditions((prev) => ({
                        ...prev,
                        minPrice: raw
                          ? { value: Math.max(0, Number(raw) || 0), unit: prev.minPrice?.unit ?? 'exalted' }
                          : undefined
                      }));
                    }}
                  />
                </label>
                <label className="csm-extra-field">
                  <span>Стак ≥</span>
                  <input
                    type="number"
                    min={1}
                    placeholder="—"
                    className="csm-num"
                    value={conditions.minStackSize ?? ''}
                    onChange={(e) =>
                      setConditions((prev) => ({
                        ...prev,
                        minStackSize: e.target.value ? Math.max(1, Number(e.target.value)) : undefined
                      }))
                    }
                  />
                </label>
                <label className="csm-extra-field">
                  <span>ilvl ≥</span>
                  <input
                    type="number"
                    min={1}
                    max={86}
                    placeholder="—"
                    className="csm-num"
                    value={conditions.minItemLevel ?? ''}
                    onChange={(e) =>
                      setConditions((prev) => ({
                        ...prev,
                        minItemLevel: e.target.value ? Math.max(1, Number(e.target.value)) : undefined
                      }))
                    }
                  />
                </label>
                <label className="csm-extra-field">
                  <span>Quality ≥</span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    placeholder="—"
                    className="csm-num"
                    value={conditions.minQuality ?? ''}
                    onChange={(e) =>
                      setConditions((prev) => ({
                        ...prev,
                        minQuality: e.target.value ? Math.max(1, Number(e.target.value)) : undefined
                      }))
                    }
                  />
                </label>
                <label className="csm-extra-field">
                  <span>Сокеты ≥</span>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    placeholder="—"
                    className="csm-num"
                    value={conditions.minSockets ?? ''}
                    onChange={(e) =>
                      setConditions((prev) => ({
                        ...prev,
                        minSockets: e.target.value ? Math.max(1, Number(e.target.value)) : undefined
                      }))
                    }
                  />
                </label>
              </div>
            )}
          </div>
        )}

        {/* Style Library Drawer */}
        {libraryOpen && (
          <div className="csm-library">
            <div className="csm-library-title">Библиотека стилей</div>
            <div className="csm-library-grid">
              {BUILTIN_LIBRARY.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className="csm-lib-chip"
                  style={{
                    color: entry.style.textColor ? rgbaCss(entry.style.textColor) : '#eceff4',
                    borderColor: entry.style.borderColor ? rgbaCss(entry.style.borderColor) : '#475569',
                    backgroundColor: entry.style.backgroundColor ? rgbaCss(entry.style.backgroundColor) : '#18181b'
                  }}
                  onClick={() => {
                    applyFromStyleObject(entry.style, Boolean(entry.hidden));
                    setLibraryOpen(false);
                  }}
                >
                  {entry.name}
                </button>
              ))}
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="csm-lib-chip"
                  style={{
                    color: p.customStyle.textColor ? rgbaCss(p.customStyle.textColor) : '#eceff4',
                    borderColor: p.customStyle.borderColor ? rgbaCss(p.customStyle.borderColor) : '#f2ca74',
                    backgroundColor: p.customStyle.backgroundColor ? rgbaCss(p.customStyle.backgroundColor) : '#18181b'
                  }}
                  onClick={() => {
                    applyFromStyleObject(p.customStyle, p.visibility === 'hide');
                    setLibraryOpen(false);
                  }}
                >
                  ★ {p.name}
                </button>
              ))}
            </div>
            {onSavePreset && (
              <div className="csm-library-save">
                <input
                  type="text"
                  placeholder="Сохранить текущий стиль как..."
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSaveToLibrary();
                    }
                  }}
                />
                <button
                  type="button"
                  className="csm-btn sm"
                  disabled={busy || !newPresetName.trim()}
                  onClick={() => void handleSaveToLibrary()}
                >
                  <Bookmark size={12} />
                  Сохранить
                </button>
              </div>
            )}
          </div>
        )}

        {/* Footer Actions (matching screenshot 4) */}
        <div className="csm-footer">
          <div className="csm-footer-left">
            <button
              type="button"
              className="csm-btn primary"
              disabled={busy}
              onClick={() => void onApply(serializeCurrent())}
            >
              {busy ? 'Saving...' : 'Apply Changes'}
            </button>
            <button type="button" className="csm-btn" onClick={handleCopy}>
              {copiedNotice ? <Check size={13} /> : <ClipboardCopy size={13} />}
              {copiedNotice ? 'Copied!' : 'Copy'}
            </button>
            <button
              type="button"
              className="csm-btn"
              disabled={!hasClipboard}
              onClick={handlePaste}
              title={hasClipboard ? 'Вставить скопированный стиль' : 'Сначала скопируйте стиль'}
            >
              <ClipboardPaste size={13} />
              Paste
            </button>
            <button
              type="button"
              className={`csm-btn ${libraryOpen ? 'active' : ''}`}
              onClick={() => setLibraryOpen((v) => !v)}
            >
              <Bookmark size={13} />
              From Library
            </button>
          </div>
          <button type="button" className="csm-btn ghost" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
