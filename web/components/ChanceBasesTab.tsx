import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { EyeOff, Pencil, Search, X } from 'lucide-react';
import type {
  CustomItemStyle,
  ItemOverrideRule,
  MarketItemRow,
  PriceUnit,
  PublicAppConfig,
  RgbaColor,
  StylePreset
} from '../types';
import { ItemHoverTooltip } from './ItemHoverTooltip';
import { ItemIcon } from './ItemIcon';
import { StyleEditorModal, type StyleEditorModalResult } from './StyleEditorModal';
import { TierHeaderPreview, type TierPreviewStyle } from './TierHeaderPreview';
import { rgbaCss, upsertStylePreset } from './StyleEditor';

interface Props {
  league: string;
  config: PublicAppConfig;
  refreshToken: number;
  busy: boolean;
  onSaveConfig: (patch: Record<string, unknown>) => Promise<void>;
  onSavePresets: (presets: StylePreset[]) => Promise<void>;
  onGenerateFilter: () => Promise<void>;
}

type ChanceTierKey = 'favourite' | 'potential' | 'potential_class' | 'other';

interface ChanceBaseGroup {
  baseType: string;
  maxExalted: number;
  avgExalted: number;
  uniques: MarketItemRow[];
}

interface SavedChanceStyle {
  hidden: boolean;
  customStyle: CustomItemStyle;
}

const PINS_KEY = 'poe2_chance_base_pins_v1';

const TIER_META: Record<
  ChanceTierKey,
  {
    label: string;
    subtitle: string;
    isFav?: boolean;
    defaultHidden: boolean;
    defaultStyle: {
      fontSize: number;
      textColor: RgbaColor;
      borderColor: RgbaColor;
      backgroundColor: RgbaColor;
      playEffect?: string;
      minimapIcon?: { size: 0 | 1 | 2; color: string; shape: string };
      alertSound?: { id: number; volume: number };
    };
  }
