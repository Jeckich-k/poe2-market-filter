import React, { useEffect, useMemo, useState } from 'react';
import { List, Plus, RotateCcw, Save, Search, X } from 'lucide-react';
import { DEFAULT_BASE_LISTS, resolveEffectiveBaseLists } from '../../src/filter/goodGearBases';
import type { BaseListCategory, CustomBaseLists, GearTierConfig } from '../types';

const CATEGORY_META: Array<{ key: BaseListCategory; label: string }> = [
  { key: 'rings', label: 'Кольца' },
  { key: 'amuletsBelts', label: 'Амулеты и пояса' },
  { key: 'weapons', label: 'Оружие' },
  { key: 'armour', label: 'Броня, щиты и колчаны' }
];

interface CatalogEntry {
  baseType: string;
  ruName?: string;
  group: string;
}

interface Props {
  open: boolean;
  baseLists: CustomBaseLists;
  gearTiers: GearTierConfig[];
  catalog: CatalogEntry[];
  busy: boolean;
  onClose: () => void;
  onSave: (next: CustomBaseLists) => Promise<void>;
}

export const TopBasesModal: React.FC<Props> = ({
  open,
  baseLists,
  gearTiers,
  catalog,
  busy,
  onClose,
  onSave
}) => {
  const [draft, setDraft] = useState<CustomBaseLists>(baseLists);
  const [category, setCategory] = useState<BaseListCategory>('weapons');
  const [search, setSearch] = useState('');
  const [addInput, setAddInput] = useState('');
  const [onlyCustomChanges, setOnlyCustomChanges] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(baseLists ?? {});
      setSearch('');
      setAddInput('');
      setOnlyCustomChanges(false);
    }
  }, [open, baseLists]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  const effective = useMemo(() => resolveEffectiveBaseLists(draft), [draft]);
  const ruByBase = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of catalog) {
      if (c.ruName) map.set(c.baseType.toLowerCase(), c.ruName);
    }
    return map;
  }, [catalog]);

  const tiersUsingGoodBases = useMemo(
    () => gearTiers.filter((t) => t.onlyGoodBases && !t.onlySelectedBases).map((t) => t.id),
    [gearTiers]
  );

  const catOverride = draft[category] ?? { added: [], removed: [] };
  const defaultList = DEFAULT_BASE_LISTS[category];
  const defaultLower = useMemo(() => new Set(defaultList.map((b) => b.toLowerCase())), [defaultList]);
  const removedLower = useMemo(
    () => new Set((catOverride.removed ?? []).map((b) => b.toLowerCase())),
    [catOverride.removed]
  );
  const addedLower = useMemo(
    () => new Set((catOverride.added ?? []).map((b) => b.toLowerCase())),
    [catOverride.added]
  );

  const allCategoryRows = useMemo(() => {
    const seen = new Set<string>();
    const rows: Array<{ name: string; ruName?: string; enabled: boolean; isAdded: boolean; isRemoved: boolean }> = [];
    const push = (name: string, isAdded: boolean) => {
      const lower = name.toLowerCase();
      if (!name.trim() || seen.has(lower)) return;
      seen.add(lower);
      const isRemoved = removedLower.has(lower);
      rows.push({
        name,
        ruName: ruByBase.get(lower),
        enabled: !isRemoved,
        isAdded,
        isRemoved
      });
    };

    for (const b of defaultList) push(b, false);
    for (const b of catOverride.added ?? []) {
      if (!defaultLower.has(b.toLowerCase())) push(b, true);
    }

    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (onlyCustomChanges && !r.isAdded && !r.isRemoved) return false;
      if (!q) return true;
      return r.name.toLowerCase().includes(q) || (r.ruName?.toLowerCase().includes(q) ?? false);
    });
  }, [defaultList, catOverride.added, removedLower, defaultLower, ruByBase, search, onlyCustomChanges]);

  const addSuggestions = useMemo(() => {
    const q = addInput.trim().toLowerCase();
    if (q.length < 2) return [];
    const activeSet = new Set(effective[category].map((b) => b.toLowerCase()));
    return catalog
      .filter((c) => {
        const lower = c.baseType.toLowerCase();
        if (activeSet.has(lower)) return false;
        return lower.includes(q) || (c.ruName?.toLowerCase().includes(q) ?? false);
      })
      .slice(0, 8);
  }, [addInput, catalog, effective, category]);

  if (!open) return null;

  const setCatOverride = (nextAdded: string[], nextRemoved: string[]) => {
    const next = { ...draft };
    if (nextAdded.length === 0 && nextRemoved.length === 0) {
      delete next[category];
    } else {
      next[category] = { added: nextAdded, removed: nextRemoved };
    }
    setDraft(next);
  };

  const toggleBase = (name: string) => {
    const lower = name.toLowerCase();
    const isDefault = defaultLower.has(lower);
    const added = [...(catOverride.added ?? [])];
    const removed = [...(catOverride.removed ?? [])];

    if (isDefault) {
      if (removedLower.has(lower)) {
        setCatOverride(added, removed.filter((b) => b.toLowerCase() !== lower));
      } else {
        setCatOverride(added, [...removed, name]);
      }
    } else {
      setCatOverride(added.filter((b) => b.toLowerCase() !== lower), removed);
    }
  };

  const handleAddBase = (rawName: string) => {
    const name = rawName.trim();
    if (!name) return;
    const lower = name.toLowerCase();
    const added = [...(catOverride.added ?? [])];
    const removed = (catOverride.removed ?? []).filter((b) => b.toLowerCase() !== lower);

    if (!defaultLower.has(lower) && !addedLower.has(lower)) {
      added.push(name);
    }
    setCatOverride(added, removed);
    setAddInput('');
  };

  const handleResetCategory = () => {
    const next = { ...draft };
    delete next[category];
    setDraft(next);
  };

  const isDirty = JSON.stringify(draft) !== JSON.stringify(baseLists ?? {});

  const countFor = (key: BaseListCategory): number => effective[key].length;
  const changesFor = (key: BaseListCategory): number =>
    (draft[key]?.added?.length ?? 0) + (draft[key]?.removed?.length ?? 0);

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="top-bases-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="modal-card" style={{ maxWidth: 760, maxHeight: '88vh' }}>
        <div className="modal-header">
          <h2 id="top-bases-modal-title">
            <List size={18} color="#f2ca74" />
            Топ базы экипировки ({effective.allEndgameGear.length})
          </h2>
          <button type="button" className="modal-close-btn" disabled={busy} onClick={onClose} aria-label="Закрыть">
            <X size={15} />
          </button>
        </div>

        <div className="alert info" style={{ margin: 0, fontSize: '0.82rem', lineHeight: 1.45 }}>
          Галочка <strong>«Только топ базы»</strong> ограничивает показ тира общим списком эндгейм-баз ниже
          (общий для T5–T2).
          {tiersUsingGoodBases.length > 0 ? (
            <> Сейчас включена для: <strong>{tiersUsingGoodBases.join(', ')}</strong>.</>
          ) : (
            <> Сейчас не включена ни для одного тира.</>
          )}
          <div style={{ marginTop: 4, opacity: 0.9 }}>
            <strong>Разница режимов:</strong> без галочек — любые базы подходящего тира/ilvl ·{' '}
            <strong>«Только топ базы»</strong> — этот список ·{' '}
            <strong>«Только выбранные»</strong> — только базы, отмеченные вручную ниже на вкладке Items.
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {CATEGORY_META.map((c) => {
            const active = category === c.key;
            const changed = changesFor(c.key);
            return (
              <button
                key={c.key}
                type="button"
                className={`btn sm ${active ? 'primary' : ''}`}
                onClick={() => {
                  setCategory(c.key);
                  setSearch('');
                }}
              >
                {c.label} <span className="tabular">({countFor(c.key)})</span>
                {changed > 0 && <span style={{ marginLeft: 4, opacity: 0.85 }}>• {changed}</span>}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 220px' }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по названию базы..."
              style={{ width: '100%', paddingLeft: 32 }}
            />
          </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.8rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={onlyCustomChanges}
              onChange={(e) => setOnlyCustomChanges(e.target.checked)}
            />
            Только изменённые
          </label>

          {changesFor(category) > 0 && (
            <button type="button" className="btn sm" onClick={handleResetCategory} title="Сбросить категорию к стандарту">
              <RotateCcw size={13} />
              Сбросить
            </button>
          )}
        </div>

        <div style={{ position: 'relative', display: 'flex', gap: 6 }}>
          <input
            value={addInput}
            onChange={(e) => setAddInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && addInput.trim()) {
                e.preventDefault();
                handleAddBase(addSuggestions[0]?.baseType ?? addInput);
              }
            }}
            placeholder="Добавить свою базу в список (например, Breach Ring)..."
            style={{ flex: 1 }}
          />
          <button
            type="button"
            className="btn sm"
            disabled={!addInput.trim()}
            onClick={() => handleAddBase(addSuggestions[0]?.baseType ?? addInput)}
          >
            <Plus size={13} />
            Добавить
          </button>

          {addSuggestions.length > 0 && (
            <div
              style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                zIndex: 10,
                marginTop: 4,
                background: '#0f131b',
                border: '1px solid var(--border-strong)',
                borderRadius: 6,
                overflow: 'hidden',
                boxShadow: '0 8px 24px rgba(0,0,0,0.45)'
              }}
            >
              {addSuggestions.map((s) => (
                <button
                  key={s.baseType}
                  type="button"
                  onClick={() => handleAddBase(s.baseType)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '7px 10px',
                    background: 'transparent',
                    border: 0,
                    borderBottom: '1px solid var(--border)',
                    color: 'var(--text)',
                    textAlign: 'left',
                    cursor: 'pointer',
                    fontSize: '0.82rem'
                  }}
                >
                  <span>{s.baseType}</span>
                  {s.ruName && <span className="muted">{s.ruName}</span>}
                </button>
              ))}
            </div>
          )}
        </div>

        <div
          style={{
            overflowY: 'auto',
            maxHeight: 330,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
            gap: 6,
            padding: 8,
            borderRadius: 6,
            border: '1px solid var(--border)',
            background: '#0b0e14'
          }}
        >
          {allCategoryRows.length === 0 ? (
            <div className="muted" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: 18, fontSize: '0.84rem' }}>
              Ничего не найдено.
            </div>
          ) : (
            allCategoryRows.map((row) => (
              <label
                key={row.name}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '5px 8px',
                  borderRadius: 5,
                  border: `1px solid ${row.isAdded ? 'rgba(56,189,248,0.45)' : row.isRemoved ? 'rgba(248,113,113,0.35)' : 'var(--border)'}`,
                  background: row.enabled ? 'rgba(255,255,255,0.03)' : 'rgba(248,113,113,0.05)',
                  opacity: row.enabled ? 1 : 0.6,
                  cursor: 'pointer',
                  fontSize: '0.8rem'
                }}
              >
                <input type="checkbox" checked={row.enabled} onChange={() => toggleBase(row.name)} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                  <span style={{ textDecoration: row.enabled ? 'none' : 'line-through' }}>{row.name}</span>
                  {row.ruName && (
                    <span className="muted" style={{ display: 'block', fontSize: '0.7rem' }}>
                      {row.ruName}
                    </span>
                  )}
                </span>
                {row.isAdded && (
                  <span style={{ fontSize: '0.68rem', color: '#38bdf8' }}>своя</span>
                )}
              </label>
            ))
          )}
        </div>

        <div className="row-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <span className="muted" style={{ fontSize: '0.78rem' }}>
            {isDirty ? 'Есть несохранённые изменения списка.' : 'Изменения применяются сразу ко всем тирам с галочкой «Только топ базы».'}
          </span>
          <div className="row-actions" style={{ gap: 8 }}>
            <button type="button" className="btn" disabled={busy} onClick={onClose}>
              Закрыть
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={busy || !isDirty}
              onClick={() => void onSave(draft).then(onClose)}
            >
              <Save size={14} />
              Сохранить список
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
