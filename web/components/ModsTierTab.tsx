import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronsUp, ChevronUp, RotateCcw, Search, X } from 'lucide-react';
import {
  MOD_CATEGORY_GROUPS,
  MOD_TAG_COLORS,
  type ModEntry,
  type ModTierKey
} from '../utils/poe2ModsData';

const PINS_KEY = 'poe2_mod_tier_pins_v1';

type PinMap = Record<string, Record<string, ModTierKey>>;

function loadPins(): PinMap {
  try {
    const raw = window.localStorage.getItem(PINS_KEY);
    return raw ? (JSON.parse(raw) as PinMap) : {};
  } catch {
    return {};
  }
}

const TIER_META: Record<
  ModTierKey,
  { label: string; headerBg: string; borderHex: string; icon: 'perfect' | 'great' | 'good' | 'neutral' | 'bad' }
> = {
  perfect: {
    label: 'Perfect',
    headerBg: 'linear-gradient(180deg, rgba(16, 86, 42, 0.9), rgba(10, 52, 26, 0.92))',
    borderHex: '#22c55e',
    icon: 'perfect'
  },
  great: {
    label: 'Great',
    headerBg: 'linear-gradient(180deg, rgba(32, 114, 52, 0.88), rgba(18, 66, 30, 0.92))',
    borderHex: '#4ade80',
    icon: 'great'
  },
  good: {
    label: 'Good',
    headerBg: 'linear-gradient(180deg, rgba(118, 108, 18, 0.86), rgba(66, 60, 10, 0.9))',
    borderHex: '#eab308',
    icon: 'good'
  },
  neutral: {
    label: 'Neutral',
    headerBg: 'linear-gradient(180deg, rgba(72, 78, 92, 0.86), rgba(40, 44, 52, 0.9))',
    borderHex: '#94a3b8',
    icon: 'neutral'
  },
  bad: {
    label: 'Bad',
    headerBg: 'linear-gradient(180deg, rgba(126, 26, 26, 0.88), rgba(68, 14, 14, 0.92))',
    borderHex: '#ef4444',
    icon: 'bad'
  }
};

function renderTierIcon(icon: 'perfect' | 'great' | 'good' | 'neutral' | 'bad') {
  if (icon === 'perfect') return <ChevronsUp size={15} style={{ color: '#4ade80' }} />;
  if (icon === 'great') return <ChevronsUp size={15} style={{ color: '#86efac' }} />;
  if (icon === 'good') return <ChevronUp size={15} style={{ color: '#facc15' }} />;
  if (icon === 'bad') return <ChevronDown size={15} style={{ color: '#f87171' }} />;
  return null;
}

