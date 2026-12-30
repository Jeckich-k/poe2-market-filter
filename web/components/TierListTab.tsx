import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Code2,
  Copy,
  Download,
  EyeOff,
  HelpCircle,
  Pencil,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Upload,
  X
} from 'lucide-react';
import type {
  ExchangeRates,
  FilterGroupKey,
  GroupRule,
  ItemLanguage,
  ItemOverrideRule,
  MarketItemRow,
  PriceUnit,
  PublicAppConfig,
  RgbaColor,
  StrictnessPreset,
  StylePreset,
  TierConfig,
  TierId
} from '../types';
import { BasesTab } from './BasesTab';
import {
  CurrencyTypeDropdown,
  type CurrencyTypePreset,
  type DropdownCategoryOption
} from './CurrencyTypeDropdown';
import { ItemHoverTooltip } from './ItemHoverTooltip';
import { ItemIcon } from './ItemIcon';
import { StyleEditorModal, type StyleEditorModalResult } from './StyleEditorModal';
import { TierHeaderPreview, type TierPreviewStyle } from './TierHeaderPreview';
import { upsertStylePreset } from './StyleEditor';
import { classifySubCategory } from '../utils/tierCategories';

interface Props {
  league: string;
  config: PublicAppConfig;
  itemLang: ItemLanguage;
  rates: ExchangeRates | null;
  refreshToken: number;
  busy: boolean;
  onSaveConfig: (patch: Record<string, unknown>) => Promise<void>;
  onApplyPreset: (strictness: StrictnessPreset) => Promise<void>;
  onApplyDefaultHighlights: () => Promise<void>;
  onSaveItemRule: (rule: ItemOverrideRule, remove?: boolean, applyNow?: boolean) => Promise<void>;
  onSavePresets: (presets: StylePreset[]) => Promise<void>;
  onGenerateFilter: () => Promise<void>;
  onExportSettings: () => Promise<void>;
  onOpenImportModal: () => void;
}

type SettingsDrawerTab = 'thresholds' | 'bases' | 'code';

const STRICTNESS_ORDER: StrictnessPreset[] = ['soft', 'semi-strict', 'strict', 'very-strict'];
const STRICTNESS_LABELS: Record<StrictnessPreset, string> = {
  soft: 'Soft',
  'semi-strict': 'Semi-Strict',
  strict: 'Strict',
  'very-strict': 'Very Strict'
};

const DISPLAY_TIER_ORDER: TierId[] = ['S', 'A', 'B', 'C', 'D'];

const CATEGORY_DISPLAY_NAMES: Record<string, string> = {
  currency: 'Currency',
  abyss: 'Abyssal Eyes',
  breach: 'Breach',
  delirium: 'Delirium',
  essences: 'Essences',
  expedition: 'Expedition',
  fragments: 'Map Fragments',
  idols: 'Idols',
  lineage_gems: 'Lineage Gems',
  ritual: 'Omens',
  runes: 'Runes',
  soul_cores: 'Soul Cores',
  uncut_gems: 'Uncut Gems',
  uniques: 'Uniques',
  other: 'Other'
};

function relativeLuminance(rgba: RgbaColor): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(rgba[0]) + 0.7152 * toLinear(rgba[1]) + 0.0722 * toLinear(rgba[2]);
}

function contrastRatio(a: RgbaColor, b: RgbaColor): number {
  const l1 = Math.max(relativeLuminance(a), relativeLuminance(b));
  const l2 = Math.min(relativeLuminance(a), relativeLuminance(b));
  return (l1 + 0.05) / (l2 + 0.05);
}

function mixRgb(a: RgbaColor, b: RgbaColor, t: number): RgbaColor {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return [
    clamp(a[0] + (b[0] - a[0]) * t),
    clamp(a[1] + (b[1] - a[1]) * t),
    clamp(a[2] + (b[2] - a[2]) * t),
    255
  ];
}

function rgbToHex([r, g, b]: RgbaColor): string {
  const hex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

function rgbToColorName([r, g, b]: RgbaColor): string {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));

  if (s < 0.14 || delta < 0.08) {
    if (l >= 0.82) return 'White';
    if (l <= 0.16) return 'Black';
    return 'Grey';
  }

  let h = 0;
  if (max === rn) h = ((gn - bn) / delta) % 6;
  else if (max === gn) h = (bn - rn) / delta + 2;
  else h = (rn - gn) / delta + 4;
  h *= 60;
  if (h < 0) h += 360;

  if (h < 15 || h >= 342) return 'Red';
  if (h < 42) return l < 0.34 ? 'Brown' : 'Orange';
  if (h < 68) return 'Yellow';
  if (h < 162) return 'Green';
  if (h < 200) return 'Cyan';
  if (h < 252) return 'Blue';
  if (h < 302) return 'Purple';
  return 'Pink';
}

