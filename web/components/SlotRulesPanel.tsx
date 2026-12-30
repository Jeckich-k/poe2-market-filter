import React from 'react';
import { RotateCcw, Save, SlidersHorizontal } from 'lucide-react';
import type { ItemSlotKey, SlotItemLevelRule, SlotRarityFilter } from '../types';

interface Props {
  slotRules: Partial<Record<ItemSlotKey, SlotItemLevelRule>>;
  defaultIlvl: number;
  busy: boolean;
  onChangeSlotRules: (next: Partial<Record<ItemSlotKey, SlotItemLevelRule>>, autoApply?: boolean) => void;
  onSaveAndGenerate: () => Promise<void>;
}

interface SlotDef {
  key: ItemSlotKey;
  label: string;
  enHint: string;
  supportsGoodBases: boolean;
}

const SLOT_DEFS: SlotDef[] = [
  { key: 'rings', label: 'Кольца', enHint: 'Rings', supportsGoodBases: true },
  { key: 'amulets', label: 'Амулеты', enHint: 'Amulets', supportsGoodBases: true },
  { key: 'belts', label: 'Пояса', enHint: 'Belts (шанс-базы защищены)', supportsGoodBases: true },
  { key: 'helmets', label: 'Шлемы', enHint: 'Helmets', supportsGoodBases: true },
  { key: 'body_armours', label: 'Броня / Тушки', enHint: 'Body Armours', supportsGoodBases: true },
  { key: 'gloves', label: 'Перчатки', enHint: 'Gloves', supportsGoodBases: true },
  { key: 'boots', label: 'Сапоги', enHint: 'Boots', supportsGoodBases: true },
  { key: 'weapons', label: 'Оружие', enHint: 'Weapons', supportsGoodBases: true },
  { key: 'offhands', label: 'Щиты / Фокусы / Колчаны', enHint: 'Shields / Foci / Quivers', supportsGoodBases: true },
  { key: 'flasks', label: 'Флаконы', enHint: 'Life / Mana Flasks', supportsGoodBases: false },
  { key: 'charms', label: 'Чармы', enHint: 'Charms', supportsGoodBases: false },
  { key: 'jewels', label: 'Самоцветы', enHint: 'Jewels', supportsGoodBases: false }
];

const QUICK_LEVELS = [75, 79, 80, 81, 82, 84];