export const ModsTierTab: React.FC = () => {
  const [groupKey, setGroupKey] = useState(MOD_CATEGORY_GROUPS[0].key);
  const [subKey, setSubKey] = useState(MOD_CATEGORY_GROUPS[0].subCategories[0].key);
  const [query, setQuery] = useState('');
  const [groupAffix, setGroupAffix] = useState(true);
  const [groupByTier, setGroupByTier] = useState(false);
  const [showTwoHand, setShowTwoHand] = useState(false);
  const [showAllNeutral, setShowAllNeutral] = useState(false);
  const [pins, setPins] = useState<PinMap>(loadPins);
  const [dragMod, setDragMod] = useState<ModEntry | null>(null);
  const [dragOverTier, setDragOverTier] = useState<ModTierKey | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{ mod: ModEntry; tier: ModTierKey; x: number; y: number } | null>(null);

  const activeGroup = MOD_CATEGORY_GROUPS.find((g) => g.key === groupKey) ?? MOD_CATEGORY_GROUPS[0];
  const activeSub =
    activeGroup.subCategories.find((s) => s.key === subKey) ?? activeGroup.subCategories[0];

  const subPins = pins[activeSub.key] ?? {};
  const hasChangedPins = Object.keys(subPins).length > 0;

  const savePins = (next: PinMap) => {
    setPins(next);
    try {
      window.localStorage.setItem(PINS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleSelectGroup = (gKey: string) => {
    const nextGroup = MOD_CATEGORY_GROUPS.find((g) => g.key === gKey);
    if (!nextGroup) return;
    setGroupKey(nextGroup.key);
    setSubKey(nextGroup.subCategories[0].key);
    setShowAllNeutral(false);
  };

  const handleDropOnTier = (targetTier: ModTierKey) => {
    const mod = dragMod;
    setDragMod(null);
    setDragOverTier(null);
    if (!mod) return;
    savePins({
      ...pins,
      [activeSub.key]: {
        ...subPins,
        [mod.id]: targetTier
      }
    });
  };

  const handleResetSubPins = () => {
    const next = { ...pins };
    delete next[activeSub.key];
    savePins(next);
  };

  const tierBuckets = useMemo(() => {
    const buckets: Record<ModTierKey, ModEntry[]> = {
      perfect: [],
      great: [],
      good: [],
      neutral: [],
      bad: []
    };
    const q = query.trim().toLowerCase();
    const tiers: ModTierKey[] = ['perfect', 'great', 'good', 'neutral', 'bad'];

    for (const tk of tiers) {
      for (const mod of activeSub.mods[tk] ?? []) {
        const displayText = showTwoHand && mod.twoHandText ? mod.twoHandText : mod.text;
        if (q) {
          const hay = `${displayText} ${mod.name} ${mod.affix} ${mod.tags.join(' ')} ${mod.modType ?? ''}`.toLowerCase();
          if (!hay.includes(q)) continue;
        }
        const effectiveTier = subPins[mod.id] ?? tk;
        buckets[effectiveTier].push(mod);
      }
    }
    return buckets;
  }, [activeSub, query, subPins, showTwoHand]);

  const renderModCard = (mod: ModEntry, tierKey: ModTierKey) => {
    const text = showTwoHand && mod.twoHandText ? mod.twoHandText : mod.text;
    const isPinned = Boolean(subPins[mod.id]);
    return (
      <div
        key={mod.id}
        className={`mt-mod-card ${isPinned ? 'is-pinned' : ''}`}
        draggable
        onDragStart={() => setDragMod(mod)}
        onDragEnd={() => {
          setDragMod(null);
          setDragOverTier(null);
        }}
        onMouseEnter={(e) => setHoverInfo({ mod, tier: tierKey, x: e.clientX, y: e.clientY })}
        onMouseMove={(e) => setHoverInfo({ mod, tier: tierKey, x: e.clientX, y: e.clientY })}
        onMouseLeave={() => setHoverInfo(null)}
      >
        <div className="mt-mod-text">{text}</div>
        <div className="mt-mod-meta">
          <span className="mt-mod-name">{mod.name}</span>
          <span className="mt-mod-affix">
            {mod.tier !== null ? `T${mod.tier} ` : ''}
            {mod.slotNote ? `(${mod.slotNote}) ` : ''}
            {mod.affix}
          </span>
          <span className="mt-mod-tags">
            {mod.tags.map((tag) => {
              const style = MOD_TAG_COLORS[tag] ?? { bg: 'rgba(148,163,184,0.18)', color: '#cbd5e1' };
              return (
                <span
                  key={tag}
                  className="mt-tag-pill"
                  style={{ backgroundColor: style.bg, color: style.color }}
                >
                  {tag}
                </span>
              );
            })}
          </span>
        </div>
      </div>
    );
  };

  const renderTierBody = (tierKey: ModTierKey) => {
    const list = tierBuckets[tierKey];
    const shouldCollapseNeutral =
      tierKey === 'neutral' &&
      !activeSub.showNeutralByDefault &&
      !showAllNeutral &&
      !query.trim() &&
      !dragMod;

    if (shouldCollapseNeutral) {
      return (
        <div className="ut-other-prompt">
          <div className="ut-other-heading">Search for Mods</div>
          <p className="ut-other-desc">
            Start typing in the search field above to search through all mods.
          </p>
          <label className="ut-show-all">
            <input
              type="checkbox"
              checked={showAllNeutral}
              onChange={(e) => setShowAllNeutral(e.target.checked)}
            />
            <span>Show all ({list.length})</span>
          </label>
        </div>
      );
    }

    if (list.length === 0) {
      return <div className="tl-empty">{dragMod ? 'Перетащи мод сюда' : '—'}</div>;
    }

    if (groupByTier) {
      const grouped = new Map<string, ModEntry[]>();
      for (const mod of list) {
        const key = `${mod.tier !== null ? `T${mod.tier} ` : ''}${mod.affix === 'Prefix' ? 'Prefixes' : 'Suffixes'}`;
        const arr = grouped.get(key) ?? [];
        arr.push(mod);
        grouped.set(key, arr);
      }
      const keys = Array.from(grouped.keys()).sort();
      return (
        <div className="mt-tier-groups">
          {keys.map((k) => (
            <div key={k} className="mt-affix-block">
              <div className="mt-affix-title">{k}</div>
              {grouped.get(k)!.map((mod) => renderModCard(mod, tierKey))}
            </div>
          ))}
        </div>
      );
    }

    if (groupAffix) {
      const prefixes = list.filter((m) => m.affix === 'Prefix');
      const suffixes = list.filter((m) => m.affix === 'Suffix');
      return (
        <div className="mt-tier-groups">
          {prefixes.length > 0 && (
            <div className="mt-affix-block">
              <div className="mt-affix-title">Prefixes</div>
              {prefixes.map((mod) => renderModCard(mod, tierKey))}
            </div>
          )}
          {suffixes.length > 0 && (
            <div className="mt-affix-block">
              <div className="mt-affix-title">Suffixes</div>
              {suffixes.map((mod) => renderModCard(mod, tierKey))}
            </div>
          )}
        </div>
      );
    }

    return <div className="mt-tier-groups">{list.map((mod) => renderModCard(mod, tierKey))}</div>;
  };

  const renderTierSection = (tierKey: ModTierKey, isStackedTop = false) => {
    const meta = TIER_META[tierKey];
    const isOver = dragOverTier === tierKey;
    return (
      <div
        key={tierKey}
        className={`mt-section ${isStackedTop ? 'is-stacked-top' : ''} ${isOver ? 'is-drag-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (dragOverTier !== tierKey) setDragOverTier(tierKey);
        }}
        onDragLeave={() => {
          if (dragOverTier === tierKey) setDragOverTier(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          handleDropOnTier(tierKey);
        }}
      >
        <div
          className="mt-tier-header"
          style={{
            background: meta.headerBg,
            borderBottomColor: meta.borderHex
          }}
        >
          <span>{meta.label}</span>
          {renderTierIcon(meta.icon)}
        </div>
        <div className="mt-section-body">
          {tierKey === 'neutral' && activeSub.showNeutralByDefault && (
            <div style={{ textAlign: 'center', marginBottom: 4 }}>
              <label className="ut-show-all">
                <input
                  type="checkbox"
                  checked={showAllNeutral}
                  onChange={(e) => setShowAllNeutral(e.target.checked)}
                />
                <span>Show all</span>
              </label>
            </div>
          )}
          {renderTierBody(tierKey)}
        </div>
      </div>
    );
  };

  return (
    <div className="tl-root">
      {/* Category Tabs (9 tabs matching poe2filter.com/tier-list/mods) */}
      <div className="mt-cat-tabs">
        {MOD_CATEGORY_GROUPS.map((g) => (
          <button
            key={g.key}
            type="button"
            className={`mt-cat-tab ${g.key === activeGroup.key ? 'active' : ''}`}
            onClick={() => handleSelectGroup(g.key)}
          >
            {g.label}
          </button>
        ))}
      </div>

      {/* Sub-category Tabs */}
      {activeGroup.subCategories.length > 1 && (
        <div className="mt-sub-tabs">
          {activeGroup.subCategories.map((sc) => (
            <button
              key={sc.key}
              type="button"
              className={`mt-sub-tab ${sc.key === activeSub.key ? 'active' : ''}`}
              onClick={() => {
                setSubKey(sc.key);
                setShowAllNeutral(false);
              }}
            >
              {sc.label}
            </button>
          ))}
        </div>
      )}

      {/* Metadata Header */}
      <div className="mt-meta-header">
        <div className="mt-meta-top">
          <h3 className="mt-meta-title">{activeSub.title}</h3>
          {activeSub.hasTwoHandToggle && (
            <button
              type="button"
              className="btn sm"
              onClick={() => setShowTwoHand((v) => !v)}
            >
              {showTwoHand ? 'Show One-Handed values' : 'Show Two-Handed values'}
            </button>
          )}
          {hasChangedPins && (
            <button type="button" className="btn sm" onClick={handleResetSubPins}>
              <RotateCcw size={12} />
              Reset Changed Mod Tiers
            </button>
          )}
        </div>
        <div className="mt-meta-lines">
          <span><strong>Main slots:</strong> {activeSub.mainSlots}</span>
          {activeSub.otherSlots && <span><strong>Other slots:</strong> {activeSub.otherSlots}</span>}
          <span><strong>Tags:</strong> {activeSub.tags.join(', ')}</span>
          {activeSub.excludedTags && (
            <span><strong>Excluded Tags:</strong> {activeSub.excludedTags.join(', ')}</span>
          )}
          {activeSub.badTags && (
            <span><strong>Bad Tags:</strong> {activeSub.badTags.join(', ')}</span>
          )}
        </div>
      </div>

      {/* Toolbar */}
      <div className="tl-toolbar">
        <div className="tl-toolbar-left">
          <div className="tl-search-wrap">
            <Search size={14} className="tl-search-icon" />
            <input
              type="text"
              className="tl-search"
              style={{ width: 270 }}
              placeholder="Search by text, name, type or tag"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button type="button" className="tl-search-clear" onClick={() => setQuery('')}>
                <X size={13} />
              </button>
            )}
          </div>

          <label className="ut-group-check">
            <input
              type="checkbox"
              checked={groupAffix}
              onChange={(e) => {
                setGroupAffix(e.target.checked);
                if (e.target.checked) setGroupByTier(false);
              }}
            />
            <span>Group prefixes/suffixes</span>
          </label>

          <label className="ut-group-check">
            <input
              type="checkbox"
              checked={groupByTier}
              onChange={(e) => {
                setGroupByTier(e.target.checked);
                if (e.target.checked) setGroupAffix(false);
              }}
            />
            <span>Group by tier</span>
          </label>
        </div>

        <div className="tl-toolbar-right">
          <span className="muted" style={{ fontSize: '0.76rem' }}>
            Перетаскивай моды между Perfect / Great / Good / Neutral / Bad
          </span>
        </div>
      </div>

      {/* 4-Column Mods Board (Column 1 stacks Perfect + Great) */}
      <div className="mt-board">
        <div className="mt-col">
          {renderTierSection('perfect', true)}
          {renderTierSection('great')}
        </div>
        <div className="mt-col">{renderTierSection('good')}</div>
        <div className="mt-col">{renderTierSection('neutral')}</div>
        <div className="mt-col">{renderTierSection('bad')}</div>
      </div>

      {/* Mod Hover Tooltip */}
      {hoverInfo && (() => {
        const { mod, tier, x, y } = hoverInfo;
        const tipW = 310;
        const tipH = 185;
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
        let left = x + 18;
        let top = y + 14;
        if (left + tipW > vw - 14) left = Math.max(12, x - tipW - 14);
        if (top + tipH > vh - 14) top = Math.max(12, vh - tipH - 14);

        return (
          <div className="poe-tip" style={{ left, top, width: tipW, borderColor: TIER_META[tier].borderHex }}>
            <div className="poe-tip-title" style={{ fontSize: '0.94rem', color: '#f2ca74' }}>
              {mod.name}
            </div>
            <div className="poe-tip-summary">
              {showTwoHand && mod.twoHandText ? mod.twoHandText : mod.text}
            </div>
            <div className="poe-tip-sep" />
            <div className="poe-base-stats">
              <div>
                {mod.tier !== null ? `Tier ${mod.tier} ` : ''}
                {mod.affix} · {TIER_META[tier].label}
              </div>
              {mod.modType && <div className="muted" style={{ fontSize: '0.72rem' }}>{mod.modType}</div>}
              <div className="muted" style={{ fontSize: '0.72rem' }}>Slots: {activeSub.mainSlots}</div>
            </div>
            <div className="mt-mod-tags" style={{ justifyContent: 'center', marginTop: 2 }}>
              {mod.tags.map((tag) => {
                const st = MOD_TAG_COLORS[tag] ?? { bg: 'rgba(148,163,184,0.18)', color: '#cbd5e1' };
                return (
                  <span key={tag} className="mt-tag-pill" style={{ backgroundColor: st.bg, color: st.color }}>
                    {tag}
                  </span>
                );
              })}
            </div>
          </div>
        );
      })()}
    </div>
  );
};
