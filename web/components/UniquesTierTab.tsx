import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  EyeOff,
  HelpCircle,
  Pencil,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X
} from 'lucide-react';
import type {
  CustomItemStyle,
  ExchangeRates,
  ItemOverrideRule,
  MarketItemRow,
  PriceUnit,
  PublicAppConfig,
  StrictnessPreset,
  StylePreset,
  TierId
} from '../types';
import { ItemHoverTooltip } from './ItemHoverTooltip';
import { ItemIcon } from './ItemIcon';
import { StyleEditorModal, type StyleEditorModalResult } from './StyleEditorModal';
import { TierHeaderPreview, type TierPreviewStyle } from './TierHeaderPreview';
import { rgbaCss, upsertStylePreset } from './StyleEditor';
import {
  UNIQUE_CATEGORY_LABELS,
  UNIQUE_CATEGORY_OPTIONS,
  UNIQUE_CATEGORY_ORDER,
  UNIQUE_TIER_META,
  defaultUniqueThresholds,
  mapUniqueCategory,
  resolveDefaultUniqueTier,
  type UniqueCategoryKey,
  type UniqueThresholds,
  type UniqueTierKey
} from '../utils/uniqueTiers';

interface Props {
  league: string;
  config: PublicAppConfig;
  rates: ExchangeRates | null;
  refreshToken: number;
  busy: boolean;
  onSaveConfig: (patch: Record<string, unknown>) => Promise<void>;
  onApplyPreset: (strictness: StrictnessPreset) => Promise<void>;
  onSavePresets: (presets: StylePreset[]) => Promise<void>;
  onGenerateFilter: () => Promise<void>;
}

const STRICTNESS_ORDER: StrictnessPreset[] = ['soft', 'semi-strict', 'strict', 'very-strict'];
const STRICTNESS_LABELS: Record<StrictnessPreset, string> = {
  soft: 'Soft',
  'semi-strict': 'Semi-Strict',
  strict: 'Strict',
  'very-strict': 'Very Strict'
};

const PINS_STORAGE_KEY = 'poe2_unique_tier_pins_v1';
const TIER_STYLES_STORAGE_KEY = 'poe2_unique_tier_styles_v1';
const THRESHOLDS_STORAGE_KEY = 'poe2_unique_thresholds_v1';

const TIER_PRIORITY_ORDER: UniqueTierKey[] = [
  'excellent',
  'restricted',
  'good',
  'class_specific',
  'potential',
  'other'
];

interface SavedTierStyle {
  hidden: boolean;
  customStyle: CustomItemStyle;
}

function loadJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function formatPrice(item: MarketItemRow): string {
  if (item.divineValue >= 0.95) {
    return `${item.divineValue >= 10 ? item.divineValue.toFixed(0) : item.divineValue.toFixed(1)} Div`;
  }
  if (item.exaltedValue >= 1) {
    return `${item.exaltedValue >= 100 ? item.exaltedValue.toFixed(0) : item.exaltedValue.toFixed(1)} Ex`;
  }
  return `${item.exaltedValue.toFixed(2)} Ex`;
}

function formatThresholdEx(value: number, rates: ExchangeRates | null): string {
  if (rates && rates.divineInExalted > 0 && value >= rates.divineInExalted * 1.5) {
    return `${(value / rates.divineInExalted).toFixed(1)} Div`;
  }
  return `${value}`;
}

type UniqueModalTarget = { kind: 'tier'; tierKey: UniqueTierKey };

