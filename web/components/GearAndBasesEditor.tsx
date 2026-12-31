import React, { useEffect, useState } from 'react';
import { Palette, Plus, RotateCcw, Search, Shield, X } from 'lucide-react';
import { runtime } from '../services/runtime';
import type {
  BaseListCategory,
  CustomBaseLists,
  CustomItemStyle,
  GearRulesSettings,
  ItemLanguage,
  ItemOverrideRule,
  StylePreset
} from '../types';
import { ItemRuleEditor, VisibilityToggle, upsertStylePreset } from './StyleEditor';
import { formatDualName } from '../utils/itemName';

interface Props {
  gearRules: GearRulesSettings;
  baseLists: CustomBaseLists;
  itemRules: Record<string, ItemOverrideRule>;
  stylePresets: StylePreset[];
  catalogBases: string[];
  ruBaseNames: Record<string, string>;
  itemLang: ItemLanguage;
  busy: boolean;
  onChangeGearRules: (patch: Partial<GearRulesSettings>) => void;
  onChangeBaseLists: (next: CustomBaseLists) => void;
  onSaveItemRule: (rule: ItemOverrideRule, remove?: boolean, applyNow?: boolean) => Promise<void>;
  onSavePresets: (presets: StylePreset[]) => Promise<void>;
  onSaveAndGenerate: () => Promise<void>;
}

const DEFAULT_BASE_STYLE: Required<Pick<CustomItemStyle, 'textColor' | 'borderColor' | 'backgroundColor' | 'fontSize'>> & CustomItemStyle = {
  textColor: [255, 245, 130, 255],
  borderColor: [255, 215, 0, 255],
  backgroundColor: [110, 75, 10, 245],
  fontSize: 40,
  playEffect: 'Yellow',
  minimapIcon: { size: 1, color: 'Yellow', shape: 'Diamond' },
  alertSound: { id: 2, volume: 230 }
};

const BASE_CATEGORIES: Array<{ id: BaseListCategory; label: string }> = [
  { id: 'rings', label: 'Кольца' },
  { id: 'amuletsBelts', label: 'Амулеты и пояса' },
  { id: 'weapons', label: 'Оружие' },
  { id: 'armour', label: 'Броня / Щиты / Колчаны' }
];

const QUICK_ILVL_PRESETS = [
  { label: 'Кампания / Рано (65+)', ilvl: 65 },
  { label: 'Старт карт (75+)', ilvl: 75 },
  { label: 'Мид-карты (79+)', ilvl: 79 },
  { label: 'Высокий эндгейм (81+)', ilvl: 81 },
  { label: 'Топ базы (82+)', ilvl: 82 }
];

