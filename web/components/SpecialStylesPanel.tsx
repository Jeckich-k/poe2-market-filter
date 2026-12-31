import React, { useState } from 'react';
import { Palette, Pencil, RotateCcw } from 'lucide-react';
import { specialTier, type SpecialKey, type SpecialStyles } from '../../src/config/specialStyles';
import type { PublicAppConfig } from '../types';
import { rgbaCss } from './StyleEditor';
import { StyleEditorModal, type StyleEditorModalResult } from './StyleEditorModal';
import './specialStyles.css';

const groups: Array<{ name: string; hint: string; keys: SpecialKey[] }> = [
  {
    name: 'Гемы',
    hint: 'Уровень 20 имеет приоритет. Для гемов родословной свой стиль включается после сохранения.',
    keys: ['gem20', 'skill', 'support', 'gem', 'lineage_gems']
  },
  {
    name: 'Валюта и материалы',
    hint: 'Для предметов ниже тира B. У валюты действует порог цены. В режиме тиров отдельный стиль включается после сохранения.',
    keys: ['currency', 'essences', 'fragments', 'delirium', 'breach', 'runes']
  },
  {
    name: 'Золото',
    hint: 'Сохранённый стиль заменяет общий цвет золота для одной группы. Порог и видимость мелких кучек задаются ниже.',
    keys: ['goldHuge', 'gold', 'goldSmall']
  },
  {
    name: 'Экипировка',
    hint: 'Первые три стиля относятся к правилам слотов. Остальные действуют для подходящих баз и предметов без отдельной настройки в Items.',
    keys: ['normal', 'magic', 'rare', 'rings', 'tablet', 'gearHigh', 'gearMid', 'gearBase']
  }
];

interface Props {
  config: PublicAppConfig;
  busy: boolean;
  onSaveConfig: (patch: Record<string, unknown>) => Promise<void>;
}

export function SpecialStylesPanel({ config, busy, onSaveConfig }: Props) {
  const [section, setSection] = useState(0);
  const [edit, setEdit] = useState<SpecialKey | null>(null);
  const group = groups[section];
  const styles = config.filter.tierListStyles ?? {};
  const special = styles.special ?? {};
  const active = edit && specialTier(edit, special);
  const byTier = section === 0 && styles.gemsByTier;
  const save = async (key: SpecialKey, result?: StyleEditorModalResult) => {
    const next = { ...special };
    if (result) {
      next[key] = { hidden: result.hidden, customStyle: result.customStyle } as SpecialStyles[SpecialKey];
    } else {
      delete next[key];
    }
    await onSaveConfig({ filter: { tierListStyles: { ...styles, special: next } } });
    setEdit(null);
  };

  return (
    <section className="card special-styles">
      <h2><Palette size={18} color="#f2ca74" /> Особые стили</h2>
      <p className="muted">У каждого правила свои цвета, звук, луч и значок. Вручную назначенный тир важнее стиля группы.</p>
      <div className="special-tabs">
        {groups.map(({ name }, i) => (
          <button type="button" className={section === i ? 'btn primary sm' : 'btn sm'}
            aria-pressed={section === i} key={name} onClick={() => setSection(i)}>{name}</button>
        ))}
      </div>
      {section === 0 && (
        <label className="special-switch">
          <input type="checkbox" checked={Boolean(styles.gemsByTier)} disabled={busy}
            onChange={e => void onSaveConfig({ filter: { tierListStyles: { ...styles, gemsByTier: e.target.checked } } })} />
          Использовать цвета тиров по цене для гемов
        </label>
      )}
      <p className="muted">{byTier ? 'Отдельные стили сохранены и временно отключены. Для гемов без цены используется тир C.' : group.hint}</p>
      {!byTier && <div className="special-list">
        {group.keys.map(key => {
          const style = specialTier(key, special);
          const custom = Boolean(special[key]);
          return (
            <div className="special-row" key={key}>
              <button type="button" className="special-edit" disabled={busy} onClick={() => setEdit(key)}
                aria-label={`Изменить стиль — ${style.label}`}>
                <span className="special-sample" style={{
                  color: rgbaCss(style.textColor),
                  backgroundColor: rgbaCss(style.backgroundColor),
                  borderColor: rgbaCss(style.borderColor)
                }}>Aa</span>
                <span>{style.label}<small>{style.action === 'Hide' ? 'Скрыто' : custom ? 'Свой стиль' : 'Авто'}</small></span>
                <Pencil size={14} />
              </button>
              {custom && <button className="btn sm" type="button" disabled={busy} title="Сбросить стиль"
                aria-label={`Сбросить стиль — ${style.label}`} onClick={() => void save(key)}><RotateCcw size={14} /></button>}
            </div>
          );
        })}
      </div>}
      {edit && active && (
        <StyleEditorModal open titlePrefix="Стиль" targetName={active.label} targetKind="tier"
          previewLabel={active.label} initialStyle={active} initialHidden={active.action === 'Hide'}
          allowHide={!edit.startsWith('gear')} hasCustomOverride={Boolean(special[edit])}
          presets={config.filter.stylePresets ?? []} busy={busy} onClose={() => setEdit(null)}
          onReset={() => save(edit)} onApply={result => save(edit, result)} />
      )}
    </section>
  );
}