export const UniquesTierTab: React.FC<Props> = ({
  league,
  config,
  rates,
  refreshToken,
  busy,
  onSaveConfig,
  onApplyPreset,
  onSavePresets,
  onGenerateFilter
}) => {
  const [items, setItems] = useState<MarketItemRow[]>([]);
  const [orbIcons, setOrbIcons] = useState<Record<PriceUnit, string | null>>({
    exalted: null,
    divine: null,
    chaos: null
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<UniqueCategoryKey>('all');
  const [catOpen, setCatOpen] = useState(false);
  const catRef = useRef<HTMLDivElement>(null);

  const [groupByBase, setGroupByBase] = useState(true);
  const [showAllOther, setShowAllOther] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<{ item: MarketItemRow; x: number; y: number } | null>(null);
  const [headerPreview, setHeaderPreview] = useState<{ style: TierPreviewStyle; rect: DOMRect } | null>(null);
  const [modalTarget, setModalTarget] = useState<UniqueModalTarget | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [pins, setPins] = useState<Record<string, UniqueTierKey>>(() =>
    loadJsonStorage(PINS_STORAGE_KEY, {})
  );
  const tierStyles = config.filter.tierListStyles?.uniques ?? {};

  const saveTierStyles = async (next: Partial<Record<UniqueTierKey, SavedTierStyle>>) => {
    try {
      window.localStorage.setItem(TIER_STYLES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    await onSaveConfig({
      filter: {
        ...config.filter,
        useTierListMode: true,
        tierListStyles: {
          ...(config.filter.tierListStyles ?? {}),
          uniques: next
        }
      }
    });
    await onGenerateFilter();
  };
  const [customThresholds, setCustomThresholds] = useState<UniqueThresholds | null>(() =>
    loadJsonStorage<UniqueThresholds | null>(THRESHOLDS_STORAGE_KEY, null)
  );
  const [draftThresholds, setDraftThresholds] = useState<UniqueThresholds>(() =>
    loadJsonStorage<UniqueThresholds | null>(THRESHOLDS_STORAGE_KEY, null) ??
    defaultUniqueThresholds(config.filter.strictness)
  );

  const thresholds = useMemo(
    () => customThresholds ?? defaultUniqueThresholds(config.filter.strictness),
    [customThresholds, config.filter.strictness]
  );

  useEffect(() => {
    setDraftThresholds(thresholds);
  }, [thresholds]);

  useEffect(() => {
    if (!catOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (catRef.current && !catRef.current.contains(e.target as Node)) setCatOpen(false);
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [catOpen]);

  const loadUniques = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/market?limit=2000&category=uniques&tier=all&ruleFilter=all');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Не удалось загрузить уники');
      setItems(data.items ?? []);
      if (data.orbIcons) setOrbIcons(data.orbIcons);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUniques();
  }, [league, refreshToken, config.filter.itemRules, config.filter.tiers, loadUniques]);

  const savePins = (next: Record<string, UniqueTierKey>) => {
    setPins(next);
    try {
      window.localStorage.setItem(PINS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const loadPlaceholder = null; void loadPlaceholder;

  const sharedBaseMaxExalted = useMemo(() => {
    const map = new Map<string, number>();
    for (const it of items) {
      const bKey = it.baseType.trim().toLowerCase();
      const prev = map.get(bKey) ?? 0;
      if (it.exaltedValue > prev) map.set(bKey, it.exaltedValue);
    }
    return map;
  }, [items]);

  // Resolve tier for every unique (respecting pins and optional Always Group by Base Type)
  const itemTierMap = useMemo(() => {
    const rawMap = new Map<string, UniqueTierKey>();
    for (const it of items) {
      const t = resolveDefaultUniqueTier(it, thresholds, sharedBaseMaxExalted, pins[it.ruleKey]);
      rawMap.set(it.id, t);
    }

    if (!groupByBase) return rawMap;

    // Group by baseType and promote all members on that base to the highest priority tier
    const baseBest = new Map<string, UniqueTierKey>();
    for (const it of items) {
      const bKey = it.baseType.trim().toLowerCase();
      const curTier = rawMap.get(it.id) ?? 'other';
      const prevBest = baseBest.get(bKey);
      if (!prevBest || TIER_PRIORITY_ORDER.indexOf(curTier) < TIER_PRIORITY_ORDER.indexOf(prevBest)) {
        baseBest.set(bKey, curTier);
      }
    }

    const groupedMap = new Map<string, UniqueTierKey>();
    for (const it of items) {
      const bKey = it.baseType.trim().toLowerCase();
      groupedMap.set(it.id, baseBest.get(bKey) ?? 'other');
    }
    return groupedMap;
  }, [items, thresholds, sharedBaseMaxExalted, pins, groupByBase]);

  // Filter by Category dropdown & Search query
  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (category !== 'all' && mapUniqueCategory(it) !== category) return false;
      if (q) {
        const hay = `${it.name} ${it.ruName ?? ''} ${it.baseType} ${it.rawCategory}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, category, query]);

  // Group items -> tier -> category -> baseType -> items[]
  const board = useMemo(() => {
    const result = new Map<
      UniqueTierKey,
      Array<{
        catKey: Exclude<UniqueCategoryKey, 'all'>;
        catLabel: string;
        bases: Array<{ baseType: string; items: MarketItemRow[] }>;
      }>
    >();

    const tierBuckets = new Map<
      UniqueTierKey,
      Map<Exclude<UniqueCategoryKey, 'all'>, Map<string, MarketItemRow[]>>
    >();
    const allTierKeys: UniqueTierKey[] = [
      'excellent',
      'good',
      'class_specific',
      'potential',
      'restricted',
      'other'
    ];
    for (const tk of allTierKeys) tierBuckets.set(tk, new Map());

    for (const it of filteredItems) {
      const tk = itemTierMap.get(it.id) ?? 'other';
      const catKey = mapUniqueCategory(it);
      const catMap = tierBuckets.get(tk)!;
      if (!catMap.has(catKey)) catMap.set(catKey, new Map());
      const baseMap = catMap.get(catKey)!;
      const bKey = it.baseType.trim();
      const arr = baseMap.get(bKey) ?? [];
      arr.push(it);
      baseMap.set(bKey, arr);
    }

    for (const tk of allTierKeys) {
      const catMap = tierBuckets.get(tk)!;
      const cats: Array<{
        catKey: Exclude<UniqueCategoryKey, 'all'>;
        catLabel: string;
        bases: Array<{ baseType: string; items: MarketItemRow[] }>;
      }> = [];
      for (const catKey of UNIQUE_CATEGORY_ORDER) {
        const baseMap = catMap.get(catKey);
        if (!baseMap || baseMap.size === 0) continue;
        const bases = Array.from(baseMap.entries())
          .map(([baseType, list]) => ({
            baseType,
            items: [...list].sort((a, b) => b.exaltedValue - a.exaltedValue)
          }))
          .sort((a, b) => (b.items[0]?.exaltedValue ?? 0) - (a.items[0]?.exaltedValue ?? 0));
        cats.push({ catKey, catLabel: UNIQUE_CATEGORY_LABELS[catKey], bases });
      }
      result.set(tk, cats);
    }

    return result;
  }, [filteredItems, itemTierMap]);

  const countTier = (tk: UniqueTierKey): number =>
    (board.get(tk) ?? []).reduce(
      (sum, c) => sum + c.bases.reduce((s2, b) => s2 + b.items.length, 0),
      0
    );

  const buildItemRule = (item: MarketItemRow, patch: Partial<ItemOverrideRule>): ItemOverrideRule => {
    const existing = item.itemRule;
    return {
      key: item.ruleKey,
      name: item.name,
      baseType: item.baseType,
      kind: 'unique',
      rarity: 'Unique',
      visibility: existing?.visibility ?? 'auto',
      tierOverride: existing?.tierOverride,
      minItemLevel: existing?.minItemLevel,
      maxItemLevel: existing?.maxItemLevel,
      minAreaLevel: existing?.minAreaLevel,
      maxAreaLevel: existing?.maxAreaLevel,
      minStackSize: existing?.minStackSize,
      minQuality: existing?.minQuality,
      minSockets: existing?.minSockets,
      minPrice: existing?.minPrice,
      customStyle: existing?.customStyle,
      ...patch
    };
  };

  const handleApplyModal = async (res: StyleEditorModalResult) => {
    if (!modalTarget) return;
    await saveTierStyles({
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
    await saveTierStyles(next);
    setModalTarget(null);
  };

  const renderSection = (
    tierKey: UniqueTierKey,
    subtitle: string,
    opts?: { isOther?: boolean; showOrb?: boolean; isStackedTop?: boolean }
  ) => {
    const meta = UNIQUE_TIER_META[tierKey];
    const cats = board.get(tierKey) ?? [];
    const totalCount = countTier(tierKey);
    const saved = tierStyles[tierKey];
    const isHiddenTier = saved?.hidden ?? meta.defaultHidden;
    const shouldHideItems = opts?.isOther && !showAllOther && !query.trim();

    return (
      <div
        className={`ut-section ${opts?.isOther ? 'is-other' : ''} ${opts?.isStackedTop ? 'is-stacked-top' : ''}`}
      >
        <button
          type="button"
          className={`ut-header ${opts?.isOther ? 'is-other' : ''}`}
          onClick={() => {
            setHeaderPreview(null);
            setModalTarget({ kind: 'tier', tierKey });
          }}
          onMouseEnter={(e) => {
            const cs = saved?.customStyle;
            const sample = cats[0]?.bases[0]?.items[0]?.name ?? `${meta.label} Unique`;
            setHeaderPreview({
              rect: e.currentTarget.getBoundingClientRect(),
              style: {
                label: sample,
                hidden: isHiddenTier,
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
            {opts?.isOther ? (
              <EyeOff size={13} className="ut-other-ico" />
            ) : (
              <span
                className="ut-diamond"
                style={{
                  backgroundColor: saved?.customStyle.borderColor
                    ? rgbaCss(saved.customStyle.borderColor)
                    : undefined
                }}
              />
            )}
          </span>
          <Pencil size={11} className="ut-edit-hint" />
        </button>

        <div className="ut-subheader">
          <span>{subtitle}</span>
          {opts?.showOrb && orbIcons.exalted && (
            <ItemIcon src={orbIcons.exalted} className="tl-orb-mini" />
          )}
          {isHiddenTier && !opts?.isOther && <EyeOff size={11} style={{ color: '#ef4444' }} />}
        </div>

        <div className="ut-section-body">
          {shouldHideItems ? (
            <div className="ut-other-prompt">
              <div className="ut-other-heading">Search for Other Uniques</div>
              <p className="ut-other-desc">
                Начни вводить название или базу в поиске сверху, чтобы найти любой другой уник.
              </p>
              <label className="ut-show-all">
                <input
                  type="checkbox"
                  checked={showAllOther}
                  onChange={(e) => setShowAllOther(e.target.checked)}
                />
                <span>Show all ({totalCount})</span>
              </label>
              <div className="ut-other-note">
                Сюда попадают дешёвые уники ниже порога Good (скрываются в фильтре).
              </div>
            </div>
          ) : cats.length === 0 ? (
            <div className="ut-none-box">None</div>
          ) : (
            cats.map((cat) => (
              <div key={cat.catKey} className="ut-cat-block">
                <div className="ut-cat-title">{cat.catLabel}</div>
                {cat.bases.map((baseGroup) => {
                  const tierCustomColor = saved?.customStyle.textColor
                    ? rgbaCss(saved.customStyle.textColor)
                    : undefined;

                  return (
                    <div key={baseGroup.baseType} className="ut-base-block">
                      <div className="ut-base-title tl-cat-static">
                        <span>{baseGroup.baseType}</span>
                      </div>

                      <div className="ut-base-items">
                        {baseGroup.items.map((item) => {
                          const isItemHidden = isHiddenTier || item.itemRule?.visibility === 'hide';

                          return (
                            <div
                              key={item.id}
                              className={`ut-item tl-item-readonly ${isItemHidden ? 'is-hidden' : ''}`}
                              onMouseEnter={(e) => setHoverInfo({ item, x: e.clientX, y: e.clientY })}
                              onMouseMove={(e) => setHoverInfo({ item, x: e.clientX, y: e.clientY })}
                              onMouseLeave={() => setHoverInfo(null)}
                            >
                              <ItemIcon src={item.iconUrl} className="ut-item-icon" fallbackClassName="ut-item-dot" />
                              <span
                                className="ut-item-name"
                                style={tierCustomColor ? { color: tierCustomColor } : undefined}
                              >
                                {item.name}
                              </span>
                              <span className="ut-item-right">
                                <span className="ut-item-price tabular">{formatPrice(item)}</span>
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))
          )}
          {opts?.isOther && (showAllOther || query.trim()) && (
            <div style={{ padding: '6px 8px', textAlign: 'center' }}>
              <label className="ut-show-all">
                <input
                  type="checkbox"
                  checked={showAllOther}
                  onChange={(e) => setShowAllOther(e.target.checked)}
                />
                <span>Show all ({totalCount})</span>
              </label>
            </div>
          )}
        </div>
      </div>
    );
  };

  const modalProps = (() => {
    if (!modalTarget) return null;
    const meta = UNIQUE_TIER_META[modalTarget.tierKey];
    const saved = tierStyles[modalTarget.tierKey];
    const cs = saved?.customStyle;
    return {
      targetName: `${meta.label.toUpperCase()} UNIQUES`,
      previewLabel:
        modalTarget.tierKey === 'excellent'
          ? 'Mageblood'
          : modalTarget.tierKey === 'restricted'
            ? 'Headhunter'
            : modalTarget.tierKey === 'potential'
              ? 'The Dark Defiler'
              : 'Unique Item',
      subtitle: `Стиль всего столбца «${meta.label}» (${countTier(modalTarget.tierKey)} предметов)`,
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

  const strictnessIndex = Math.max(0, STRICTNESS_ORDER.indexOf(config.filter.strictness));
  const currentCatLabel =
    UNIQUE_CATEGORY_OPTIONS.find((o) => o.key === category)?.label ?? 'All';

  return (
    <div className="tl-root">
      {/* Toolbar (matching Screenshots 1 & 8) */}
      <div className="tl-toolbar">
        <div className="tl-toolbar-left">
          <div className="tl-search-wrap">
            <Search size={14} className="tl-search-icon" />
            <input
              type="text"
              className="tl-search"
              style={{ width: 280 }}
              placeholder="Search by name, base type, boss or content"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button type="button" className="tl-search-clear" onClick={() => setQuery('')}>
                <X size={13} />
              </button>
            )}
          </div>

          <div className="ut-cat-dd-wrap" ref={catRef}>
            <span className="tl-type-label">Category</span>
            <button
              type="button"
              className={`ut-cat-dd-trigger ${catOpen ? 'is-open' : ''}`}
              onClick={() => setCatOpen((v) => !v)}
            >
              <span>{currentCatLabel}</span>
              <ChevronDown size={13} />
            </button>
            {catOpen && (
              <div className="ut-cat-dd-menu">
                {UNIQUE_CATEGORY_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    className={`ut-cat-dd-opt ${category === opt.key ? 'is-selected' : ''}`}
                    onClick={() => {
                      setCategory(opt.key);
                      setCatOpen(false);
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <label className="ut-group-check" title="Все уники на одной базе (например Heavy Belt) группируются в старший тир этой базы">
            <input
              type="checkbox"
              checked={groupByBase}
              onChange={(e) => setGroupByBase(e.target.checked)}
            />
            <span>Always group by Base Type</span>
          </label>
        </div>

        <div className="tl-toolbar-right">
          <div className="tl-mode-wrap">
            <span className="tl-mode-label">
              Change tiering Mode <HelpCircle size={12} className="tl-help-icon" />
            </span>
            <input
              type="range"
              className="tl-mode-slider"
              min={0}
              max={3}
              step={1}
              value={strictnessIndex}
              onChange={(e) => {
                setCustomThresholds(null);
                try {
                  window.localStorage.removeItem(THRESHOLDS_STORAGE_KEY);
                } catch {
                  // ignore
                }
                void onApplyPreset(STRICTNESS_ORDER[Number(e.target.value)]);
              }}
            />
            <span className="tl-mode-value">{STRICTNESS_LABELS[config.filter.strictness]}</span>
          </div>

          <button
            type="button"
            className="tl-settings-btn"
            title="Настройки порогов Excellent / Good"
            onClick={() => setSettingsOpen(true)}
          >
            <SlidersHorizontal size={15} />
          </button>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}
      {loading && <div className="muted" style={{ fontSize: '0.78rem', paddingLeft: 4 }}>Загрузка уников...</div>}

      {/* 5-Column Unique Tier Board */}
      <div className="ut-board">
        <div className="ut-col">
          {renderSection('excellent', `≥ ${formatThresholdEx(thresholds.excellent, rates)}`, { showOrb: true })}
        </div>

        <div className="ut-col">
          {renderSection('good', `≥ ${formatThresholdEx(thresholds.good, rates)}`, { showOrb: true })}
        </div>

        <div className="ut-col ut-col-stacked">
          {renderSection('class_specific', `≤ ${thresholds.good}`, { showOrb: true, isStackedTop: true })}
          {renderSection('potential', 'High variance (?)')}
        </div>

        <div className="ut-col">
          {renderSection('restricted', 'Drop-Restricted (?)')}
        </div>

        <div className="ut-col ut-col-other">
          {renderSection('other', `≤ ${thresholds.good}`, { showOrb: true, isOther: true })}
        </div>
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
          rates={rates}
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

      {/* Unique Thresholds Modal */}
      {settingsOpen && (
        <div className="csm-overlay" onClick={() => setSettingsOpen(false)}>
          <div className="csm-modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="csm-header">
              <h2 className="csm-title">
                <span className="csm-title-prefix">Пороги</span>{' '}
                <span className="csm-title-target">Uniques</span>
              </h2>
              <button type="button" className="csm-close" onClick={() => setSettingsOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <div style={{ padding: '0 20px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label className="tl-threshold-row">
                <span className="ut-diamond" />
                <span style={{ flex: 1 }}>Excellent от (Exalted)</span>
                <input
                  type="number"
                  min={1}
                  style={{ width: 96 }}
                  value={draftThresholds.excellent}
                  onChange={(e) =>
                    setDraftThresholds((p) => ({ ...p, excellent: Math.max(1, Number(e.target.value) || 1) }))
                  }
                />
              </label>
              <label className="tl-threshold-row">
                <span className="ut-diamond" />
                <span style={{ flex: 1 }}>Good от (Exalted)</span>
                <input
                  type="number"
                  min={0}
                  style={{ width: 96 }}
                  value={draftThresholds.good}
                  onChange={(e) =>
                    setDraftThresholds((p) => ({ ...p, good: Math.max(0, Number(e.target.value) || 0) }))
                  }
                />
              </label>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
                <button
                  type="button"
                  className="csm-btn ghost sm"
                  onClick={() => {
                    setCustomThresholds(null);
                    try {
                      window.localStorage.removeItem(THRESHOLDS_STORAGE_KEY);
                    } catch {
                      // ignore
                    }
                    setSettingsOpen(false);
                  }}
                >
                  По умолчанию
                </button>
                <button
                  type="button"
                  className="csm-btn primary sm"
                  onClick={() => {
                    setCustomThresholds(draftThresholds);
                    try {
                      window.localStorage.setItem(THRESHOLDS_STORAGE_KEY, JSON.stringify(draftThresholds));
                    } catch {
                      // ignore
                    }
                    setSettingsOpen(false);
                  }}
                >
                  Apply
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
