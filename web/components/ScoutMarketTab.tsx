import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Coins,
  Gem,
  Search,
  Shield,
  Sparkles,
  Swords,
  X
} from 'lucide-react';
import type { ExchangeRates, MarketItemRow, PriceUnit } from '../types';
import { ItemIcon } from './ItemIcon';

interface Props {
  league: string;
  refreshToken: number;
  initialCategory?: string;
}

type SortKey = 'name' | 'price' | 'quantity' | 'history';
type SortDir = 'asc' | 'desc';

interface CategoryDef {
  id: string;
  label: string;
  group: 'currency' | 'unique';
  matcher: (item: MarketItemRow) => boolean;
  iconHint?: (item: MarketItemRow) => boolean;
  optional?: boolean;
}

const CURRENCY_CATEGORIES: CategoryDef[] = [
  {
    id: 'currency',
    label: 'Currency',
    group: 'currency',
    matcher: (i) => i.category === 'currency',
    iconHint: (i) => i.name.toLowerCase() === 'orb of augmentation' || i.name.toLowerCase() === 'divine orb'
  },
  {
    id: 'fragments',
    label: 'Fragments',
    group: 'currency',
    matcher: (i) => i.category === 'fragments' && !/reliquary key/i.test(i.name),
    iconHint: (i) => i.category === 'fragments' && !/reliquary key/i.test(i.name)
  },
  {
    id: 'runes',
    label: 'Runes',
    group: 'currency',
    matcher: (i) => i.category === 'runes'
  },
  {
    id: 'essences',
    label: 'Essences',
    group: 'currency',
    matcher: (i) => i.category === 'essences'
  },
  {
    id: 'soul_cores',
    label: 'Soul Cores',
    group: 'currency',
    matcher: (i) => i.category === 'soul_cores'
  },
  {
    id: 'expedition',
    label: 'Expedition Coinage & Artifacts',
    group: 'currency',
    matcher: (i) => i.category === 'expedition'
  },
  {
    id: 'ritual',
    label: 'Ritual Omens',
    group: 'currency',
    matcher: (i) => i.category === 'ritual'
  },
  {
    id: 'reliquary_keys',
    label: 'Reliquary Keys',
    group: 'currency',
    matcher: (i) =>
      i.rawCategory.toLowerCase() === 'vaultkeys' ||
      (i.category === 'fragments' && /reliquary key/i.test(i.name))
  },
  {
    id: 'breach',
    label: 'Breach',
    group: 'currency',
    matcher: (i) => i.category === 'breach'
  },
  {
    id: 'abyss',
    label: 'Abyssal Bones',
    group: 'currency',
    matcher: (i) => i.category === 'abyss'
  },
  {
    id: 'uncut_gems',
    label: 'Uncut Gems',
    group: 'currency',
    matcher: (i) => i.category === 'uncut_gems'
  },
  {
    id: 'lineage_gems',
    label: 'Lineage Support Gems',
    group: 'currency',
    matcher: (i) => i.category === 'lineage_gems'
  },
  {
    id: 'delirium',
    label: 'Delirium',
    group: 'currency',
    matcher: (i) => i.category === 'delirium'
  },
  {
    id: 'incursion',
    label: 'Incursion',
    group: 'currency',
    matcher: (i) =>
      i.rawCategory.toLowerCase() === 'incursion' ||
      (i.itemKind !== 'unique' && /architect'?s orb/i.test(i.name))
  },
  {
    id: 'idols',
    label: 'Idols',
    group: 'currency',
    matcher: (i) => i.category === 'idols'
  },
  {
    id: 'verisium',
    label: 'Verisium',
    group: 'currency',
    matcher: (i) => i.rawCategory.toLowerCase() === 'verisium'
  },
  {
    id: 'vaal',
    label: 'Vaal',
    group: 'currency',
    matcher: (i) =>
      i.rawCategory.toLowerCase() === 'vaal' ||
      (i.itemKind !== 'unique' && /\bvaal\b/i.test(i.name)),
    iconHint: (i) => i.name.toLowerCase() === 'vaal orb'
  },
  {
    id: 'forgemarks',
    label: 'Forgemarks',
    group: 'currency',
    matcher: (i) => i.rawCategory.toLowerCase() === 'forgemarks',
    optional: true
  }
];

const UNIQUE_CATEGORIES: CategoryDef[] = [
  {
    id: 'unique:accessory',
    label: 'Accessory',
    group: 'unique',
    matcher: (i) => i.category === 'uniques' && i.rawCategory.toLowerCase() === 'accessory'
  },
  {
    id: 'unique:armour',
    label: 'Armour',
    group: 'unique',
    matcher: (i) => i.category === 'uniques' && i.rawCategory.toLowerCase() === 'armour'
  },
  {
    id: 'unique:flask',
    label: 'Flask',
    group: 'unique',
    matcher: (i) => i.category === 'uniques' && i.rawCategory.toLowerCase() === 'flask'
  },
  {
    id: 'unique:jewel',
    label: 'Jewel',
    group: 'unique',
    matcher: (i) => i.category === 'uniques' && i.rawCategory.toLowerCase() === 'jewel'
  },
  {
    id: 'unique:map',
    label: 'Map',
    group: 'unique',
    matcher: (i) => i.category === 'uniques' && i.rawCategory.toLowerCase() === 'map'
  },
  {
    id: 'unique:weapon',
    label: 'Weapon',
    group: 'unique',
    matcher: (i) => i.category === 'uniques' && i.rawCategory.toLowerCase() === 'weapon'
  },
  {
    id: 'unique:sanctum',
    label: 'Sanctum',
    group: 'unique',
    matcher: (i) => i.category === 'uniques' && i.rawCategory.toLowerCase() === 'sanctum'
  }
];

const ALL_CATEGORIES: CategoryDef[] = [...CURRENCY_CATEGORIES, ...UNIQUE_CATEGORIES];

const CURRENCY_OPTIONS: Array<{ value: PriceUnit; label: string }> = [
  { value: 'exalted', label: 'Exalted Orb' },
  { value: 'divine', label: 'Divine Orb' },
  { value: 'chaos', label: 'Chaos Orb' }
];

const PER_PAGE_OPTIONS = [25, 50, 100];

function getPriceInUnit(item: MarketItemRow, unit: PriceUnit): number {
  if (unit === 'divine') return item.divineValue;
  if (unit === 'chaos') return item.chaosValue;
  return item.exaltedValue;
}

function formatScoutPrice(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value >= 100) {
    return Math.round(value)
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }
  if (value >= 10) {
    const rounded = Math.round(value);
    return String(rounded);
  }
  if (value >= 1) {
    const fixed = Number.isInteger(value) || Math.abs(value - Math.round(value)) < 0.05
      ? String(Math.round(value))
      : value.toFixed(1).replace(/\.0$/, '');
    return fixed;
  }
  if (value >= 0.01) {
    return value.toFixed(2).replace(/0$/, '').replace(/\.$/, '');
  }
  return '<0.01';
}