> = {
  favourite: {
    label: 'Favourite',
    subtitle: 'Top 3 Single-Unique',
    isFav: true,
    defaultHidden: false,
    defaultStyle: {
      fontSize: 42,
      textColor: [255, 255, 255, 255],
      borderColor: [220, 140, 45, 255],
      backgroundColor: [55, 32, 12, 245],
      playEffect: 'Orange',
      minimapIcon: { size: 0, color: 'Orange', shape: 'Star' },
      alertSound: { id: 1, volume: 260 }
    }
  },
  potential: {
    label: 'Potential',
    subtitle: 'Top 10 Highest Average Value',
    defaultHidden: true,
    defaultStyle: {
      fontSize: 36,
      textColor: [235, 235, 235, 255],
      borderColor: [185, 185, 185, 220],
      backgroundColor: [20, 22, 28, 230],
      playEffect: 'White Temp',
      minimapIcon: { size: 2, color: 'White', shape: 'Circle' },
      alertSound: { id: 2, volume: 180 }
    }
  },
  potential_class: {
    label: 'Potential Class-specific',
    subtitle: 'Other',
    defaultHidden: true,
    defaultStyle: {
      fontSize: 35,
      textColor: [220, 220, 220, 255],
      borderColor: [155, 155, 155, 200],
      backgroundColor: [18, 20, 24, 225],
      playEffect: '',
      minimapIcon: undefined,
      alertSound: undefined
    }
  },
  other: {
    label: 'Other',
    subtitle: 'All other bases',
    defaultHidden: true,
    defaultStyle: {
      fontSize: 30,
      textColor: [200, 200, 200, 255],
      borderColor: [120, 120, 120, 180],
      backgroundColor: [14, 14, 18, 210],
      playEffect: '',
      minimapIcon: undefined,
      alertSound: undefined
    }
  }
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function formatEx(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k Ex`;
  if (value >= 10) return `${value.toFixed(0)} Ex`;
  return `${value.toFixed(1)} Ex`;
}

type ModalTarget = { kind: 'tier'; tierKey: ChanceTierKey };

export const ChanceBasesTab: React.FC<Props> = ({
  league,
  config,
  refreshToken,
  busy,
  onSaveConfig,
  onSavePresets,
  onGenerateFilter
}) => {
  const [uniques, setUniques] = useState<MarketItemRow[]>([]);
  const [orbIcons, setOrbIcons] = useState<Record<PriceUnit, string | null>>({
    exalted: null,
    divine: null,
    chaos: null
  });
  const [hoverInfo, setHoverInfo] = useState<{ item: MarketItemRow; x: number; y: number } | null>(null);
  const [headerPreview, setHeaderPreview] = useState<{ style: TierPreviewStyle; rect: DOMRect } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [showAllOther, setShowAllOther] = useState(false);
  const [modalTarget, setModalTarget] = useState<ModalTarget | null>(null);

  const [pins, setPins] = useState<Record<string, ChanceTierKey>>(() => loadJson(PINS_KEY, {}));
  const tierStyles = config.filter.tierListStyles?.chanceBases ?? {};

  const saveStyles = async (next: Partial<Record<ChanceTierKey, SavedChanceStyle>>) => {
    await onSaveConfig({
      filter: {
        ...config.filter,
        useTierListMode: true,
        tierListStyles: {
          ...(config.filter.tierListStyles ?? {}),
          chanceBases: next
        }
      }
    });
    await onGenerateFilter();
  };

  const loadUniques = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/market?limit=2000&category=uniques&tier=all&ruleFilter=all');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Не удалось загрузить базы');
      setUniques(data.items ?? []);
      if (data.orbIcons) setOrbIcons(data.orbIcons);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUniques();
  }, [league, refreshToken, config.filter.itemRules, loadUniques]);

  const savePins = (next: Record<string, ChanceTierKey>) => {
    setPins(next);
    try {
      window.localStorage.setItem(PINS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const loadPlaceholder = null; void loadPlaceholder;

  // Group all uniques by clean baseType (skip Runemastered duplicates and pure jewel bases if desired)
  const allGroups = useMemo<ChanceBaseGroup[]>(() => {
    const map = new Map<string, MarketItemRow[]>();
    for (const u of uniques) {
      const base = u.baseType.trim();
      if (!base) continue;
      // Normalize Runemastered/Runeforged prefix if normal base exists
      const list = map.get(base) ?? [];
      if (!list.some((x) => x.name.toLowerCase() === u.name.toLowerCase())) {
        list.push(u);
      }
      map.set(base, list);
    }
    return Array.from(map.entries())
      .map(([baseType, list]) => {
        const sorted = [...list].sort((a, b) => b.exaltedValue - a.exaltedValue);
        const maxExalted = sorted[0]?.exaltedValue ?? 0;
        const avgExalted = sorted.reduce((sum, x) => sum + x.exaltedValue, 0) / sorted.length;
        return { baseType, maxExalted, avgExalted, uniques: sorted };
      })
      .sort((a, b) => b.avgExalted - a.avgExalted);
  }, [uniques]);

  // Compute automatic column assignment (Favourite = top 3 single-unique + config chanceBeltBases, Potential = top 10 avg)
  const assignedColumns = useMemo(() => {
    const cols: Record<ChanceTierKey, ChanceBaseGroup[]> = {
      favourite: [],
      potential: [],
      potential_class: [],
      other: []
    };

    const configChance = new Set(
      (config.filter.gearRules?.chanceBeltBases ?? []).map((b) => b.trim().toLowerCase())
    );

    // Determine unpinned automatic favourite (top 3 by max single-unique value excluding relics/jewels/maps if preferred, or keeping tablets)
    const favCandidates = [...allGroups]
      .filter((g) => !pins[g.baseType] && g.uniques[0]?.rawCategory !== 'sanctum' && g.uniques[0]?.rawCategory !== 'jewel')
      .sort((a, b) => b.maxExalted - a.maxExalted);

    const autoFavSet = new Set<string>();
    for (const g of allGroups) {
      if (!pins[g.baseType] && configChance.has(g.baseType.toLowerCase())) {
        autoFavSet.add(g.baseType);
      }
    }
    for (const g of favCandidates) {
      if (autoFavSet.size >= 3) break;
      autoFavSet.add(g.baseType);
    }

    const autoPotSet = new Set<string>();
    for (const g of allGroups) {
      if (pins[g.baseType] || autoFavSet.has(g.baseType)) continue;
      if (g.uniques[0]?.rawCategory === 'sanctum' || g.uniques[0]?.rawCategory === 'jewel') continue;
      if (autoPotSet.size < 10) autoPotSet.add(g.baseType);
    }

    const q = query.trim().toLowerCase();
    for (const g of allGroups) {
      if (q) {
        const hay = `${g.baseType} ${g.uniques.map((u) => `${u.name} ${u.ruName ?? ''}`).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }

      const pinned = pins[g.baseType];
      if (pinned) {
        cols[pinned].push(g);
      } else if (autoFavSet.has(g.baseType)) {
        cols.favourite.push(g);
      } else if (autoPotSet.has(g.baseType)) {
        cols.potential.push(g);
      } else {
        cols.other.push(g);
      }
    }

    cols.favourite.sort((a, b) => b.maxExalted - a.maxExalted);
    cols.potential.sort((a, b) => b.avgExalted - a.avgExalted);
    cols.other.sort((a, b) => b.maxExalted - a.maxExalted);

    return cols;
  }, [allGroups, pins, config.filter.gearRules?.chanceBeltBases, query]);

  const handleApplyModal = async (res: StyleEditorModalResult) => {
    if (!modalTarget) return;
    await saveStyles({
      ...tierStyles,
      [modalTarget.tierKey]: {
        hidden: res.hidden,
        customStyle: res.customStyle
      }
    });
    setModalTarget(null);
  };

  const handleResetModal = async () => {
    if (!modalTarget) return;
    const next = { ...tierStyles };
    delete next[modalTarget.tierKey];
    await saveStyles(next);
    setModalTarget(null);
  };

  const renderColumn = (tierKey: ChanceTierKey) => {
    const meta = TIER_META[tierKey];
    const groups = assignedColumns[tierKey];
    const saved = tierStyles[tierKey];
    const isHidden = saved?.hidden ?? meta.defaultHidden;
    const isOther = tierKey === 'other';
    const showOtherPrompt = isOther && !showAllOther && !query.trim();
    const tierTextColor = saved?.customStyle.textColor
      ? rgbaCss(saved.customStyle.textColor)
      : undefined;

    return (
      <section key={tierKey} className="cb-col">
        <button
          type="button"
          className={`ut-header ${meta.isFav ? '' : 'is-other'}`}
          onClick={() => {
            setHeaderPreview(null);
            setModalTarget({ kind: 'tier', tierKey });
          }}
          onMouseEnter={(e) => {
            const cs = saved?.customStyle;
            const sample = groups[0]?.baseType ?? (tierKey === 'favourite' ? 'Heavy Belt' : 'Scimitar');
            setHeaderPreview({
              rect: e.currentTarget.getBoundingClientRect(),
              style: {
                label: sample,
                hidden: isHidden,
                fontSize: cs?.fontSize ?? meta.defaultStyle.fontSize,
                textColor: cs?.textColor ?? meta.defaultStyle.textColor,
                borderColor: cs?.borderColor ?? meta.defaultStyle.borderColor,
                backgroundColor: cs?.backgroundColor ?? meta.defaultStyle.backgroundColor,
                playEffect: cs?.playEffect !== undefined ? cs.playEffect : meta.defaultStyle.playEffect
              }
            });
          }}
          onMouseLeave={() => setHeaderPreview(null)}
          title={`Изменить стиль ${meta.label.toUpperCase()}`}
        >
          <span className="ut-header-title">
            {meta.label}
            {meta.isFav ? (
              <span
                className="ut-diamond"
                style={{
                  backgroundColor: saved?.customStyle.borderColor
                    ? rgbaCss(saved.customStyle.borderColor)
                    : undefined
                }}
              />
            ) : (
              <EyeOff size={13} className="ut-other-ico" />
            )}
          </span>
          <Pencil size={11} className="ut-edit-hint" />
        </button>

        <div className="cb-subheader">
          <span>{meta.subtitle}</span>
          {!isHidden && !meta.isFav && (
            <span className="cb-shown-dot" title="Включено отображение" />
          )}
        </div>

        <div className="cb-col-body">
          {showOtherPrompt ? (
            <div className="ut-other-prompt">
              <div className="cb-preview-mini">
                <span className="cb-preview-chip">Scimitar</span>
              </div>
              <p className="ut-other-desc">
                Начни вводить название базы или уника в поиске сверху, чтобы найти любую другую базу.
              </p>
              <label className="ut-show-all">
                <input
                  type="checkbox"
                  checked={showAllOther}
                  onChange={(e) => setShowAllOther(e.target.checked)}
                />
                <span>Show all ({groups.length})</span>
              </label>
            </div>
          ) : groups.length === 0 ? (
            <div className="ut-none-box">None</div>
          ) : (
            groups.map((grp) => (
              <div
                key={grp.baseType}
                className={`cb-base-card tl-item-readonly ${isHidden && !isOther ? 'is-hidden' : ''}`}
              >
                <div className="cb-base-header">
                  <span
                    className="cb-base-name"
                    style={tierTextColor ? { color: tierTextColor } : undefined}
                  >
                    {grp.baseType}
                  </span>
                </div>
                <div className="cb-uniques-list">
                  {grp.uniques.map((u) => (
                    <div
                      key={u.id}
                      className="cb-unique-row"
                      onMouseEnter={(e) => setHoverInfo({ item: u, x: e.clientX, y: e.clientY })}
                      onMouseMove={(e) => setHoverInfo({ item: u, x: e.clientX, y: e.clientY })}
                      onMouseLeave={() => setHoverInfo(null)}
                    >
                      <ItemIcon src={u.iconUrl} className="ut-item-icon" fallbackClassName="ut-item-dot" />
                      <span className="cb-unique-name">{u.name}</span>
                      <span className="cb-unique-price tabular">{formatEx(u.exaltedValue)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
          {isOther && (showAllOther || query.trim()) && (
            <div style={{ padding: '6px 8px', textAlign: 'center' }}>
              <label className="ut-show-all">
                <input
                  type="checkbox"
                  checked={showAllOther}
                  onChange={(e) => setShowAllOther(e.target.checked)}
                />
                <span>Show all ({groups.length})</span>
              </label>
            </div>
          )}
        </div>
      </section>
    );
  };

  const modalProps = (() => {
    if (!modalTarget) return null;
    const meta = TIER_META[modalTarget.tierKey];
    const saved = tierStyles[modalTarget.tierKey];
    const cs = saved?.customStyle;
    return {
      targetName: `${meta.label.toUpperCase()} CHANCE BASES`,
      previewLabel: modalTarget.tierKey === 'favourite' ? 'Heavy Belt' : 'Scimitar',
      subtitle: `Стиль всего столбца «${meta.label}»`,
      initialHidden: saved?.hidden ?? meta.defaultHidden,
      initialStyle: {
        fontSize: cs?.fontSize ?? meta.defaultStyle.fontSize,
        textColor: cs?.textColor ?? meta.defaultStyle.textColor,
        borderColor: cs?.borderColor ?? meta.defaultStyle.borderColor,
        backgroundColor: cs?.backgroundColor ?? meta.defaultStyle.backgroundColor,
        playEffect: cs?.playEffect !== undefined ? cs.playEffect : meta.defaultStyle.playEffect,
        minimapIcon:
          cs?.minimapIcon !== undefined ? cs.minimapIcon : meta.defaultStyle.minimapIcon ?? null,
        alertSound:
          cs?.alertSound !== undefined ? cs.alertSound : meta.defaultStyle.alertSound ?? null,
        disableDropSound: cs?.disableDropSound
      },
      initialOverrideFlags: cs ?? null,
      hasCustomOverride: Boolean(saved)
    };
  })();

  return (
    <div className="tl-root">
      {/* Toolbar */}
      <div className="tl-toolbar">
        <div className="tl-toolbar-left">
          <div className="tl-search-wrap">
            <Search size={14} className="tl-search-icon" />
            <input
              type="text"
              className="tl-search"
              style={{ width: 270 }}
              placeholder="Search by base type or Unique"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button type="button" className="tl-search-clear" onClick={() => setQuery('')}>
                <X size={13} />
              </button>
            )}
          </div>
        </div>
        <div className="tl-toolbar-right">
          {loading && <span className="muted" style={{ fontSize: '0.78rem' }}>Загрузка...</span>}
          <span className="muted" style={{ fontSize: '0.76rem' }}>
            Клик по <strong>заголовку столбца</strong> — изменить стиль всех баз в столбце
          </span>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}

      {/* 4-Column Chance Bases Board */}
      <div className="cb-board">
        {renderColumn('favourite')}
        {renderColumn('potential')}
        {renderColumn('potential_class')}
        {renderColumn('other')}
      </div>

      {/* Tier Header Live Drop Preview */}
      {headerPreview && (
        <TierHeaderPreview style={headerPreview.style} anchorRect={headerPreview.rect} />
      )}

      {/* PoE-style Hover Tooltip */}
      {hoverInfo && (
        <ItemHoverTooltip
          item={hoverInfo.item}
          x={hoverInfo.x}
          y={hoverInfo.y}
          orbIcons={orbIcons}
        />
      )}

      {/* Change Style Modal */}
      {modalTarget && modalProps && (
        <StyleEditorModal
          open
          targetName={modalProps.targetName}
          targetKind="tier"
          previewLabel={modalProps.previewLabel}
          subtitle={modalProps.subtitle}
          initialHidden={modalProps.initialHidden}
          initialStyle={modalProps.initialStyle}
          initialOverrideFlags={modalProps.initialOverrideFlags}
          hasCustomOverride={modalProps.hasCustomOverride}
          presets={config.filter.stylePresets ?? []}
          busy={busy}
          onClose={() => setModalTarget(null)}
          onApply={handleApplyModal}
          onReset={modalProps.hasCustomOverride ? handleResetModal : undefined}
          onSavePreset={async (preset) => {
            await onSavePresets(upsertStylePreset(config.filter.stylePresets ?? [], preset));
          }}
        />
      )}
    </div>
  );
};