export const SlotRulesPanel: React.FC<Props> = ({
  slotRules,
  defaultIlvl,
  busy,
  onChangeSlotRules,
  onSaveAndGenerate
}) => {
  const activeCount = Object.keys(slotRules).length;

  const updateSlot = (key: ItemSlotKey, patch: Partial<SlotItemLevelRule>, autoApply = true) => {
    const existing: SlotItemLevelRule = slotRules[key] ?? {
      enabled: true,
      minItemLevel: defaultIlvl || 75,
      rarity: 'all',
      onlyGoodBases: false
    };
    onChangeSlotRules(
      {
        ...slotRules,
        [key]: { ...existing, ...patch }
      },
      autoApply
    );
  };

  const clearSlot = (key: ItemSlotKey) => {
    const copy = { ...slotRules };
    delete copy[key];
    onChangeSlotRules(copy, true);
  };

  const applyAllIlvl = (ilvl: number) => {
    const next: Partial<Record<ItemSlotKey, SlotItemLevelRule>> = {};
    for (const def of SLOT_DEFS) {
      const existing = slotRules[def.key];
      next[def.key] = {
        enabled: existing?.enabled ?? true,
        minItemLevel: ilvl,
        rarity: existing?.rarity ?? 'all',
        onlyGoodBases: existing?.onlyGoodBases ?? false
      };
    }
    onChangeSlotRules(next, true);
  };

  return (
    <div className="card">
      <div className="row-actions" style={{ justifyContent: 'space-between', marginBottom: 8, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ marginBottom: 3 }}>
            <SlidersHorizontal size={18} color="#e0ad48" />
            Точный уровень (ItemLevel) и редкость по каждому типу предмета
          </h2>
          <p className="muted" style={{ margin: 0, fontSize: '0.82rem' }}>
            Например: выставь <strong>Кольца → ilvl ≥ 80</strong> или <strong>81</strong> — и всё ниже этого уровня в игре скроется
            (уники и шанс-базы <code>Heavy Belt</code> / <code>Utility Belt</code> остаются защищены).
          </p>
        </div>
        <div className="row-actions" style={{ gap: 6 }}>
          {activeCount > 0 && (
            <button
              type="button"
              className="btn sm"
              disabled={busy}
              onClick={() => onChangeSlotRules({}, true)}
              title="Сбросить все индивидуальные правила по слотам"
            >
              <RotateCcw size={13} />
              Сбросить ({activeCount})
            </button>
          )}
          <button
            type="button"
            className="btn primary sm"
            disabled={busy}
            onClick={() => void onSaveAndGenerate()}
          >
            <Save size={13} />
            Применить и записать .filter
          </button>
        </div>
      </div>

      <div className="row-actions" style={{ gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
        <span className="muted" style={{ fontSize: '0.78rem' }}>Быстро задать всем слотам:</span>
        {QUICK_LEVELS.map((lvl) => (
          <button
            key={lvl}
            type="button"
            className="btn sm"
            style={{ padding: '3px 9px', fontSize: '0.76rem' }}
            onClick={() => applyAllIlvl(lvl)}
          >
            Все {lvl}+
          </button>
        ))}
      </div>

      <div className="scout-table-wrap">
        <table className="scout-table">
          <thead>
            <tr>
              <th>Тип предмета</th>
              <th>Показ</th>
              <th>Минимальный ItemLevel</th>
              <th>Редкость</th>
              <th>Базы</th>
              <th style={{ textAlign: 'right' }}>Сброс</th>
            </tr>
          </thead>
          <tbody>
            {SLOT_DEFS.map((slot) => {
              const rule = slotRules[slot.key];
              const isConfigured = Boolean(rule);
              const enabled = rule?.enabled ?? true;
              const minIlvl = rule?.minItemLevel ?? (defaultIlvl || 75);
              const rarity: SlotRarityFilter = rule?.rarity ?? 'all';
              const onlyGood = Boolean(rule?.onlyGoodBases);

              return (
                <tr key={slot.key} style={{ opacity: isConfigured && !enabled ? 0.58 : 1 }}>
                  <td>
                    <div style={{ fontWeight: 600, fontSize: '0.88rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      {slot.label}
                      {isConfigured && (
                        <span className="pill gold" style={{ fontSize: '0.64rem', padding: '0 6px' }}>
                          активно
                        </span>
                      )}
                    </div>
                    <div className="muted" style={{ fontSize: '0.73rem' }}>{slot.enHint}</div>
                  </td>

                  <td>
                    <button
                      type="button"
                      className={`btn sm ${enabled ? 'primary' : ''}`}
                      style={{ minWidth: 94, fontSize: '0.75rem' }}
                      onClick={() => updateSlot(slot.key, { enabled: !enabled })}
                    >
                      {enabled ? 'Показывать' : 'Скрыто'}
                    </button>
                  </td>

                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <input
                        type="range"
                        min={1}
                        max={86}
                        value={minIlvl}
                        disabled={!enabled}
                        onChange={(e) => updateSlot(slot.key, { minItemLevel: Number(e.target.value) }, false)}
                        onMouseUp={() => void onSaveAndGenerate()}
                        onTouchEnd={() => void onSaveAndGenerate()}
                        onKeyUp={() => void onSaveAndGenerate()}
                        style={{ width: 110, accentColor: '#dfa544', padding: 0, border: 'none', background: 'transparent' }}
                      />
                      <input
                        type="number"
                        min={1}
                        max={86}
                        value={minIlvl}
                        disabled={!enabled}
                        onChange={(e) =>
                          updateSlot(slot.key, {
                            minItemLevel: Math.max(1, Math.min(86, Number(e.target.value) || 1))
                          })
                        }
                        style={{ width: 58, padding: '4px 6px', fontSize: '0.8rem' }}
                      />
                      <div className="row-actions" style={{ gap: 3 }}>
                        {QUICK_LEVELS.map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            disabled={!enabled}
                            className={`btn sm ${isConfigured && minIlvl === lvl ? 'primary' : ''}`}
                            style={{ padding: '2px 6px', fontSize: '0.7rem' }}
                            onClick={() => updateSlot(slot.key, { minItemLevel: lvl })}
                          >
                            {lvl}
                          </button>
                        ))}
                      </div>
                    </div>
                  </td>

                  <td>
                    <select
                      value={rarity}
                      disabled={!enabled}
                      style={{ padding: '4px 8px', fontSize: '0.79rem' }}
                      onChange={(e) => updateSlot(slot.key, { rarity: e.target.value as SlotRarityFilter })}
                    >
                      <option value="all">Все (Normal/Magic/Rare)</option>
                      <option value="magic_rare">Только Magic + Rare</option>
                      <option value="rare">Только Rare (жёлтые)</option>
                      <option value="magic">Только Magic (синие)</option>
                      <option value="normal">Только Normal (белые)</option>
                    </select>
                  </td>

                  <td>
                    {slot.supportsGoodBases ? (
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.79rem', cursor: enabled ? 'pointer' : 'default' }}>
                        <input
                          type="checkbox"
                          disabled={!enabled}
                          checked={onlyGood}
                          onChange={(e) => updateSlot(slot.key, { onlyGoodBases: e.target.checked })}
                        />
                        Только топ-базы
                      </label>
                    ) : (
                      <span className="muted" style={{ fontSize: '0.75rem' }}>Все базы</span>
                    )}
                  </td>

                  <td style={{ textAlign: 'right' }}>
                    {isConfigured ? (
                      <button
                        type="button"
                        className="btn sm"
                        style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                        onClick={() => clearSlot(slot.key)}
                        title="Убрать правило для этого слота (вернуть к общему фильтру)"
                      >
                        Авто
                      </button>
                    ) : (
                      <span className="muted" style={{ fontSize: '0.73rem' }}>авто</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