function formatQuantity(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function formatHistoryPct(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const sign = value >= 0 ? '+' : '';
  return `${sign}${value.toFixed(1)}%`;
}

function buildWikiUrl(item: MarketItemRow): string {
  const target = item.itemKind === 'unique' ? item.name : item.baseType;
  return `https://www.poe2wiki.net/wiki/${encodeURIComponent(target.replace(/ /g, '_'))}`;
}

function buildTradeUrl(league: string, item: MarketItemRow): string {
  const query: Record<string, unknown> =
    item.itemKind === 'unique'
      ? { query: { name: item.name, type: item.baseType, status: { option: 'online' } } }
      : {
          query: {
            type: item.baseType,
            status: { option: 'online' },
            ...(item.gemLevel
              ? { filters: { misc_filters: { filters: { gem_level: { min: item.gemLevel, max: item.gemLevel } } } } }
              : {})
          }
        };
  return `https://www.pathofexile.com/trade2/search/poe2/${encodeURIComponent(league)}?q=${encodeURIComponent(JSON.stringify(query))}`;
}

function buildPageNumbers(current: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);

  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < totalPages - 1) pages.push('ellipsis');
  pages.push(totalPages);
  return pages;
}

interface SmoothSparklineProps {
  data?: number[];
  change7d: number | null;
  width?: number;
  height?: number;
}