export const GearAndBasesEditor: React.FC<Props> = ({
  gearRules,
  baseLists,
  itemRules,
  stylePresets,
  catalogBases,
  ruBaseNames,
  itemLang,
  busy,
  onChangeGearRules,
  onChangeBaseLists,
  onSaveItemRule,
  onSavePresets,
  onSaveAndGenerate
}) => {
  const isRu = itemLang === 'ru';
  const displayBase = (base: string) => formatDualName(base, ruBaseNames[base], itemLang);
  const [defaultBases, setDefaultBases] = useState<Record<BaseListCategory, string[]>>({
    rings: [],
    amuletsBelts: [],
    weapons: [],
    armour: []
  });
  const [activeCat, setActiveCat] = useState<BaseListCategory>('rings');
  const [baseSearch, setBaseSearch] = useState('');
  const [baseViewFilter, setBaseViewFilter] = useState<'all' | 'enabled' | 'removed' | 'custom'>('all');
  const [newBaseName, setNewBaseName] = useState('');
  const [newChanceBelt, setNewChanceBelt] = useState('');
  const [editingBase, setEditingBase] = useState<string | null>(null);

  useEffect(() => {
    void runtime
      .getBases()
      .then((d) => {
        if (d.defaults) {
          setDefaultBases(d.defaults);
        }
      })
      .catch(() => {});
  }, []);

  const applyQuickIlvl = (ilvl: number) => {
    onChangeGearRules({
      minGearItemLevel: ilvl,
      minNormalItemLevel: ilvl,
      minMagicItemLevel: ilvl,
      minRareItemLevel: ilvl,
      minMagicRareRingIlvl: ilvl,
      minTopCraftingBaseIlvl: ilvl,
      minJewelleryCraftIlvl: ilvl,
      minBreachRingIlvl: ilvl,
      minSocketGearIlvl: ilvl,
      minQualityIlvl: ilvl,
      minFlaskIlvl: ilvl,
      minTrialIlvl: ilvl
    });
  };

  const getOverride = (cat: BaseListCategory) => ({
    added: baseLists[cat]?.added ?? [],
    removed: baseLists[cat]?.removed ?? []
  });

  const countEffective = (cat: BaseListCategory): number => {
    const def = defaultBases[cat] ?? [];
    const ov = getOverride(cat);
    const removedSet = new Set(ov.removed.map((x) => x.toLowerCase()));
    const set = new Set<string>();
    for (const b of def) {
      if (!removedSet.has(b.toLowerCase())) set.add(b.toLowerCase());
    }
    for (const b of ov.added) {
      if (!removedSet.has(b.toLowerCase())) set.add(b.toLowerCase());
    }
    return set.size;
  };

  const toggleBase = (cat: BaseListCategory, base: string, isCustom: boolean, isRemoved: boolean) => {
    const ov = getOverride(cat);
    const lower = base.toLowerCase();

    if (isCustom) {
      // Remove custom-added base completely
      onChangeBaseLists({
        ...baseLists,
        [cat]: {
          added: ov.added.filter((x) => x.toLowerCase() !== lower),
          removed: ov.removed.filter((x) => x.toLowerCase() !== lower)
        }
      });
      return;
    }

    if (isRemoved) {
      // Restore default base
      onChangeBaseLists({
        ...baseLists,
        [cat]: {
          added: ov.added,
          removed: ov.removed.filter((x) => x.toLowerCase() !== lower)
        }
      });
    } else {
      // Disable default base
      onChangeBaseLists({
        ...baseLists,
        [cat]: {
          added: ov.added,
          removed: [...ov.removed.filter((x) => x.toLowerCase() !== lower), base]
        }
      });
    }
  };

  const handleAddBase = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newBaseName.trim();
    if (!clean) return;
    const ov = getOverride(activeCat);
    const lower = clean.toLowerCase();
    const inDefault = (defaultBases[activeCat] ?? []).some((b) => b.toLowerCase() === lower);

    onChangeBaseLists({
      ...baseLists,
      [activeCat]: {
        added: inDefault || ov.added.some((x) => x.toLowerCase() === lower)
          ? ov.added
          : [...ov.added, clean],
        removed: ov.removed.filter((x) => x.toLowerCase() !== lower)
      }
    });
    setNewBaseName('');
  };

  const resetCategoryBases = (cat: BaseListCategory) => {
    const copy = { ...baseLists };
    delete copy[cat];
    onChangeBaseLists(copy);
  };

  const handleAddChanceBelt = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newChanceBelt.trim();
    if (!clean) return;
    if (gearRules.chanceBeltBases.some((b) => b.toLowerCase() === clean.toLowerCase())) {
      setNewChanceBelt('');
      return;
    }
    onChangeGearRules({ chanceBeltBases: [...gearRules.chanceBeltBases, clean] });
    setNewChanceBelt('');
  };

  const removeChanceBelt = (name: string) => {
    onChangeGearRules({
      chanceBeltBases: gearRules.chanceBeltBases.filter((b) => b !== name)
    });
  };

  const activeOverride = getOverride(activeCat);
  const removedSet = new Set(activeOverride.removed.map((x) => x.toLowerCase()));
  const defaultList = defaultBases[activeCat] ?? [];
  const defaultLowerSet = new Set(defaultList.map((x) => x.toLowerCase()));

  const baseEntries: Array<{ name: string; isCustom: boolean; isRemoved: boolean }> = [
    ...activeOverride.added
      .filter((b) => !defaultLowerSet.has(b.toLowerCase()))
      .map((name) => ({ name, isCustom: true, isRemoved: false })),
    ...defaultList.map((name) => ({
      name,
      isCustom: false,
      isRemoved: removedSet.has(name.toLowerCase())
    }))
  ].filter((entry) => {
    if (baseViewFilter === 'enabled' && entry.isRemoved) return false;
    if (baseViewFilter === 'removed' && !entry.isRemoved) return false;
    if (baseViewFilter === 'custom' && !entry.isCustom) return false;
    if (baseSearch.trim()) {
      const q = baseSearch.trim().toLowerCase();
      const hay = `${entry.name} ${ruBaseNames[entry.name] ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card">
        <div className="row-actions" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
          <div>
            <h2 style={{ marginBottom: 2 }}>
              <Shield size={18} color="#e0ad48" />
              Гибкие уровни шмотки (ItemLevel) и правила дропа
            </h2>
            <div className="muted">
              Точная настройка минимального ilvl для каждого типа вещей, качества, сокетов, флаконов, испытаний и шанс-баз.
            </div>
          </div>
          <button type="button" className="btn primary" disabled={busy} onClick={() => void onSaveAndGenerate()}>
            Применить и записать .filter
          </button>
        </div>

        <div className="sim-bar" style={{ marginBottom: 16 }}>
          <span className="muted" style={{ fontSize: '0.78rem', marginRight: 4 }}>
            Быстрый порог ilvl для всего:
          </span>
          {QUICK_ILVL_PRESETS.map((p) => (
            <button
              key={p.ilvl}
              type="button"
              className={`sim-btn ${gearRules.minGearItemLevel === p.ilvl ? 'active' : ''}`}
              onClick={() => applyQuickIlvl(p.ilvl)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid-3">
          <div className="card-subtle">
            <h3 style={{ fontSize: '0.94rem', marginBottom: 10 }}>Общий уровень шмотки</h3>
            <label className="field">
              Мин. ItemLevel (отсечка мусора)
              <input
                type="number"
                min={1}
                max={86}
                value={gearRules.minGearItemLevel}
                onChange={(e) => onChangeGearRules({ minGearItemLevel: Number(e.target.value) || 1 })}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={gearRules.hideBelowItemLevel}
                onChange={(e) => onChangeGearRules({ hideBelowItemLevel: e.target.checked })}
              />
              Скрывать всю экипировку ниже ilvl {gearRules.minGearItemLevel}
            </label>
          </div>

          <div className="card-subtle">
            <h3 style={{ fontSize: '0.94rem', marginBottom: 10 }}>Белые вещи (Normal)</h3>
            <label className="field">
              Мин. ilvl для Normal
              <input
                type="number"
                min={1}
                max={86}
                value={gearRules.minNormalItemLevel ?? gearRules.minTopCraftingBaseIlvl}
                onChange={(e) => onChangeGearRules({ minNormalItemLevel: Number(e.target.value) || 1 })}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={Boolean(gearRules.showAllNormal)}
                onChange={(e) => onChangeGearRules({ showAllNormal: e.target.checked })}
              />
              Показывать все белые (не только хорошие базы)
            </label>
          </div>

          <div className="card-subtle">
            <h3 style={{ fontSize: '0.94rem', marginBottom: 10 }}>Синие вещи (Magic)</h3>
            <label className="field">
              Мин. ilvl для Magic
              <input
                type="number"
                min={1}
                max={86}
                value={gearRules.minMagicItemLevel ?? gearRules.minTopCraftingBaseIlvl}
                onChange={(e) => onChangeGearRules({ minMagicItemLevel: Number(e.target.value) || 1 })}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={Boolean(gearRules.showAllMagic)}
                onChange={(e) => onChangeGearRules({ showAllMagic: e.target.checked })}
              />
              Показывать все синие (не только хорошие базы)
            </label>
          </div>

          <div className="card-subtle">
            <h3 style={{ fontSize: '0.94rem', marginBottom: 10 }}>Жёлтые / Редкие вещи (Rare)</h3>
            <label className="field">
              Мин. ilvl для Rare
              <input
                type="number"
                min={1}
                max={86}
                value={gearRules.minRareItemLevel}
                onChange={(e) => onChangeGearRules({ minRareItemLevel: Number(e.target.value) || 1 })}
              />
            </label>
            <label className="field">
              Подсветка неопознанных тиров (UnidentifiedItemTier)
              <select
                value={gearRules.minRareTierHighlight}
                onChange={(e) => onChangeGearRules({ minRareTierHighlight: Number(e.target.value) })}
              >
                <option value={3}>Tier 3, 4 и 5</option>
                <option value={4}>Только Tier 4 и 5</option>
                <option value={5}>Только Tier 5</option>
                <option value={0}>Выключить</option>
              </select>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={gearRules.showAllRares}
                onChange={(e) => onChangeGearRules({ showAllRares: e.target.checked })}
              />
              Показывать все рарки (не только хорошие базы)
            </label>
          </div>

          <div className="card-subtle">
            <h3 style={{ fontSize: '0.94rem', marginBottom: 10 }}>Кольца (Magic & Rare)</h3>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', marginBottom: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={gearRules.showMagicRareRings}
                onChange={(e) => onChangeGearRules({ showMagicRareRings: e.target.checked })}
              />
              Подсвечивать синие/жёлтые кольца (тёмно-синим)
            </label>
            <label className="field">
              Мин. ilvl колец
              <input
                type="number"
                min={1}
                max={86}
                disabled={!gearRules.showMagicRareRings}
                value={gearRules.minMagicRareRingIlvl}
                onChange={(e) => onChangeGearRules({ minMagicRareRingIlvl: Number(e.target.value) || 1 })}
              />
            </label>
            <label className="field">
              Мин. ilvl Breach Ring
              <input
                type="number"
                min={1}
                max={86}
                value={gearRules.minBreachRingIlvl}
                onChange={(e) => onChangeGearRules({ minBreachRingIlvl: Number(e.target.value) || 1 })}
              />
            </label>
          </div>

          <div className="card-subtle">
            <h3 style={{ fontSize: '0.94rem', marginBottom: 10 }}>Крафт-базы (Normal & Magic)</h3>
            <label className="field">
              Топ крафт-базы (яркая подсветка), ilvl ≥
              <input
                type="number"
                min={1}
                max={86}
                value={gearRules.minTopCraftingBaseIlvl}
                onChange={(e) => onChangeGearRules({ minTopCraftingBaseIlvl: Number(e.target.value) || 1 })}
              />
            </label>
            <label className="field">
              Базы бижутерии (Normal / Magic), ilvl ≥
              <input
                type="number"
                min={1}
                max={86}
                value={gearRules.minJewelleryCraftIlvl}
                onChange={(e) => onChangeGearRules({ minJewelleryCraftIlvl: Number(e.target.value) || 1 })}
              />
            </label>
          </div>

          <div className="card-subtle">
            <h3 style={{ fontSize: '0.94rem', marginBottom: 10 }}>Сокеты и качество (Quality)</h3>
            <label className="field">
              Мин. ilvl для 2/3-сокет баз
              <input
                type="number"
                min={1}
                max={86}
                value={gearRules.minSocketGearIlvl}
                onChange={(e) => onChangeGearRules({ minSocketGearIlvl: Number(e.target.value) || 1 })}
              />
            </label>
            <div className="grid-2" style={{ gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label className="field">
                Quality ≥ (%)
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={gearRules.minQualityPercent}
                  onChange={(e) => onChangeGearRules({ minQualityPercent: Number(e.target.value) || 1 })}
                />
              </label>
              <label className="field">
                Quality ilvl ≥
                <input
                  type="number"
                  min={1}
                  max={86}
                  value={gearRules.minQualityIlvl}
                  onChange={(e) => onChangeGearRules({ minQualityIlvl: Number(e.target.value) || 1 })}
                />
              </label>
            </div>
          </div>

          <div className="card-subtle">
            <h3 style={{ fontSize: '0.94rem', marginBottom: 10 }}>Флаконы и испытания</h3>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', marginBottom: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={gearRules.showFlasks}
                onChange={(e) => onChangeGearRules({ showFlasks: e.target.checked })}
              />
              Подсвечивать Life и Mana флаконы
            </label>
            <div className="grid-2" style={{ gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label className="field">
                Флаконы ilvl ≥
                <input
                  type="number"
                  min={1}
                  max={86}
                  disabled={!gearRules.showFlasks}
                  value={gearRules.minFlaskIlvl}
                  onChange={(e) => onChangeGearRules({ minFlaskIlvl: Number(e.target.value) || 1 })}
                />
              </label>
              <label className="field">
                Ultimatum / Barya ilvl ≥
                <input
                  type="number"
                  min={1}
                  max={86}
                  value={gearRules.minTrialIlvl}
                  onChange={(e) => onChangeGearRules({ minTrialIlvl: Number(e.target.value) || 1 })}
                />
              </label>
            </div>
          </div>
        </div>

        <div className="card-subtle" style={{ marginTop: 14 }}>
          <div className="row-actions" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={gearRules.showChanceBases}
                onChange={(e) => onChangeGearRules({ showChanceBases: e.target.checked })}
              />
              Подсвечивать белые шанс-базы (Orb of Chance)
            </label>
            <span className="muted" style={{ fontSize: '0.8rem' }}>
              Ультра-красная подсветка со звёздочкой для поясов (Headhunter / Mageblood и любых ваших баз)
            </span>
          </div>

          {gearRules.showChanceBases && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="color-swatch-box">
                <span>Подсвечивать шанс-базу, только если уник стоит ≥</span>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  style={{ width: 70 }}
                  value={gearRules.minChanceUniqueDivine ?? 1}
                  onChange={(e) =>
                    onChangeGearRules({ minChanceUniqueDivine: Math.max(0, Number(e.target.value) || 0) })
                  }
                />
                <span>Divine Orb</span>
              </div>
              <div className="row-actions" style={{ gap: 8, flexWrap: 'wrap' }}>
              {gearRules.chanceBeltBases.map((b) => (
                <span key={b} className="pill gold" style={{ gap: 6 }} title={isRu ? b : ruBaseNames[b]}>
                  {displayBase(b)}
                  <button
                    type="button"
                    onClick={() => removeChanceBelt(b)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'inherit',
                      cursor: 'pointer',
                      padding: 0,
                      display: 'inline-flex'
                    }}
                    title="Убрать из ультра-красной подсветки"
                  >
                    <X size={13} />
                  </button>
                </span>
              ))}
              <form className="row-actions" onSubmit={handleAddChanceBelt}>
                <input
                  list="poe2-basetypes-gear"
                  value={newChanceBelt}
                  onChange={(e) => setNewChanceBelt(e.target.value)}
                  placeholder="Добавить шанс-базу..."
                  style={{ width: 200, padding: '5px 9px' }}
                />
                <button type="submit" className="btn sm" disabled={!newChanceBelt.trim()}>
                  <Plus size={13} />
                  Добавить
                </button>
              </form>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="row-actions" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
          <div>
            <h2 style={{ marginBottom: 2 }}>Редактор хороших баз экипировки</h2>
            <div className="muted">
              Эти списки определяют, какие базы колец, бижутерии, оружия и брони подсвечиваются для рарок и крафта.
              Нажмите на базу, чтобы отключить или снова включить её.
            </div>
          </div>
          <button
            type="button"
            className="btn sm"
            onClick={() => resetCategoryBases(activeCat)}
            disabled={activeOverride.added.length === 0 && activeOverride.removed.length === 0}
          >
            <RotateCcw size={13} />
            Сбросить текущую группу
          </button>
        </div>

        <div className="subnav-pills" style={{ marginBottom: 12 }}>
          {BASE_CATEGORIES.map((c) => {
            const ov = getOverride(c.id);
            const changed = ov.added.length + ov.removed.length;
            return (
              <button
                key={c.id}
                type="button"
                className={`subnav-btn ${activeCat === c.id ? 'active' : ''}`}
                onClick={() => setActiveCat(c.id)}
              >
                {c.label} ({countEffective(c.id)})
                {changed > 0 && (
                  <span className="tab-badge" style={{ marginLeft: 4 }}>
                    ±{changed}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="row-actions" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
          <div className="row-actions">
            <div className="search-input-wrap">
              <Search size={15} />
              <input
                type="text"
                value={baseSearch}
                onChange={(e) => setBaseSearch(e.target.value)}
                placeholder="Поиск базы (напр. Heavy Belt, Gemini Bow)..."
                style={{ minWidth: 260, paddingRight: baseSearch ? 28 : 11 }}
              />
              {baseSearch && (
                <button
                  type="button"
                  onClick={() => setBaseSearch('')}
                  style={{
                    position: 'absolute',
                    right: 7,
                    background: 'none',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    padding: 2
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <select
              value={baseViewFilter}
              onChange={(e) => setBaseViewFilter(e.target.value as 'all' | 'enabled' | 'removed' | 'custom')}
            >
              <option value="all">Все базы</option>
              <option value="enabled">Только включённые</option>
              <option value="removed">Только отключённые</option>
              <option value="custom">Только добавленные вручную</option>
            </select>
          </div>

          <form className="row-actions" onSubmit={handleAddBase}>
            <input
              list="poe2-basetypes-gear"
              value={newBaseName}
              onChange={(e) => setNewBaseName(e.target.value)}
              placeholder="Добавить базу из каталога..."
              style={{ minWidth: 230 }}
            />
            <datalist id="poe2-basetypes-gear">
              {catalogBases.map((b) => (
                <option key={b} value={b}>
                  {displayBase(b)}
                </option>
              ))}
            </datalist>
            <button type="submit" className="btn primary sm" disabled={!newBaseName.trim()}>
              <Plus size={14} />
              Добавить базу
            </button>
          </form>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            maxHeight: 340,
            overflowY: 'auto',
            padding: 12,
            borderRadius: 10,
            background: '#0a0d14',
            border: '1px solid var(--border)'
          }}
        >
          {baseEntries.length === 0 ? (
            <span className="muted">Ничего не найдено по текущему фильтру.</span>
          ) : (
            baseEntries.map((entry) => {
              const ruleKey = `base:${entry.name}`;
              const hasRule = Boolean(itemRules[ruleKey]);
              const isEditingThis = editingBase === entry.name;
              return (
                <span
                  key={`${entry.name}-${entry.isCustom ? 'c' : 'd'}`}
                  className={`pill ${entry.isRemoved ? 'warn' : hasRule || entry.isCustom ? 'gold' : 'ok'}`}
                  style={{
                    gap: 6,
                    padding: '4px 8px',
                    borderColor: isEditingThis ? '#f8d88e' : undefined,
                    opacity: entry.isRemoved ? 0.65 : 1
                  }}
                >
                  <button
                    type="button"
                    onClick={() => toggleBase(activeCat, entry.name, entry.isCustom, entry.isRemoved)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'inherit',
                      cursor: 'pointer',
                      padding: 0,
                      textDecoration: entry.isRemoved ? 'line-through' : 'none',
                      fontSize: 'inherit',
                      fontWeight: 'inherit'
                    }}
                    title={
                      entry.isCustom
                        ? `${entry.name} — своя база, нажмите, чтобы удалить`
                        : entry.isRemoved
                          ? `${entry.name} — отключена, нажмите, чтобы вернуть`
                          : `${entry.name} — включена, нажмите, чтобы отключить`
                    }
                  >
                    {entry.isCustom ? '+ ' : entry.isRemoved ? '× ' : '✓ '}
                    {displayBase(entry.name)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingBase(isEditingThis ? null : entry.name)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: hasRule ? '#f2ca74' : '#9ca3af',
                      cursor: 'pointer',
                      padding: 0,
                      display: 'inline-flex'
                    }}
                    title={`Индивидуальная настройка ${entry.name} (цвет, ilvl, quality, сокеты, пресеты)`}
                  >
                    <Palette size={12} />
                  </button>
                </span>
              );
            })
          )}
        </div>

        {editingBase && (() => {
          const ruleKey = `base:${editingBase}`;
          const rule: ItemOverrideRule = itemRules[ruleKey] ?? {
            key: ruleKey,
            name: editingBase,
            baseType: editingBase,
            kind: 'other',
            rarity: 'Any',
            visibility: 'show'
          };
          const style = {
            textColor: rule.customStyle?.textColor ?? DEFAULT_BASE_STYLE.textColor,
            borderColor: rule.customStyle?.borderColor ?? DEFAULT_BASE_STYLE.borderColor,
            backgroundColor: rule.customStyle?.backgroundColor ?? DEFAULT_BASE_STYLE.backgroundColor,
            fontSize: rule.customStyle?.fontSize ?? DEFAULT_BASE_STYLE.fontSize,
            playEffect: rule.customStyle?.playEffect ?? DEFAULT_BASE_STYLE.playEffect,
            minimapIcon:
              rule.customStyle?.minimapIcon !== undefined
                ? rule.customStyle.minimapIcon
                : DEFAULT_BASE_STYLE.minimapIcon,
            alertSound:
              rule.customStyle?.alertSound !== undefined
                ? rule.customStyle.alertSound
                : DEFAULT_BASE_STYLE.alertSound
          };
          return (
            <div className="card-subtle" style={{ marginTop: 12 }}>
              <div className="row-actions" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                <div className="row-actions" style={{ gap: 10 }}>
                  <strong>Индивидуальное правило: {displayBase(editingBase)}</strong>
                  <VisibilityToggle
                    value={rule.visibility}
                    disabled={busy}
                    onChange={(vis) => void onSaveItemRule({ ...rule, visibility: vis }, false, true)}
                  />
                  <select
                    value={rule.rarity ?? 'Any'}
                    onChange={(e) =>
                      void onSaveItemRule(
                        {
                          ...rule,
                          rarity: e.target.value as 'Any' | 'Unique' | 'Normal' | 'Magic' | 'Rare'
                        },
                        false,
                        true
                      )
                    }
                  >
                    <option value="Any">Любая редкость</option>
                    <option value="Normal">Normal (Белый)</option>
                    <option value="Magic">Magic (Синий)</option>
                    <option value="Rare">Rare (Жёлтый)</option>
                    <option value="Unique">Unique</option>
                  </select>
                </div>
                <button type="button" className="btn sm" onClick={() => setEditingBase(null)}>
                  Закрыть
                </button>
              </div>
              <ItemRuleEditor
                rule={rule}
                style={style}
                previewLabel={displayBase(editingBase)}
                presets={stylePresets}
                busy={busy}
                onApplyPreset={(preset) =>
                  void onSaveItemRule(
                    {
                      ...rule,
                      visibility: preset.visibility === 'hide' ? 'hide' : 'show',
                      tierOverride: preset.tierOverride,
                      minPrice: preset.minPrice,
                      minItemLevel: preset.minItemLevel,
                      maxItemLevel: preset.maxItemLevel,
                      minAreaLevel: preset.minAreaLevel,
                      maxAreaLevel: preset.maxAreaLevel,
                      minStackSize: preset.minStackSize,
                      minQuality: preset.minQuality,
                      minSockets: preset.minSockets,
                      customStyle: { ...preset.customStyle }
                    },
                    false,
                    true
                  )
                }
                onSavePreset={(preset) => void onSavePresets(upsertStylePreset(stylePresets, preset))}
                onDeletePreset={(id) => void onSavePresets(stylePresets.filter((p) => p.id !== id))}
                onRuleChange={(patch) => void onSaveItemRule({ ...rule, ...patch }, false, false)}
                onStyleChange={(patch) =>
                  void onSaveItemRule(
                    { ...rule, customStyle: { ...style, ...patch } },
                    false,
                    false
                  )
                }
                onApplyNow={() => void onSaveAndGenerate()}
                onReset={() => void onSaveItemRule(rule, true, true)}
              />
            </div>
          );
        })()}
      </div>
    </div>
  );
};
