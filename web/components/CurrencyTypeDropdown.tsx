import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { ItemIcon } from './ItemIcon';

export interface DropdownCategoryOption {
  key: string;
  label: string;
  iconUrl: string | null;
  count: number;
}

export type CurrencyTypePreset = 'all' | 'common' | 'droppable' | 'custom';

interface Props {
  preset: CurrencyTypePreset;
  selectedCategory: string | null;
  customCategories: string[];
  categories: DropdownCategoryOption[];
  onSelectPreset: (preset: CurrencyTypePreset) => void;
  onSelectCategory: (key: string) => void;
  onToggleCustomCategory: (key: string) => void;
}

const PRESET_OPTIONS: Array<{ id: CurrencyTypePreset; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'common', label: 'Common' },
  { id: 'droppable', label: 'Droppable' },
  { id: 'custom', label: 'Custom' }
];

export const CurrencyTypeDropdown: React.FC<Props> = ({
  preset,
  selectedCategory,
  customCategories,
  categories,
  onSelectPreset,
  onSelectCategory,
  onToggleCustomCategory
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch('');
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setSearch('');
      }
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const currentLabel = useMemo(() => {
    if (selectedCategory) {
      return categories.find((c) => c.key === selectedCategory)?.label ?? selectedCategory;
    }
    if (preset === 'custom') {
      return customCategories.length > 0 ? `Custom (${customCategories.length})` : 'Custom';
    }
    return PRESET_OPTIONS.find((p) => p.id === preset)?.label ?? 'Common';
  }, [preset, selectedCategory, customCategories.length, categories]);

  const filteredPresets = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return PRESET_OPTIONS;
    return PRESET_OPTIONS.filter((p) => p.label.toLowerCase().includes(q));
  }, [search]);

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => c.label.toLowerCase().includes(q) || c.key.toLowerCase().includes(q));
  }, [search, categories]);

  return (
    <div className="ctd-wrap" ref={wrapRef}>
      <span className="tl-type-label">Currency Types</span>
      <div
        className={`ctd-trigger ${open ? 'is-open' : ''}`}
        onClick={() => {
          setOpen(true);
          window.setTimeout(() => inputRef.current?.focus(), 0);
        }}
      >
        {open ? (
          <input
            ref={inputRef}
            type="text"
            className="ctd-input"
            placeholder="Search options"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <span className="ctd-value">{currentLabel}</span>
        )}
        <button
          type="button"
          className="ctd-arrow"
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation();
            setOpen((v) => {
              const next = !v;
              if (next) {
                window.setTimeout(() => inputRef.current?.focus(), 0);
              } else {
                setSearch('');
              }
              return next;
            });
          }}
        >
          <ChevronDown size={13} />
        </button>
      </div>

      {open && (
        <div className="ctd-menu" role="listbox">
          {filteredPresets.map((p) => {
            const isActive = !selectedCategory && preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                className={`ctd-option is-preset ${isActive ? 'is-selected' : ''}`}
                onClick={() => {
                  onSelectPreset(p.id);
                  if (p.id !== 'custom') {
                    setOpen(false);
                    setSearch('');
                  }
                }}
              >
                <span>{p.label}</span>
                {isActive && <Check size={13} className="ctd-check" />}
              </button>
            );
          })}

          {filteredCategories.map((cat, idx) => {
            const isCustomMode = !selectedCategory && preset === 'custom';
            const isSelected = isCustomMode
              ? customCategories.includes(cat.key)
              : selectedCategory === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                className={`ctd-option ${idx % 2 === 1 ? 'is-alt' : ''} ${isSelected ? 'is-selected' : ''}`}
                onClick={() => {
                  if (isCustomMode) {
                    onToggleCustomCategory(cat.key);
                  } else {
                    onSelectCategory(cat.key);
                    setOpen(false);
                    setSearch('');
                  }
                }}
              >
                <span className="ctd-opt-left">
                  <ItemIcon src={cat.iconUrl} className="ctd-opt-icon" fallbackClassName="ctd-opt-dot" />
                  <span className="ctd-opt-label">{cat.label}</span>
                </span>
                {isCustomMode && isSelected ? (
                  <Check size={13} className="ctd-check" />
                ) : (
                  <span className="ctd-opt-count tabular">{cat.count}</span>
                )}
              </button>
            );
          })}

          {filteredPresets.length === 0 && filteredCategories.length === 0 && (
            <div className="ctd-empty">Ничего не найдено</div>
          )}
        </div>
      )}
    </div>
  );
};