function ensureReadableBgForDarkText(textColor: RgbaColor, rawBg?: RgbaColor): RgbaColor {
  const white: RgbaColor = [255, 255, 255, 255];
  let bg: RgbaColor = rawBg && rawBg[3] > 20 ? [rawBg[0], rawBg[1], rawBg[2], 255] : [203, 213, 225, 255];
  for (let i = 0; i < 6 && contrastRatio(textColor, bg) < 5.2; i += 1) {
    bg = mixRgb(bg, white, 0.22);
  }
  if (contrastRatio(textColor, bg) < 4.5) {
    return [214, 220, 230, 255];
  }
  return bg;
}

function getTierHeaderVisual(tier: TierConfig): {
  name: string;
  dotHex: string;
  headerBg: string;
  borderHex: string;
  textHex: string;
} {
  const bg = tier.backgroundColor;
  const brd = tier.borderColor;
  const txt = tier.textColor;
  const hasVisibleBg = bg && bg[3] >= 40;
  const bgLum = hasVisibleBg ? relativeLuminance(bg) : 0;

  // Prefer the actual chosen item backgroundColor so the column header matches what the user picked.
  // If backgroundColor is nearly invisible/pitch-black, fall back to borderColor, then textColor.
  const baseColor: RgbaColor =
    hasVisibleBg && bgLum >= 0.025
      ? [bg[0], bg[1], bg[2], 255]
      : brd && brd[3] >= 40
        ? [brd[0], brd[1], brd[2], 255]
        : [txt[0], txt[1], txt[2], 255];

  const white: RgbaColor = [255, 255, 255, 255];
  const black: RgbaColor = [15, 18, 24, 255];

  const topColor = mixRgb(baseColor, white, 0.1);
  const bottomColor = mixRgb(baseColor, black, 0.18);
  const headerBg = `linear-gradient(180deg, rgba(${topColor[0]}, ${topColor[1]}, ${topColor[2]}, 0.96), rgba(${bottomColor[0]}, ${bottomColor[1]}, ${bottomColor[2]}, 0.98))`;

  // Pick a crisp contrasting header text color (keeping the chosen item textColor if it has enough contrast)
  const chosenTextContrast = txt ? contrastRatio(txt, baseColor) : 0;
  const whiteContrast = contrastRatio(white, baseColor);
  const blackContrast = contrastRatio(black, baseColor);
  const textHex =
    chosenTextContrast >= 4.2 && relativeLuminance(baseColor) > 0.55
      ? rgbToHex(txt)
      : whiteContrast >= blackContrast
        ? '#f8fafc'
        : '#111827';

  const borderSource = brd && brd[3] >= 40 ? brd : mixRgb(baseColor, white, 0.25);
  const borderHex = rgbToHex(borderSource);
  const name = rgbToColorName(baseColor);

  // Use a slightly brighter dot when base is neutral so it stands out on the header
  const dotSource =
    name === 'White' && brd && brd[3] >= 40 && rgbToColorName(brd) !== 'White'
      ? brd
      : mixRgb(baseColor, white, name === 'Black' ? 0.45 : 0.18);
  const dotHex = rgbToHex(dotSource);

  return { name, dotHex, headerBg, borderHex, textHex };
}

function getItemRowAppearance(
  item: MarketItemRow,
  groupRule: GroupRule | undefined,
  useTierListMode: boolean
): {
  rowStyle?: React.CSSProperties;
  nameStyle?: React.CSSProperties;
  priceStyle?: React.CSSProperties;
} {
  if (useTierListMode) {
    // In Tier List mode, column tier styles drive the actual in-game .filter output.
    return {};
  }
  const custom = item.itemRule?.customStyle ?? groupRule?.customStyle;
  if (!custom) return {};

  const rawText = custom.textColor ?? custom.borderColor;
  const rawBg = custom.backgroundColor;
  const hasDarkText = Boolean(rawText && relativeLuminance(rawText) < 0.22);

  if (hasDarkText && rawText) {
    // Dark/black text (e.g. Breach Catalysts, Fragments, Runes): paint a light readable background matching the style.
    const lightBg = ensureReadableBgForDarkText(rawText, rawBg);
    return {
      rowStyle: {
        backgroundColor: `rgba(${lightBg[0]}, ${lightBg[1]}, ${lightBg[2]}, 0.92)`,
        border: `1px solid rgba(${lightBg[0]}, ${lightBg[1]}, ${lightBg[2]}, 0.95)`
      },
      nameStyle: {
        color: rgbToHex(rawText),
        fontWeight: 600
      },
      priceStyle: {
        color: '#1e2430',
        fontWeight: 600,
        opacity: 0.92
      }
    };
  }

  if (rawBg && rawBg[3] > 20) {
    const bgHex = `rgba(${rawBg[0]}, ${rawBg[1]}, ${rawBg[2]}, 0.42)`;
    const borderHex = custom.borderColor
      ? `rgba(${custom.borderColor[0]}, ${custom.borderColor[1]}, ${custom.borderColor[2]}, 0.45)`
      : `rgba(${rawBg[0]}, ${rawBg[1]}, ${rawBg[2]}, 0.6)`;
    const textCol = rawText ? rgbToHex(rawText) : undefined;
    return {
      rowStyle: {
        backgroundColor: bgHex,
        borderLeft: `2px solid ${borderHex}`
      },
      nameStyle: textCol ? { color: textCol } : undefined,
      priceStyle: relativeLuminance(rawBg) > 0.55 ? { color: '#1e2430', opacity: 0.9 } : undefined
    };
  }

  return rawText ? { nameStyle: { color: rgbToHex(rawText) } } : {};
}