const SmoothSparkline: React.FC<SmoothSparklineProps> = ({
  data,
  change7d,
  width = 132,
  height = 34
}) => {
  const gradId = useId().replace(/:/g, '');
  const points = (data ?? []).filter((n) => Number.isFinite(n));

  if (points.length < 2) {
    return <span className="smkt-dash">—</span>;
  }

  const min = Math.min(...points);
  const max = Math.max(...points);
  const isFlat = Math.abs(max - min) < 1e-9;
  const padY = 4;
  const padX = 2;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;
  const stepX = usableW / (points.length - 1);

  const coords = points.map((val, idx) => {
    const x = padX + idx * stepX;
    const y = isFlat
      ? height / 2
      : padY + usableH - ((val - min) / (max - min)) * usableH;
    return [x, y] as const;
  });

  // Horizontal-tangent cubic Bezier reproduces the smooth plateau curves used on poe2scout.
  let linePath = `M${coords[0][0].toFixed(2)},${coords[0][1].toFixed(2)}`;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const [x0, y0] = coords[i];
    const [x1, y1] = coords[i + 1];
    const dx = (x1 - x0) * 0.45;
    linePath += ` C${(x0 + dx).toFixed(2)},${y0.toFixed(2)} ${(x1 - dx).toFixed(2)},${y1.toFixed(2)} ${x1.toFixed(2)},${y1.toFixed(2)}`;
  }

  const lastX = coords[coords.length - 1][0];
  const firstX = coords[0][0];
  const areaPath = `${linePath} L${lastX.toFixed(2)},${height.toFixed(2)} L${firstX.toFixed(2)},${height.toFixed(2)} Z`;

  const isNegative = (change7d ?? 0) < 0;
  const stroke = isNegative ? '#e06460' : '#1fc78d';
  const fillStart = isNegative ? 'rgba(224, 100, 96, 0.24)' : 'rgba(31, 199, 137, 0.24)';
  const fillEnd = isNegative ? 'rgba(224, 100, 96, 0.02)' : 'rgba(31, 199, 137, 0.02)';
  const tooltip = change7d !== null ? `7d trend: ${formatHistoryPct(change7d)}` : 'Price history';

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="smkt-sparkline"
      aria-label={tooltip}
    >
      <title>{tooltip}</title>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={fillStart} />
          <stop offset="100%" stopColor={fillEnd} />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={stroke}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const ScoutMarketTab: React.FC<Props> = ({
  league,
  refreshToken,
  initialCategory = 'unique:weapon'
}) => {
  const [allItems, setAllItems] = useState<MarketItemRow[]>([]);
  const [orbIcons, setOrbIcons] = useState<Record<PriceUnit, string | null>>({
    exalted: null,
    divine: null,
    chaos: null
  });
  const [rates, setRates] = useState<ExchangeRates | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeCategory, setActiveCategory] = useState<string>(initialCategory);
  const [search, setSearch] = useState('');
  const [displayCurrency, setDisplayCurrency] = useState<PriceUnit>('exalted');
  const [currencyMenuOpen, setCurrencyMenuOpen] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('price');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);

  const currencyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!currencyMenuOpen) return;
    const onMouseDown = (ev: MouseEvent) => {
      if (currencyRef.current && !currencyRef.current.contains(ev.target as Node)) {
        setCurrencyMenuOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setCurrencyMenuOpen(false);
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [currencyMenuOpen]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetch('/api/market?category=all&limit=2000', { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        setAllItems(data.items ?? []);
        setRates(data.rates ?? null);
        setUpdatedAt(data.updatedAt ?? null);
        if (data.orbIcons) {
          setOrbIcons(data.orbIcons);
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!active) return;
        setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [league, refreshToken]);

  const categoryMeta = useMemo(() => {
    const counts = new Map<string, number>();
    const icons = new Map<string, string | null>();

    for (const def of ALL_CATEGORIES) {
      let count = 0;
      let hintedIcon: string | null = null;
      let firstIcon: string | null = null;
      for (const item of allItems) {
        if (!def.matcher(item)) continue;
        count += 1;
        if (!firstIcon && item.iconUrl) firstIcon = item.iconUrl;
        if (def.iconHint && !hintedIcon && item.iconUrl && def.iconHint(item)) {
          hintedIcon = item.iconUrl;
        }
      }
      counts.set(def.id, count);
      icons.set(def.id, hintedIcon ?? firstIcon);
    }

    return { counts, icons };
  }, [allItems]);

  const visibleCurrencyCategories = useMemo(
    () =>
      CURRENCY_CATEGORIES.filter(
        (c) => !c.optional || (categoryMeta.counts.get(c.id) ?? 0) > 0
      ),
    [categoryMeta]
  );

  const normalizedQuery = search.trim().toLowerCase();

  const matchesSearch = (item: MarketItemRow, q: string) => {
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.baseType.toLowerCase().includes(q) ||
      (item.ruName?.toLowerCase().includes(q) ?? false) ||
      (item.ruBaseType?.toLowerCase().includes(q) ?? false)
    );
  };

  const activeCategoryDef = useMemo(
    () => ALL_CATEGORIES.find((c) => c.id === activeCategory) ?? null,
    [activeCategory]
  );

  const filteredItems = useMemo(() => {
    const pool =
      activeCategory === 'all' || !activeCategoryDef
        ? allItems
        : allItems.filter(activeCategoryDef.matcher);

    const searched = normalizedQuery
      ? pool.filter((item) => matchesSearch(item, normalizedQuery))
      : pool;

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...searched].sort((a, b) => {
      if (sortKey === 'name') {
        return a.name.localeCompare(b.name) * dir;
      }
      if (sortKey === 'quantity') {
        const av = a.volume ?? -1;
        const bv = b.volume ?? -1;
        return (av - bv) * dir;
      }
      if (sortKey === 'history') {
        const av = a.change7d ?? -999999;
        const bv = b.change7d ?? -999999;
        return (av - bv) * dir;
      }
      return (getPriceInUnit(a, displayCurrency) - getPriceInUnit(b, displayCurrency)) * dir;
    });
  }, [allItems, activeCategory, activeCategoryDef, normalizedQuery, sortKey, sortDir, displayCurrency]);

  const globalSearchCount = useMemo(() => {
    if (!normalizedQuery || activeCategory === 'all') return 0;
    return allItems.filter((item) => matchesSearch(item, normalizedQuery)).length;
  }, [allItems, normalizedQuery, activeCategory]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / perPage));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * perPage;
  const pageItems = filteredItems.slice(pageStart, pageStart + perPage);
  const rangeFrom = filteredItems.length === 0 ? 0 : pageStart + 1;
  const rangeTo = Math.min(filteredItems.length, pageStart + perPage);
  const pageNumbers = buildPageNumbers(safePage, totalPages);

  const handleSort = (nextKey: SortKey) => {
    if (sortKey === nextKey) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(nextKey);
      setSortDir(nextKey === 'name' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const handleSelectCategory = (id: string) => {
    setActiveCategory(id);
    setPage(1);
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return null;
    return sortDir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />;
  };

  const activeCurrencyLabel =
    CURRENCY_OPTIONS.find((c) => c.value === displayCurrency)?.label ?? 'Exalted Orb';
  const activeOrbIcon = orbIcons[displayCurrency];

  const renderCategoryRow = (cat: CategoryDef) => {
    const isActive = activeCategory === cat.id;
    const iconUrl = categoryMeta.icons.get(cat.id) ?? null;
    const fallbackIcon =
      cat.group === 'unique' ? (
        cat.id === 'unique:weapon' ? (
          <Swords size={15} />
        ) : cat.id === 'unique:armour' ? (
          <Shield size={15} />
        ) : cat.id === 'unique:jewel' ? (
          <Gem size={15} />
        ) : (
          <Sparkles size={15} />
        )
      ) : (
        <Coins size={15} />
      );

    return (
      <button
        key={cat.id}
        type="button"
        className={`smkt-cat-item ${isActive ? 'active' : ''}`}
        onClick={() => handleSelectCategory(cat.id)}
      >
        <span className="smkt-cat-icon">
          {iconUrl ? (
            <ItemIcon
              src={iconUrl}
              alt=""
              className="smkt-cat-img"
              fallbackClassName="smkt-cat-dot"
            />
          ) : (
            fallbackIcon
          )}
        </span>
        <span className="smkt-cat-label">{cat.label}</span>
      </button>
    );
  };

  return (
    <div className="smkt-root">
      {/* Top Filter Bar matching poe2scout */}
      <div className="smkt-controls">
        <div className="smkt-control-search">
          <label className="smkt-label" htmlFor="smkt-search-input">
            Search items
          </label>
          <div className="smkt-search-wrap">
            <Search size={15} className="smkt-search-ico" />
            <input
              id="smkt-search-input"
              type="text"
              className="smkt-search-input"
              placeholder="Search by item type"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
            {search && (
              <button
                type="button"
                className="smkt-search-clear"
                aria-label="Clear search"
                onClick={() => {
                  setSearch('');
                  setPage(1);
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="smkt-control-currency" ref={currencyRef}>
          <span className="smkt-label">Currency</span>
          <button
            type="button"
            className={`smkt-currency-btn ${currencyMenuOpen ? 'open' : ''}`}
            onClick={() => setCurrencyMenuOpen((v) => !v)}
          >
            <span className="smkt-currency-btn-left">
              {activeOrbIcon && (
                <ItemIcon
                  src={activeOrbIcon}
                  alt=""
                  className="smkt-orb-icon"
                  fallbackClassName="smkt-orb-dot"
                />
              )}
              <span>{activeCurrencyLabel}</span>
            </span>
            <ChevronDown size={15} className="smkt-currency-chevron" />
          </button>

          {currencyMenuOpen && (
            <div className="smkt-currency-menu" role="listbox">
              {CURRENCY_OPTIONS.map((opt) => {
                const icon = orbIcons[opt.value];
                const isSelected = opt.value === displayCurrency;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    className={`smkt-currency-option ${isSelected ? 'selected' : ''}`}
                    onClick={() => {
                      setDisplayCurrency(opt.value);
                      setCurrencyMenuOpen(false);
                    }}
                  >
                    {icon && (
                      <ItemIcon
                        src={icon}
                        alt=""
                        className="smkt-orb-icon"
                        fallbackClassName="smkt-orb-dot"
                      />
                    )}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {(rates || updatedAt) && (
          <div className="smkt-meta-info tabular">
            {rates && (
              <span>
                1 Div = {Math.round(rates.divineInExalted)} Ex · {Math.round(rates.divineInChaos)} Chaos
              </span>
            )}
            {updatedAt && (
              <span className="smkt-meta-time">
                {new Date(updatedAt).toLocaleString('ru-RU', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit'
                })}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Main 2-column layout */}
      <div className="smkt-layout">
        <aside className="smkt-sidebar">
          <div className="smkt-sidebar-header">Currency categories</div>
          <div className="smkt-sidebar-list">
            {visibleCurrencyCategories.map(renderCategoryRow)}
          </div>

          <div className="smkt-sidebar-header smkt-sidebar-sub">Unique categories</div>
          <div className="smkt-sidebar-list">
            {UNIQUE_CATEGORIES.map(renderCategoryRow)}
          </div>
        </aside>

        <section className="smkt-panel">
          {error ? (
            <div className="smkt-empty">Ошибка загрузки рынка: {error}</div>
          ) : (
            <>
              <div className="smkt-table-wrap">
                <table className="smkt-table">
                  <thead>
                    <tr>
                      <th
                        className="smkt-col-item sortable"
                        onClick={() => handleSort('name')}
                      >
                        <span className="smkt-th-inner">
                          ITEM {renderSortIcon('name')}
                        </span>
                      </th>
                      <th
                        className="smkt-col-price sortable"
                        onClick={() => handleSort('price')}
                      >
                        <span className="smkt-th-inner right">
                          PRICE {renderSortIcon('price')}
                        </span>
                      </th>
                      <th
                        className="smkt-col-qty sortable"
                        onClick={() => handleSort('quantity')}
                      >
                        <span className="smkt-th-inner right">
                          QUANTITY {renderSortIcon('quantity')}
                        </span>
                      </th>
                      <th className="smkt-col-spark" aria-label="Trend graph" />
                      <th
                        className="smkt-col-history sortable"
                        onClick={() => handleSort('history')}
                      >
                        <span className="smkt-th-inner right">
                          HISTORY {renderSortIcon('history')}
                        </span>
                      </th>
                      <th className="smkt-col-actions">
                        <span className="smkt-th-inner center">ACTIONS</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="smkt-empty-cell">
                          Загрузка данных рынка...
                        </td>
                      </tr>
                    ) : pageItems.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="smkt-empty-cell">
                          <div>Нет предметов по выбранному фильтру.</div>
                          {globalSearchCount > 0 && (
                            <button
                              type="button"
                              className="smkt-inline-btn"
                              onClick={() => {
                                setActiveCategory('all');
                                setPage(1);
                              }}
                            >
                              Показать совпадения во всех категориях ({globalSearchCount})
                            </button>
                          )}
                        </td>
                      </tr>
                    ) : (
                      pageItems.map((item) => {
                        const priceVal = getPriceInUnit(item, displayCurrency);
                        const isNeg = (item.change7d ?? 0) < 0;
                        const nameClass =
                          item.itemKind === 'unique'
                            ? 'smkt-name-unique'
                            : item.itemKind === 'currency' || item.itemKind === 'fragment'
                              ? 'smkt-name-currency'
                              : 'smkt-name-default';
                        const showSubtitle =
                          item.baseType &&
                          item.baseType.trim().toLowerCase() !== item.name.trim().toLowerCase();

                        return (
                          <tr key={item.id}>
                            <td className="smkt-col-item">
                              <div className="smkt-item-cell">
                                <div className="smkt-item-icon-box">
                                  <ItemIcon
                                    src={item.iconUrl}
                                    alt={item.name}
                                    className="smkt-item-icon"
                                    fallbackClassName="smkt-item-dot"
                                  />
                                </div>
                                <div className="smkt-item-text">
                                  <a
                                    href={buildWikiUrl(item)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={nameClass}
                                  >
                                    {item.name}
                                  </a>
                                  {showSubtitle && (
                                    <span className="smkt-item-base">{item.baseType}</span>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td className="smkt-col-price tabular">
                              <div className="smkt-price-cell">
                                <span className="smkt-price-val">{formatScoutPrice(priceVal)}</span>
                                {activeOrbIcon ? (
                                  <ItemIcon
                                    src={activeOrbIcon}
                                    alt={activeCurrencyLabel}
                                    className="smkt-price-orb"
                                    fallbackClassName="smkt-orb-dot"
                                  />
                                ) : (
                                  <span className="smkt-price-unit">
                                    {displayCurrency === 'divine' ? 'Div' : displayCurrency === 'chaos' ? 'Chaos' : 'Ex'}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="smkt-col-qty tabular">
                              {formatQuantity(item.volume)}
                            </td>

                            <td className="smkt-col-spark">
                              <div className="smkt-spark-cell">
                                <SmoothSparkline data={item.sparkline} change7d={item.change7d} />
                              </div>
                            </td>

                            <td className="smkt-col-history tabular">
                              {item.change7d !== null ? (
                                <span className={isNeg ? 'smkt-pct-neg' : 'smkt-pct-pos'}>
                                  {formatHistoryPct(item.change7d)}
                                </span>
                              ) : (
                                <span className="smkt-dash">—</span>
                              )}
                            </td>

                            <td className="smkt-col-actions">
                              <div className="smkt-actions-cell">
                                <a
                                  href={buildWikiUrl(item)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="smkt-action-link"
                                >
                                  Wiki
                                </a>
                                <span className="smkt-action-sep">/</span>
                                <a
                                  href={buildTradeUrl(league, item)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="smkt-action-link"
                                >
                                  Trade
                                </a>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination bar */}
              <div className="smkt-pagination">
                <div className="smkt-page-left tabular">
                  <span>
                    {filteredItems.length === 0
                      ? '0 items'
                      : `Showing ${rangeFrom}–${rangeTo} of ${filteredItems.length}`}
                  </span>
                  <label className="smkt-perpage-wrap">
                    <span>Per page</span>
                    <select
                      className="smkt-perpage-select"
                      value={perPage}
                      onChange={(e) => {
                        setPerPage(Number(e.target.value));
                        setPage(1);
                      }}
                    >
                      {PER_PAGE_OPTIONS.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {totalPages > 1 && (
                  <div className="smkt-page-btns">
                    <button
                      type="button"
                      className="smkt-page-btn"
                      disabled={safePage <= 1}
                      onClick={() => setPage(1)}
                      aria-label="First page"
                    >
                      <ChevronsLeft size={14} />
                    </button>
                    <button
                      type="button"
                      className="smkt-page-btn"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      aria-label="Previous page"
                    >
                      <ChevronLeft size={14} />
                    </button>
                    {pageNumbers.map((num, idx) =>
                      num === 'ellipsis' ? (
                        <span key={`e-${idx}`} className="smkt-page-ellipsis">
                          …
                        </span>
                      ) : (
                        <button
                          key={num}
                          type="button"
                          className={`smkt-page-btn tabular ${num === safePage ? 'active' : ''}`}
                          onClick={() => setPage(num)}
                        >
                          {num}
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      className="smkt-page-btn"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      aria-label="Next page"
                    >
                      <ChevronRight size={14} />
                    </button>
                    <button
                      type="button"
                      className="smkt-page-btn"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage(totalPages)}
                      aria-label="Last page"
                    >
                      <ChevronsRight size={14} />
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
