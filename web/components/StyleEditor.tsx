import React, { useState } from 'react';
import type {
  AlertSoundConfig,
  CustomItemStyle,
  ItemOverrideRule,
  MinimapIconConfig,
  PriceUnit,
  RgbaColor,
  RuleVisibility,
  StylePreset,
  TierId
} from '../types';

export const EFFECT_COLORS = [
  'Red',
  'Yellow',
  'Orange',
  'Cyan',
  'Green',
  'Blue',
  'Purple',
  'Pink',
  'White',
  'Brown',
  'Grey'
] as const;

export const MINIMAP_SHAPES = [
  'Star',
  'Diamond',
  'Circle',
  'Square',
  'Triangle',
  'Cross',
  'Hexagon',
  'Kite',
  'Moon',
  'Raindrop'
] as const;

export function rgbaCss(rgba: RgbaColor): string {
  return `rgba(${rgba[0]}, ${rgba[1]}, ${rgba[2]}, ${(rgba[3] ?? 255) / 255})`;
}

export function rgbaToHex(rgba: RgbaColor): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(rgba[0])}${toHex(rgba[1])}${toHex(rgba[2])}`;
}

export function hexToRgba(hex: string, alpha: number): RgbaColor {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16) || 0;
  const g = Number.parseInt(clean.slice(2, 4), 16) || 0;
  const b = Number.parseInt(clean.slice(4, 6), 16) || 0;
  return [r, g, b, Math.max(0, Math.min(255, Math.round(alpha)))];
}

export const VisibilityToggle: React.FC<{
  value: RuleVisibility;
  onChange: (next: RuleVisibility) => void;
  disabled?: boolean;
}> = ({ value, onChange, disabled }) => (
  <div className="segmented">
    <button
      type="button"
      disabled={disabled}
      className={value === 'auto' ? 'active-auto' : ''}
      onClick={() => onChange('auto')}
      title="Использовать рыночную цену / пресет"
    >
      Авто
    </button>
    <button
      type="button"
      disabled={disabled}
      className={value === 'show' ? 'active-show' : ''}
      onClick={() => onChange('show')}
      title="Всегда показывать этот предмет (Show)"
    >
      Показывать
    </button>
    <button
      type="button"
      disabled={disabled}
      className={value === 'hide' ? 'active-hide' : ''}
      onClick={() => onChange('hide')}
      title="Запретить отображение (Hide)"
    >
      Запретить
    </button>
  </div>
);

interface ColorChannelProps {
  label: string;
  color: RgbaColor;
  onChange: (next: RgbaColor) => void;
}

const ColorChannel: React.FC<ColorChannelProps> = ({ label, color, onChange }) => (
  <div className="color-swatch-box">
    <span>{label}</span>
    <input
      type="color"
      value={rgbaToHex(color)}
      onChange={(e) => onChange(hexToRgba(e.target.value, color[3]))}
    />
    <input
      type="number"
      className="alpha-input"
      min={0}
      max={255}
      title="Прозрачность (0-255)"
      value={color[3]}
      onChange={(e) => onChange([color[0], color[1], color[2], Math.max(0, Math.min(255, Number(e.target.value) || 0))])}
    />
  </div>
);

interface LootStylePickerProps {
  style: {
    textColor: RgbaColor;
    borderColor: RgbaColor;
    backgroundColor: RgbaColor;
    fontSize: number;
    playEffect?: string;
    minimapIcon?: MinimapIconConfig | null;
    alertSound?: AlertSoundConfig | null;
  };
  previewLabel: string;
  onChange: (patch: CustomItemStyle) => void;
}

export const LootStylePicker: React.FC<LootStylePickerProps> = ({
  style,
  previewLabel,
  onChange
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="color-control-grid">
        <ColorChannel
          label="Текст"
          color={style.textColor}
          onChange={(c) => onChange({ textColor: c })}
        />
        <ColorChannel
          label="Рамка"
          color={style.borderColor}
          onChange={(c) => onChange({ borderColor: c })}
        />
        <ColorChannel
          label="Фон"
          color={style.backgroundColor}
          onChange={(c) => onChange({ backgroundColor: c })}
        />
        <div className="color-swatch-box">
          <span>Шрифт</span>
          <input
            type="number"
            className="alpha-input"
            min={18}
            max={45}
            value={style.fontSize}
            onChange={(e) =>
              onChange({ fontSize: Math.max(18, Math.min(45, Number(e.target.value) || 34)) })
            }
          />
        </div>
        <div className="color-swatch-box">
          <span>Луч</span>
          <select
            value={style.playEffect ?? ''}
            onChange={(e) => onChange({ playEffect: e.target.value })}
          >
            <option value="">Без луча</option>
            {EFFECT_COLORS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
            {EFFECT_COLORS.map((c) => (
              <option key={`${c} Temp`} value={`${c} Temp`}>
                {c} (вспышка)
              </option>
            ))}
          </select>
        </div>
        <span
          className="filter-preview-chip"
          style={{
            color: rgbaCss(style.textColor),
            borderColor: rgbaCss(style.borderColor),
            backgroundColor: rgbaCss(style.backgroundColor),
            fontSize: `${Math.max(12, Math.min(20, Math.round(style.fontSize * 0.42)))}px`
          }}
        >
          {previewLabel}
        </span>
      </div>

      <div className="color-control-grid">
        <div className="color-swatch-box">
          <span>Миникарта:</span>
          <select
            value={style.minimapIcon ? 'on' : 'off'}
            onChange={(e) =>
              onChange({
                minimapIcon:
                  e.target.value === 'on'
                    ? { size: 1, color: 'Yellow', shape: 'Circle' }
                    : null
              })
            }
          >
            <option value="off">Нет</option>
            <option value="on">Показывать</option>
          </select>
          {style.minimapIcon && (
            <>
              <select
                value={style.minimapIcon.size}
                onChange={(e) =>
                  onChange({
                    minimapIcon: {
                      ...style.minimapIcon!,
                      size: Number(e.target.value) as 0 | 1 | 2
                    }
                  })
                }
              >
                <option value={0}>Большая (0)</option>
                <option value={1}>Средняя (1)</option>
                <option value={2}>Малая (2)</option>
              </select>
              <select
                value={style.minimapIcon.color}
                onChange={(e) =>
                  onChange({
                    minimapIcon: { ...style.minimapIcon!, color: e.target.value }
                  })
                }
              >
                {EFFECT_COLORS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={style.minimapIcon.shape}
                onChange={(e) =>
                  onChange({
                    minimapIcon: { ...style.minimapIcon!, shape: e.target.value }
                  })
                }
              >
                {MINIMAP_SHAPES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>

        <div className="color-swatch-box">
          <span>Звук:</span>
          <select
            value={style.alertSound ? 'on' : 'off'}
            onChange={(e) =>
              onChange({
                alertSound: e.target.value === 'on' ? { id: 1, volume: 250 } : null
              })
            }
          >
            <option value="off">Выкл</option>
            <option value="on">Вкл</option>
          </select>
          {style.alertSound && (
            <>
              <span>ID</span>
              <input
                type="number"
                className="alpha-input"
                min={1}
                max={16}
                value={style.alertSound.id}
                onChange={(e) =>
                  onChange({
                    alertSound: {
                      ...style.alertSound!,
                      id: Math.max(1, Math.min(16, Number(e.target.value) || 1))
                    }
                  })
                }
              />
              <span>Громк.</span>
              <input
                type="number"
                className="alpha-input"
                min={0}
                max={300}
                value={style.alertSound.volume}
                onChange={(e) =>
                  onChange({
                    alertSound: {
                      ...style.alertSound!,
                      volume: Math.max(0, Math.min(300, Number(e.target.value) || 0))
                    }
                  })
                }
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
};

interface ItemRuleEditorProps {
  rule: ItemOverrideRule;
  style: {
    textColor: RgbaColor;
    borderColor: RgbaColor;
    backgroundColor: RgbaColor;
    fontSize: number;
    playEffect?: string;
    minimapIcon?: MinimapIconConfig | null;
    alertSound?: AlertSoundConfig | null;
  };
  previewLabel: string;
  presets?: StylePreset[];
  onApplyPreset?: (preset: StylePreset) => void;
  onSavePreset?: (preset: StylePreset) => void;
  onDeletePreset?: (presetId: string) => void;
  onStyleChange: (patch: CustomItemStyle) => void;
  onRuleChange: (patch: Partial<ItemOverrideRule>) => void;
  onCopyStyle?: () => void;
  onApplyNow?: () => void;
  onReset?: () => void;
  busy?: boolean;
}

const parseOptionalInt = (val: string): number | undefined => {
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  const n = Number.parseInt(trimmed, 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

const parseOptionalFloat = (val: string): number | undefined => {
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  const n = Number.parseFloat(trimmed);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

export function upsertStylePreset(presets: StylePreset[], incoming: StylePreset): StylePreset[] {
  const targetName = incoming.name.trim().toLowerCase();
  const existingIdx = presets.findIndex(
    (p) => p.id === incoming.id || p.name.trim().toLowerCase() === targetName
  );
  if (existingIdx >= 0) {
    return presets.map((p, idx) =>
      idx === existingIdx ? { ...incoming, id: p.id, name: incoming.name.trim() } : p
    );
  }
  return [...presets, { ...incoming, name: incoming.name.trim() }];
}

export const PresetQuickSelect: React.FC<{
  presets: StylePreset[];
  disabled?: boolean;
  onSelect: (preset: StylePreset) => void;
  onResetDefault?: () => void;
}> = ({ presets, disabled, onSelect, onResetDefault }) => {
  if (presets.length === 0 && !onResetDefault) return null;
  return (
    <select
      value=""
      disabled={disabled}
      title="Быстро применить сохранённый пресет или сбросить на дефолт"
      onChange={(e) => {
        if (e.target.value === '__default__') {
          onResetDefault?.();
          return;
        }
        const picked = presets.find((p) => p.id === e.target.value);
        if (picked) onSelect(picked);
      }}
      style={{
        padding: '3px 6px',
        fontSize: '0.72rem',
        maxWidth: 112,
        background: '#111622',
        borderColor: 'rgba(242, 202, 116, 0.35)',
        color: '#f2ca74'
      }}
    >
      <option value="">Пресет…</option>
      {onResetDefault && (
        <option value="__default__" style={{ color: '#9ca3af', background: '#0e1015' }}>
          ↺ Дефолт
        </option>
      )}
      {presets.map((p) => (
        <option key={p.id} value={p.id} style={{ color: '#eceff4', background: '#0e1015' }}>
          {p.name}
          {p.minPrice
            ? ` (≥ ${p.minPrice.value} ${p.minPrice.unit === 'exalted' ? 'Ex' : p.minPrice.unit === 'chaos' ? 'Ch' : 'Div'})`
            : ''}
        </option>
      ))}
    </select>
  );
};

export const ItemRuleEditor: React.FC<ItemRuleEditorProps> = ({
  rule,
  style,
  previewLabel,
  presets = [],
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
  onStyleChange,
  onRuleChange,
  onCopyStyle,
  onApplyNow,
  onReset,
  busy
}) => {
  const [newPresetName, setNewPresetName] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const matchingPreset = newPresetName.trim()
    ? presets.find((p) => p.name.trim().toLowerCase() === newPresetName.trim().toLowerCase())
    : undefined;

  const handleCreatePreset = () => {
    const clean = newPresetName.trim();
    if (!clean || !onSavePreset) return;
    const preset: StylePreset = {
      id: matchingPreset?.id ?? `preset_${Date.now()}`,
      name: clean,
      visibility: rule.visibility === 'hide' ? 'hide' : 'show',
      tierOverride: rule.tierOverride,
      minPrice: rule.minPrice,
      minItemLevel: rule.minItemLevel,
      maxItemLevel: rule.maxItemLevel,
      minAreaLevel: rule.minAreaLevel,
      maxAreaLevel: rule.maxAreaLevel,
      minStackSize: rule.minStackSize,
      minQuality: rule.minQuality,
      minSockets: rule.minSockets,
      customStyle: {
        textColor: style.textColor,
        borderColor: style.borderColor,
        backgroundColor: style.backgroundColor,
        fontSize: style.fontSize,
        playEffect: style.playEffect ?? '',
        minimapIcon: style.minimapIcon ?? null,
        alertSound: style.alertSound ?? null
      }
    };
    onSavePreset(preset);
    setNewPresetName('');
    setSavedNotice(matchingPreset ? `Обновлён: «${clean}»` : `Сохранён: «${clean}»`);
    window.setTimeout(() => setSavedNotice(null), 2600);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '4px 0' }}>
      {(presets.length > 0 || onSavePreset) && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            padding: '8px 10px',
            borderRadius: 7,
            background: 'rgba(15, 20, 30, 0.72)',
            border: '1px solid var(--border)'
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 7 }}>
            <span style={{ fontSize: '0.79rem', fontWeight: 600, color: '#f2ca74' }}>Пресеты:</span>
            {onReset && (
              <button
                type="button"
                className="pill"
                disabled={busy}
                onClick={onReset}
                title="Сбросить предмет на стандартный вид фильтра (удалить кастомный стиль и условия)"
                style={{
                  padding: '3px 10px',
                  cursor: 'pointer',
                  fontSize: '0.77rem',
                  fontWeight: 600,
                  color: '#cbd5e1',
                  background: '#151922',
                  borderColor: '#475569'
                }}
              >
                ↺ Дефолт
              </button>
            )}
            {presets.length === 0 ? (
              <span className="muted" style={{ fontSize: '0.76rem' }}>
                Пока нет сохранённых пресетов — задай имя ниже и сохрани текущий стиль.
              </span>
            ) : (
              presets.map((p) => (
                <span
                  key={p.id}
                  className="pill"
                  style={{
                    gap: 6,
                    padding: '3px 8px',
                    cursor: 'pointer',
                    borderColor: p.customStyle.borderColor ? rgbaCss(p.customStyle.borderColor) : undefined,
                    backgroundColor: p.customStyle.backgroundColor ? rgbaCss(p.customStyle.backgroundColor) : undefined
                  }}
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onApplyPreset?.(p)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: p.customStyle.textColor ? rgbaCss(p.customStyle.textColor) : '#eceff4',
                      cursor: 'pointer',
                      padding: 0,
                      fontSize: '0.77rem',
                      fontWeight: 600
                    }}
                    title="Применить этот пресет к предмету и сразу записать в .filter"
                  >
                    {p.name}
                    {p.minPrice
                      ? ` (≥ ${p.minPrice.value} ${p.minPrice.unit === 'exalted' ? 'Ex' : p.minPrice.unit === 'chaos' ? 'Ch' : 'Div'})`
                      : ''}
                  </button>
                  {onDeletePreset && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onDeletePreset(p.id)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#d1d5db',
                        cursor: 'pointer',
                        padding: 0,
                        fontSize: '0.78rem'
                      }}
                      title="Удалить пресет"
                    >
                      ×
                    </button>
                  )}
                </span>
              ))
            )}
          </div>

          {onSavePreset && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <input
                type="text"
                placeholder="Имя пресета (напр. Топ валюта)..."
                value={newPresetName}
                onChange={(e) => setNewPresetName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCreatePreset();
                  }
                }}
                style={{ width: 220, maxWidth: '100%', padding: '5px 9px', fontSize: '0.79rem' }}
              />
              <button
                type="button"
                className="btn primary sm"
                disabled={busy || !newPresetName.trim()}
                onClick={handleCreatePreset}
              >
                {matchingPreset ? 'Обновить пресет' : 'Сохранить как пресет'}
              </button>
              {savedNotice && (
                <span style={{ fontSize: '0.78rem', color: '#34d399', fontWeight: 500 }}>
                  {savedNotice}
                </span>
              )}
              <span className="muted" style={{ fontSize: '0.73rem' }}>
                Сохранит цвета, звук, луч, миникарту и условия (тир, цену, ilvl, стак, quality, сокеты).
              </span>
            </div>
          )}
        </div>
      )}

      <div className="color-control-grid">
        <div className="color-swatch-box">
          <span>Тир:</span>
          <select
            value={rule.tierOverride ?? ''}
            onChange={(e) =>
              onRuleChange({ tierOverride: (e.target.value || undefined) as TierId | undefined })
            }
          >
            <option value="">По рынку</option>
            <option value="S">S (Топ)</option>
            <option value="A">A (Высокий)</option>
            <option value="B">B (5+ Ex)</option>
            <option value="C">C (Без подсветки)</option>
            <option value="D">D (Низкий)</option>
            <option value="HIDE">HIDE</option>
          </select>
        </div>

        <div className="color-swatch-box">
          <span>Показывать от:</span>
          <input
            type="number"
            step="0.5"
            min={0}
            placeholder="—"
            style={{ width: 64 }}
            value={rule.minPrice?.value ?? ''}
            onChange={(e) => {
              const v = parseOptionalFloat(e.target.value);
              onRuleChange({
                minPrice:
                  v === undefined
                    ? undefined
                    : { value: v, unit: rule.minPrice?.unit ?? 'exalted' }
              });
            }}
          />
          <select
            value={rule.minPrice?.unit ?? 'exalted'}
            disabled={rule.minPrice === undefined}
            onChange={(e) =>
              onRuleChange({
                minPrice: {
                  value: rule.minPrice?.value ?? 5,
                  unit: e.target.value as PriceUnit
                }
              })
            }
          >
            <option value="exalted">Ex</option>
            <option value="chaos">Chaos</option>
            <option value="divine">Div</option>
          </select>
        </div>

        <div className="color-swatch-box">
          <span>ItemLevel ≥</span>
          <input
            type="number"
            className="alpha-input"
            min={1}
            max={86}
            placeholder="—"
            value={rule.minItemLevel ?? ''}
            onChange={(e) => onRuleChange({ minItemLevel: parseOptionalInt(e.target.value) })}
          />
        </div>

        <div className="color-swatch-box">
          <span>ItemLevel ≤</span>
          <input
            type="number"
            className="alpha-input"
            min={1}
            max={86}
            placeholder="—"
            value={rule.maxItemLevel ?? ''}
            onChange={(e) => onRuleChange({ maxItemLevel: parseOptionalInt(e.target.value) })}
          />
        </div>

        <div className="color-swatch-box">
          <span>AreaLevel ≥</span>
          <input
            type="number"
            className="alpha-input"
            min={1}
            max={100}
            placeholder="—"
            value={rule.minAreaLevel ?? ''}
            onChange={(e) => onRuleChange({ minAreaLevel: parseOptionalInt(e.target.value) })}
          />
        </div>

        <div className="color-swatch-box">
          <span>AreaLevel ≤</span>
          <input
            type="number"
            className="alpha-input"
            min={1}
            max={100}
            placeholder="—"
            value={rule.maxAreaLevel ?? ''}
            onChange={(e) => onRuleChange({ maxAreaLevel: parseOptionalInt(e.target.value) })}
          />
        </div>

        <div className="color-swatch-box">
          <span>Стак ≥</span>
          <input
            type="number"
            className="alpha-input"
            min={1}
            max={5000}
            placeholder="—"
            value={rule.minStackSize ?? ''}
            onChange={(e) => onRuleChange({ minStackSize: parseOptionalInt(e.target.value) })}
          />
        </div>

        <div className="color-swatch-box">
          <span>Quality ≥</span>
          <input
            type="number"
            className="alpha-input"
            min={1}
            max={30}
            placeholder="—"
            value={rule.minQuality ?? ''}
            onChange={(e) => onRuleChange({ minQuality: parseOptionalInt(e.target.value) })}
          />
        </div>

        <div className="color-swatch-box">
          <span>Сокеты ≥</span>
          <input
            type="number"
            className="alpha-input"
            min={1}
            max={6}
            placeholder="—"
            value={rule.minSockets ?? ''}
            onChange={(e) => onRuleChange({ minSockets: parseOptionalInt(e.target.value) })}
          />
        </div>

        {onCopyStyle && (
          <button type="button" className="btn sm" disabled={busy} onClick={onCopyStyle} title="Скопировать этот стиль, чтобы вставить в 1 клик на любой другой предмет">
            Копировать стиль
          </button>
        )}
        {onApplyNow && (
          <button type="button" className="btn primary sm" disabled={busy} onClick={onApplyNow}>
            Применить в .filter
          </button>
        )}
        {onReset && (
          <button type="button" className="btn sm" disabled={busy} onClick={onReset}>
            Сбросить всё
          </button>
        )}
      </div>

      <LootStylePicker style={style} previewLabel={previewLabel} onChange={onStyleChange} />
    </div>
  );
};