function formatThreshold(tier: TierConfig, rates: ExchangeRates | null): string {
  if (tier.id === 'HIDE') return 'Ниже порога';
  if (tier.minValue <= 0) return '< 1 Ex';
  if (tier.unit === 'divine') return `≥ ${tier.minValue} Div`;
  if (tier.unit === 'chaos') return `≥ ${tier.minValue} Chaos`;
  if (rates && rates.divineInExalted > 0 && tier.minValue >= rates.divineInExalted) {
    const divs = tier.minValue / rates.divineInExalted;
    if (divs >= 0.95 && divs <= 1.05) return '≥ 1 Div';
    if (divs >= 1.5) return `≥ ${divs.toFixed(1)} Div`;
  }
  return `≥ ${tier.minValue} Ex`;
}

function formatItemPrice(item: MarketItemRow): string {
  if (item.divineValue >= 0.95) {
    return `${item.divineValue >= 10 ? item.divineValue.toFixed(0) : item.divineValue.toFixed(1)} Div`;
  }
  if (item.exaltedValue >= 1) {
    return `${item.exaltedValue >= 100 ? item.exaltedValue.toFixed(0) : item.exaltedValue.toFixed(1)} Ex`;
  }
  return `${item.exaltedValue.toFixed(2)} Ex`;
}

function categoryIconForList(items: MarketItemRow[]): string | null {
  for (const it of items) {
    if (it.iconUrl) return it.iconUrl;
  }
  return null;
}

type ModalTarget = { kind: 'tier'; tier: TierConfig };

export const TierListTab: React.FC<Props> = ({
  league,
  config,
  itemLang,
  rates,
  refreshToken,
  busy,
  onSaveConfig,
  onApplyPreset,
  onApplyDefaultHighlights,
  onSaveItemRule,
  onSavePresets,
  onGenerateFilter,
  onExportSettings,
  onOpenImportModal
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
  const [typePreset, setTypePreset] = useState<CurrencyTypePreset>('common');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [showHideCol, setShowHideCol] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<{ item: MarketItemRow; x: number; y: number } | null>(null);
  const [headerPreview, setHeaderPreview] = useState<{ style: TierPreviewStyle; rect: DOMRect } | null>(null);
  const [modalTarget, setModalTarget] = useState<ModalTarget | null>(null);
  const [dragItem, setDragItem] = useState<{ item: MarketItemRow; fromTier: TierId; groupKey: FilterGroupKey } | null>(null);
  const [dragOverTier, setDragOverTier] = useState<TierId | null>(null);
  const [optimisticTiers, setOptimisticTiers] = useState<Record<string, TierId>>({});

  // Settings Drawer
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsDrawerTab>('thresholds');
  const [draftTiers, setDraftTiers] = useState<TierConfig[]>(config.filter.tiers);
  const [previewText, setPreviewText] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    setDraftTiers(config.filter.tiers);
  }, [config.filter.tiers]);

  const loadMarket = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/market?limit=2000&category=all&tier=all&ruleFilter=all');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Не удалось загрузить предметы');
      setItems(data.items ?? []);
      if (data.orbIcons) setOrbIcons(data.orbIcons);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMarket();
  }, [league, refreshToken, config.filter.tiers, config.filter.groupRules, config.filter.itemRules, loadMarket]);

  useEffect(() => {
    setOptimisticTiers({});
  }, [config.filter.itemRules, league, refreshToken]);

  const tierMap = useMemo(() => {
    const map = new Map<TierId, TierConfig>();
    for (const t of config.filter.tiers) map.set(t.id, t);
    return map;
  }, [config.filter.tiers]);

  const classifiedItems = useMemo(
    () => items.map((item) => ({ item, meta: classifySubCategory(item) })),
    [items]
  );

  const dropdownCategories = useMemo<DropdownCategoryOption[]>(() => {
    const map = new Map<string, DropdownCategoryOption>();
    for (const { item, meta } of classifiedItems) {
      const existing = map.get(meta.key);
      if (existing) {
        existing.count += 1;
        if (!existing.iconUrl && item.iconUrl) existing.iconUrl = item.iconUrl;
      } else {
        map.set(meta.key, {
          key: meta.key,
          label: meta.label,
          iconUrl: item.iconUrl,
          count: 1
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.key === 'currency') return -1;
      if (b.key === 'currency') return 1;
      return a.label.localeCompare(b.label);
    });
  }, [classifiedItems]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return classifiedItems.filter(({ item, meta }) => {
      if (selectedCategory) {
        if (meta.key !== selectedCategory) return false;
      } else if (typePreset === 'common') {
        if (!meta.isCommon) return false;
      } else if (typePreset === 'droppable') {
        if (!meta.isDroppable) return false;
      } else if (typePreset === 'custom') {
        if (customCategories.length > 0 && !customCategories.includes(meta.key)) return false;
      }

      if (q) {
        const hay = `${item.name} ${item.ruName ?? ''} ${item.baseType} ${item.category} ${item.rawCategory} ${meta.label}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [classifiedItems, typePreset, selectedCategory, customCategories, query]);

  // Organize items -> tierId -> subCategoryKey -> MarketItemRow[]
  const columns = useMemo(() => {
    const map = new Map<TierId, Map<string, { label: string; groupKey: FilterGroupKey; items: MarketItemRow[] }>>();
    const allTiers: TierId[] = ['S', 'A', 'B', 'C', 'D', 'HIDE'];
    for (const t of allTiers) map.set(t, new Map());

    for (const { item, meta } of filteredItems) {
      const groupRule = config.filter.groupRules?.[meta.groupKey];
      const optimisticTier = optimisticTiers[item.ruleKey];
      const isForcedHide =
        optimisticTier === 'HIDE' ||
        (!optimisticTier &&
          (item.itemRule?.visibility === 'hide' ||
            (item.itemRule?.visibility !== 'show' && groupRule?.visibility === 'hide')));
      const effectiveTier: TierId = optimisticTier ?? (isForcedHide ? 'HIDE' : item.tier);
      const bucket = map.get(effectiveTier) ?? map.get('D')!;

      const existing = bucket.get(meta.key);
      if (existing) {
        existing.items.push(item);
      } else {
        bucket.set(meta.key, { label: meta.label, groupKey: meta.groupKey, items: [item] });
      }
    }

    // Sort categories alphabetically (Currency first) and items by price descending
    const result = new Map<TierId, Array<{ key: string; label: string; groupKey: FilterGroupKey; items: MarketItemRow[] }>>();
    for (const t of allTiers) {
      const entries = Array.from(map.get(t)!.entries()).map(([key, val]) => ({
        key,
        label: val.label,
        groupKey: val.groupKey,
        items: [...val.items].sort((a, b) => b.exaltedValue - a.exaltedValue)
      }));
      entries.sort((a, b) => {
        if (a.key === 'currency') return -1;
        if (b.key === 'currency') return 1;
        return a.label.localeCompare(b.label);
      });
      result.set(t, entries);
    }
    return result;
  }, [filteredItems, config.filter.groupRules, optimisticTiers]);

  const handleDropOnTier = async (targetTier: TierId) => {
    const payload = dragItem;
    setDragItem(null);
    setDragOverTier(null);
    if (!payload || payload.fromTier === targetTier) return;

    const { item, groupKey } = payload;
    const existing = item.itemRule;
    const groupRule = config.filter.groupRules?.[groupKey];

    setOptimisticTiers((prev) => ({ ...prev, [item.ruleKey]: targetTier }));

    const nextRule: ItemOverrideRule = {
      key: item.ruleKey,
      name: item.name,
      baseType: item.baseType,
      kind: item.itemKind,
      gemLevel: item.gemLevel,
      rarity: existing?.rarity,
      visibility:
        targetTier === 'HIDE'
          ? 'hide'
          : groupRule?.visibility === 'hide'
            ? 'show'
            : 'auto',
      tierOverride: targetTier,
      minItemLevel: existing?.minItemLevel,
      maxItemLevel: existing?.maxItemLevel,
      minAreaLevel: existing?.minAreaLevel,
      maxAreaLevel: existing?.maxAreaLevel,
      minStackSize: existing?.minStackSize,
      minQuality: existing?.minQuality,
      minSockets: existing?.minSockets,
      minPrice: existing?.minPrice,
      customStyle: existing?.customStyle
    };

    try {
      await onSaveItemRule(nextRule, false, true);
    } catch {
      setOptimisticTiers((prev) => {
        const next = { ...prev };
        delete next[item.ruleKey];
        return next;
      });
    }
  };

  const handleResetItemTier = async (item: MarketItemRow) => {
    const existing = item.itemRule;
    if (!existing) return;
    setOptimisticTiers((prev) => {
      const next = { ...prev };
      delete next[item.ruleKey];
      return next;
    });
    const nextRule: ItemOverrideRule = {
      ...existing,
      visibility: 'auto',
      tierOverride: undefined
    };
    const removeCompletely =
      !nextRule.customStyle &&
      !nextRule.minPrice &&
      nextRule.minItemLevel === undefined &&
      nextRule.maxItemLevel === undefined &&
      nextRule.minAreaLevel === undefined &&
      nextRule.maxAreaLevel === undefined &&
      nextRule.minStackSize === undefined &&
      nextRule.minQuality === undefined &&
      nextRule.minSockets === undefined &&
      !nextRule.rarity;
    await onSaveItemRule(nextRule, removeCompletely, true);
  };

  const countForTier = (tierId: TierId): number =>
    (columns.get(tierId) ?? []).reduce((sum, g) => sum + g.items.length, 0);

  const visibleColumns: TierId[] = showHideCol ? [...DISPLAY_TIER_ORDER, 'HIDE'] : DISPLAY_TIER_ORDER;
  const hiddenCount = countForTier('HIDE');
  const strictnessIndex = Math.max(0, STRICTNESS_ORDER.indexOf(config.filter.strictness));

  const handleApplyModal = async (res: StyleEditorModalResult) => {
    if (!modalTarget) return;

    const nextTiers = config.filter.tiers.map((t) =>
      t.id === modalTarget.tier.id
        ? {
            ...t,
            action: res.hidden ? ('Hide' as const) : ('Show' as const),
            fontSize: res.fullStyle.fontSize,
            textColor: res.fullStyle.textColor,
            borderColor: res.fullStyle.borderColor,
            backgroundColor: res.fullStyle.backgroundColor,
            playEffect: res.fullStyle.playEffect,
            minimapIcon: res.fullStyle.minimapIcon,
            alertSound: res.fullStyle.alertSound,
            disableDropSound: res.fullStyle.disableDropSound
          }
        : t
    );
    await onSaveConfig({ filter: { ...config.filter, useTierListMode: true, tiers: nextTiers } });
    await onGenerateFilter();
    setModalTarget(null);
  };

  const handleLoadPreview = async () => {
    setPreviewLoading(true);
    try {
      const res = await fetch('/api/filter/preview', { method: 'POST' });
      const data = await res.json();
      setPreviewText(data.filterText ?? '');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleSaveThresholds = async () => {
    await onSaveConfig({ filter: { ...config.filter, tiers: draftTiers } });
    await onGenerateFilter();
  };

  // Compute modal props from modalTarget
  const modalProps = (() => {
    if (!modalTarget) return null;
    const t = modalTarget.tier;
    const sampleItem = (columns.get(t.id) ?? []).flatMap((g) => g.items)[0];
    return {
      targetName: `${t.id}-TIER`,
      previewLabel: sampleItem?.name ?? (t.id === 'S' ? 'Mirror of Kalandra' : t.id === 'A' ? 'Divine Orb' : t.id === 'B' ? 'Chaos Orb' : 'Orb of Chance'),
      subtitle: `Порог: ${formatThreshold(t, rates)} · ${countForTier(t.id)} предметов`,
      initialHidden: t.action === 'Hide',
      initialStyle: {
        fontSize: t.fontSize,
        textColor: t.textColor,
        borderColor: t.borderColor,
        backgroundColor: t.backgroundColor,
        playEffect: t.playEffect,
        minimapIcon: t.minimapIcon ?? null,
        alertSound: t.alertSound ?? null,
        disableDropSound: t.disableDropSound
      },
      initialOverrideFlags: null,
      hasCustomOverride: false
    };
  })();

  return (
    <div className="tl-root">
      {/* Top Toolbar (matching screenshot 1) */}
      <div className="tl-toolbar">
        <div className="tl-toolbar-left">
          <div className="tl-search-wrap">
            <Search size={14} className="tl-search-icon" />
            <input
              type="text"
              className="tl-search"
              placeholder="Search by name or type"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button type="button" className="tl-search-clear" onClick={() => setQuery('')}>
                <X size={13} />
              </button>
            )}
          </div>

          <CurrencyTypeDropdown
            preset={typePreset}
            selectedCategory={selectedCategory}
            customCategories={customCategories}
            categories={dropdownCategories}
            onSelectPreset={(p) => {
              setSelectedCategory(null);
              setTypePreset(p);
            }}
            onSelectCategory={(key) => {
              setSelectedCategory(key);
            }}
            onToggleCustomCategory={(key) => {
              setSelectedCategory(null);
              setTypePreset('custom');
              setCustomCategories((prev) =>
                prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
              );
            }}
          />
        </div>

        <div className="tl-toolbar-right">
          <button
            type="button"
            className={`tl-hide-toggle ${showHideCol ? 'active' : ''}`}
            onClick={() => setShowHideCol((v) => !v)}
            title="Показать/скрыть колонку скрытых предметов (Hide)"
          >
            <EyeOff size={13} />
            Hidden {hiddenCount > 0 ? `(${hiddenCount})` : ''}
          </button>

          <div className="tl-mode-wrap">
            <span
              className="tl-mode-label"
              title="Меняет пороги строгости для автоматического распределения предметов по тирам"
            >
              Change tiering Mode <HelpCircle size={12} className="tl-help-icon" />
            </span>
            <input
              type="range"
              className="tl-mode-slider"
              min={0}
              max={3}
              step={1}
              value={strictnessIndex}
              onChange={(e) => void onApplyPreset(STRICTNESS_ORDER[Number(e.target.value)])}
            />
            <span className="tl-mode-value">{STRICTNESS_LABELS[config.filter.strictness]}</span>
          </div>

          <button
            type="button"
            className={`tl-settings-btn ${settingsOpen ? 'active' : ''}`}
            title="Пороги тиров, базы экипировки и код .filter"
            onClick={() => setSettingsOpen(true)}
          >
            <SlidersHorizontal size={15} />
          </button>
        </div>
      </div>

      {/* Subtle hint bar */}
      <div className="tl-hint-bar">
        <span>
          <strong>Перетаскивай предметы</strong> между столбцами (<code>S</code>–<code>D</code> и <code>Hidden</code>), чтобы вручную менять их тир. Клик по <strong>заголовку столбца</strong> — изменить цвет и стиль всего тира.
        </span>
        <div className="tl-hint-stats">
          {loading && <span className="muted">Загрузка...</span>}
          <button
            type="button"
            className="btn sm"
            disabled={busy}
            onClick={() => void onApplyDefaultHighlights()}
            title="Применить классические NeverSink-цвета для тиров и категорий"
          >
            <Sparkles size={12} />
            NeverSink цвета
          </button>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}

      {/* Tier Columns Board */}
      <div
        className="tl-board"
        style={{
          gridTemplateColumns: `repeat(${visibleColumns.length}, minmax(215px, 1fr))`
        }}
      >
        {visibleColumns.map((tierId) => {
          const tier = tierMap.get(tierId) ?? {
            id: tierId,
            label: `${tierId}-Tier`,
            unit: 'exalted' as PriceUnit,
            minValue: 0,
            action: tierId === 'HIDE' ? ('Hide' as const) : ('Show' as const),
            fontSize: 30,
            textColor: [200, 200, 200, 255] as RgbaColor,
            borderColor: [100, 100, 100, 200] as RgbaColor,
            backgroundColor: [20, 20, 24, 220] as RgbaColor
          };
          const visual = getTierHeaderVisual(tier);
          const groups = columns.get(tierId) ?? [];
          const isDragOver = dragOverTier === tierId && dragItem?.fromTier !== tierId;
          const orbIcon =
            tier.unit === 'divine'
              ? orbIcons.divine
              : tier.unit === 'chaos'
                ? orbIcons.chaos
                : orbIcons.exalted;

          return (
            <section
              key={tierId}
              className={`tl-col ${tierId === 'HIDE' ? 'is-hide-col' : ''} ${isDragOver ? 'is-drag-over' : ''}`}
              onDragOver={(e) => {
                if (!dragItem) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverTier !== tierId) setDragOverTier(tierId);
              }}
              onDragLeave={(e) => {
                if (dragOverTier !== tierId) return;
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setDragOverTier(null);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                void handleDropOnTier(tierId);
              }}
            >
              {/* Tier Header */}
              <button
                type="button"
                className="tl-col-header"
                style={{
                  background: visual.headerBg,
                  borderBottomColor: visual.borderHex,
                  color: visual.textHex
                }}
                onClick={() => {
                  setHeaderPreview(null);
                  setModalTarget({ kind: 'tier', tier });
                }}
                onMouseEnter={(e) => {
                  if (dragItem) return;
                  const sampleItem = groups[0]?.items[0];
                  setHeaderPreview({
                    rect: e.currentTarget.getBoundingClientRect(),
                    style: {
                      label: sampleItem?.name ?? (tierId === 'S' ? 'Mirror of Kalandra' : tierId === 'A' ? 'Divine Orb' : `${tierId}-Tier Item`),
                      hidden: tier.action === 'Hide',
                      fontSize: tier.fontSize,
                      textColor: tier.textColor,
                      borderColor: tier.borderColor,
                      backgroundColor: tier.backgroundColor,
                      playEffect: tier.playEffect
                    }
                  });
                }}
                onMouseLeave={() => setHeaderPreview(null)}
                title={`Изменить стиль ${tierId}-TIER`}
              >
                <span
                  className="tl-col-title"
                  style={{
                    textShadow: visual.textHex === '#111827' ? 'none' : '0 1px 4px rgba(0, 0, 0, 0.72)'
                  }}
                >
                  {tierId === 'HIDE' ? 'HIDDEN' : `${tierId}-TIER`} - {visual.name.toUpperCase()}
                  <span
                    className="tl-col-dot"
                    style={{
                      backgroundColor: visual.dotHex,
                      boxShadow: `0 0 8px ${visual.dotHex}`
                    }}
                  />
                </span>
                <Pencil size={12} className="tl-edit-hint" style={{ color: visual.textHex }} />
              </button>

              {/* Price Threshold Subheader */}
              <div className="tl-col-threshold">
                <span>{formatThreshold(tier, rates)}</span>
                {orbIcon && tierId !== 'HIDE' && (
                  <ItemIcon src={orbIcon} className="tl-orb-mini" />
                )}
              </div>

              {/* Grouped Categories & Items */}
              <div className="tl-col-body">
                {groups.length === 0 ? (
                  <div className="tl-empty">Пусто</div>
                ) : (
                  groups.map((grp) => {
                    const groupRule = config.filter.groupRules?.[grp.groupKey];
                    const hasGroupStyle = Boolean(groupRule?.customStyle);
                    const isGroupHidden = groupRule?.visibility === 'hide';
                    const catIcon = categoryIconForList(grp.items);

                    return (
                      <div key={grp.key} className="tl-cat-block">
                        <div className="tl-cat-header-row">
                          <div className={`tl-cat-header tl-cat-static ${isGroupHidden ? 'is-hidden' : ''}`}>
                            {catIcon && <ItemIcon src={catIcon} className="tl-cat-icon" />}
                            <span>{grp.label}</span>
                            {isGroupHidden && <EyeOff size={10} className="tl-cat-hidden-ico" />}
                          </div>
                        </div>

                        <div className="tl-cat-items">
                          {grp.items.map((item) => {
                            const isGroupOrItemHidden = isGroupHidden || item.itemRule?.visibility === 'hide';
                            const isOverridden = Boolean(item.itemRule?.tierOverride || optimisticTiers[item.ruleKey]);
                            const isDragging = dragItem?.item.id === item.id;
                            const appearance = getItemRowAppearance(
                              item,
                              groupRule,
                              Boolean(config.filter.useTierListMode)
                            );

                            return (
                              <div
                                key={item.id}
                                draggable
                                onDragStart={(e) => {
                                  setHoverInfo(null);
                                  setHeaderPreview(null);
                                  setDragItem({ item, fromTier: tierId, groupKey: grp.groupKey });
                                  e.dataTransfer.effectAllowed = 'move';
                                  e.dataTransfer.setData('text/plain', item.ruleKey);
                                }}
                                onDragEnd={() => {
                                  setDragItem(null);
                                  setDragOverTier(null);
                                }}
                                className={`tl-item tl-draggable ${hasGroupStyle ? 'is-cat-styled' : ''} ${isOverridden ? 'is-overridden' : ''} ${isGroupOrItemHidden ? 'is-hidden' : ''} ${isDragging ? 'is-dragging' : ''}`}
                                style={appearance.rowStyle}
                                onMouseEnter={(e) => {
                                  if (!dragItem) setHoverInfo({ item, x: e.clientX, y: e.clientY });
                                }}
                                onMouseMove={(e) => {
                                  if (!dragItem) setHoverInfo({ item, x: e.clientX, y: e.clientY });
                                }}
                                onMouseLeave={() => setHoverInfo(null)}
                                title="Перетащи в другую колонку, чтобы изменить тир"
                              >
                                <ItemIcon src={item.iconUrl} className="tl-item-icon" />
                                <span
                                  className="tl-item-name"
                                  style={appearance.nameStyle}
                                >
                                  {item.name}
                                </span>
                                <span className="tl-item-right">
                                  <span
                                    className="tl-item-price tabular"
                                    style={appearance.priceStyle}
                                  >
                                    {formatItemPrice(item)}
                                  </span>
                                  {isOverridden && (
                                    <button
                                      type="button"
                                      className="tl-item-reset"
                                      style={appearance.priceStyle}
                                      title="Сбросить ручной перенос тира"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void handleResetItemTier(item);
                                      }}
                                    >
                                      <RotateCcw size={11} />
                                    </button>
                                  )}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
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

      {/* Change Style Modal (Screenshot 4) */}
      {modalTarget && modalProps && (
        <StyleEditorModal
          open
          targetName={modalProps.targetName}
          targetKind="tier"
          previewLabel={modalProps.previewLabel}
          subtitle={modalProps.subtitle}
          initialHidden={modalProps.initialHidden}
          initialStyle={modalProps.initialStyle}
          initialOverrideFlags={null}
          hasCustomOverride={false}
          presets={config.filter.stylePresets ?? []}
          busy={busy}
          onClose={() => setModalTarget(null)}
          onApply={handleApplyModal}
          onSavePreset={async (preset) => {
            await onSavePresets(upsertStylePreset(config.filter.stylePresets ?? [], preset));
          }}
        />
      )}

      {/* Settings Drawer (thresholds, bases, raw .filter preview) */}
      {settingsOpen && (
        <div className="csm-overlay" onClick={() => setSettingsOpen(false)}>
          <div className="tl-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="tl-drawer-header">
              <div className="tl-drawer-tabs">
                <button
                  type="button"
                  className={settingsTab === 'thresholds' ? 'active' : ''}
                  onClick={() => setSettingsTab('thresholds')}
                >
                  <SlidersHorizontal size={14} />
                  Пороги тиров
                </button>
                <button
                  type="button"
                  className={settingsTab === 'bases' ? 'active' : ''}
                  onClick={() => setSettingsTab('bases')}
                >
                  <Swords size={14} />
                  Базы и экипировка
                </button>
                <button
                  type="button"
                  className={settingsTab === 'code' ? 'active' : ''}
                  onClick={() => {
                    setSettingsTab('code');
                    if (!previewText) void handleLoadPreview();
                  }}
                >
                  <Code2 size={14} />
                  Код .filter
                </button>
              </div>
              <button type="button" className="csm-close" onClick={() => setSettingsOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <div className="tl-drawer-body">
              {settingsTab === 'thresholds' && (
                <div className="tl-settings-pane">
                  <p className="muted" style={{ marginTop: 0, fontSize: '0.84rem' }}>
                    Задай минимальную цену для каждого тира. Чтобы поменять цвета, луч, звук или иконку на миникарте — кликни прямо по шапке тира, категории или предмету.
                  </p>
                  <div className="tl-threshold-list">
                    {draftTiers.map((t, idx) => {
                      const visual = getTierHeaderVisual(t);
                      return (
                        <div key={t.id} className="tl-threshold-row">
                          <span className="tl-th-badge" style={{ borderColor: visual.borderHex, color: visual.dotHex }}>
                            {t.id}
                          </span>
                          <span style={{ flex: 1, fontSize: '0.85rem' }}>{t.label}</span>
                          {t.id !== 'HIDE' && (
                            <>
                              <input
                                type="number"
                                step="0.1"
                                min={0}
                                value={t.minValue}
                                style={{ width: 88 }}
                                onChange={(e) => {
                                  const next = [...draftTiers];
                                  next[idx] = { ...t, minValue: Math.max(0, Number(e.target.value) || 0) };
                                  setDraftTiers(next);
                                }}
                              />
                              <select
                                value={t.unit}
                                onChange={(e) => {
                                  const next = [...draftTiers];
                                  next[idx] = { ...t, unit: e.target.value as PriceUnit };
                                  setDraftTiers(next);
                                }}
                              >
                                <option value="exalted">Ex</option>
                                <option value="chaos">Chaos</option>
                                <option value="divine">Div</option>
                              </select>
                            </>
                          )}
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() => {
                              setSettingsOpen(false);
                              setModalTarget({ kind: 'tier', tier: t });
                            }}
                          >
                            Стиль
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
                    <button type="button" className="btn primary" disabled={busy} onClick={() => void handleSaveThresholds()}>
                      Сохранить пороги и обновить .filter
                    </button>
                    <button type="button" className="btn" disabled={busy} onClick={() => void onExportSettings()}>
                      <Download size={14} />
                      Экспорт настроек
                    </button>
                    <button type="button" className="btn" disabled={busy} onClick={onOpenImportModal}>
                      <Upload size={14} />
                      Импорт настроек
                    </button>
                  </div>
                </div>
              )}

              {settingsTab === 'bases' && (
                <BasesTab
                  config={config}
                  itemLang={itemLang}
                  busy={busy}
                  onSaveConfig={onSaveConfig}
                  onGenerateFilter={onGenerateFilter}
                  onSaveItemRule={onSaveItemRule}
                  onSavePresets={onSavePresets}
                  onOpenMarketBases={() => setSettingsOpen(false)}
                />
              )}

              {settingsTab === 'code' && (
                <div className="tl-settings-pane">
                  <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                    <button type="button" className="btn primary sm" disabled={busy} onClick={() => void onGenerateFilter()}>
                      Записать .filter на диск
                    </button>
                    <button type="button" className="btn sm" disabled={previewLoading} onClick={() => void handleLoadPreview()}>
                      {previewLoading ? 'Обновление...' : 'Обновить превью'}
                    </button>
                    <button
                      type="button"
                      className="btn sm"
                      disabled={!previewText}
                      onClick={() => {
                        void navigator.clipboard.writeText(previewText);
                        setCopiedCode(true);
                        window.setTimeout(() => setCopiedCode(false), 1500);
                      }}
                    >
                      <Copy size={13} />
                      {copiedCode ? 'Скопировано!' : 'Копировать'}
                    </button>
                  </div>
                  <pre className="tl-code-pre">{previewText || 'Нажми «Обновить превью», чтобы посмотреть код фильтра.'}</pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
