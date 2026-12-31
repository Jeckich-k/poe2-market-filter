import React, { useEffect, useRef, useState } from 'react';
import { Coins, Database, Download, EyeOff, FileCode2, FileJson, RefreshCw, Save, Settings, Sparkles, Upload } from 'lucide-react';
import { GithubUpdate } from './GithubUpdate';
import { SpecialStylesPanel } from './SpecialStylesPanel';
import type { CustomItemStyle, FilterResultSummary, HiddenItemsStyleConfig, PublicAppConfig, RuleVisibility, SnapshotSummary } from '../types';

interface Props {
  config: PublicAppConfig;
  snapshotSummary: SnapshotSummary | null;
  lastFilterResult: FilterResultSummary | null;
  watcherRunning: boolean;
  nextAutoSyncAt: string | null;
  lastAutoSyncError: string | null;
  busy: boolean;
  isStaticMode?: boolean;
  onSyncAll: () => Promise<void>;
  onGenerateFilter: () => Promise<void>;
  onSaveConfig: (patch: Record<string, unknown>, options?: { silent?: boolean }) => Promise<void>;
  onOpenFilterTab: () => void;
  onExportSettings: () => Promise<void>;
  onOpenImportModal: () => void;
}

const TIER_BAR_COLORS: Record<string, string> = {
  S: '#ffffff',
  A: '#ef4444',
  B: '#f59e0b',
  C: '#38bdf8',
  D: '#64748b',
  HIDE: '#1e293b'
};

const GOLD_PRESET_STYLES: Record<'gold' | 'white' | 'subtle', CustomItemStyle> = {
  gold: {
    fontSize: 36,
    textColor: [255, 225, 110, 255],
    borderColor: [220, 175, 45, 240],
    backgroundColor: [38, 30, 8, 232],
    playEffect: 'Yellow Temp',
    minimapIcon: { size: 2, color: 'Yellow', shape: 'Cross' },
    alertSound: null
  },
  white: {
    fontSize: 36,
    textColor: [255, 255, 255, 255],
    borderColor: [245, 245, 250, 255],
    backgroundColor: [24, 26, 32, 235],
    playEffect: 'White Temp',
    minimapIcon: { size: 2, color: 'White', shape: 'Circle' },
    alertSound: null
  },
  subtle: {
    fontSize: 30,
    textColor: [235, 210, 130, 230],
    borderColor: [145, 120, 45, 150],
    backgroundColor: [18, 16, 10, 140],
    playEffect: '',
    minimapIcon: null,
    alertSound: null
  }
};

function detectGoldPreset(style?: CustomItemStyle): 'gold' | 'white' | 'subtle' {
  const bg = style?.backgroundColor;
  const brd = style?.borderColor;
  if (bg && bg[3] < 160) return 'subtle';
  if (brd && brd[0] > 230 && brd[1] > 230 && brd[2] > 230) return 'white';
  return 'gold';
}

function clampAlpha(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function alphaPct(alpha: number): string {
  return `${Math.round((clampAlpha(alpha) / 255) * 100)}%`;
}

function previewPx(fontSize: number): number {
  return Math.max(10, Math.min(22, Math.round(fontSize * 0.48)));
}

function rgbaStr(r: number, g: number, b: number, a: number): string {
  return `rgba(${r}, ${g}, ${b}, ${(clampAlpha(a) / 255).toFixed(3)})`;
}

const DEFAULT_HIDDEN_STYLE: HiddenItemsStyleConfig = {
  enabled: false,
  fontSize: 18,
  keepNativeTextColor: false,
  textOpacity: 165,
  borderOpacity: 0,
  backgroundOpacity: 85,
  textColor: [185, 185, 195, 165],
  borderColor: [60, 60, 70, 0],
  backgroundColor: [12, 12, 14, 85]
};

export const DashboardTab: React.FC<Props> = ({
  config,
  snapshotSummary,
  lastFilterResult,
  watcherRunning,
  nextAutoSyncAt,
  lastAutoSyncError,
  busy,
  isStaticMode = false,
  onSyncAll,
  onGenerateFilter,
  onSaveConfig,
  onOpenFilterTab,
  onExportSettings,
  onOpenImportModal
}) => {
  const [filterName, setFilterName] = useState(config.filter.filterName);
  const [appendDateTime, setAppendDateTime] = useState(config.filter.appendDateTime === true);
  const [outputDirectory, setOutputDirectory] = useState(config.filter.outputDirectory);
  const [mode, setMode] = useState<'standalone' | 'patch'>(config.filter.mode);
  const [patchSourcePath, setPatchSourcePath] = useState(config.filter.patchSourcePath);
  const [autoSyncMinutes, setAutoSyncMinutes] = useState(config.autoSyncMinutes);
  const [clipboardWatcherEnabled, setClipboardWatcherEnabled] = useState(config.clipboardWatcherEnabled);
  const [poeSessIdInput, setPoeSessIdInput] = useState('');
  const [minGoldStack, setMinGoldStack] = useState<number>(config.filter.minGoldStack ?? 200);
  const [goldVisibility, setGoldVisibility] = useState<RuleVisibility>(
    config.filter.groupRules?.gold?.visibility ?? 'auto'
  );
  const initialGoldStyle = config.filter.groupRules?.gold?.customStyle;
  const [goldPreset, setGoldPreset] = useState<'gold' | 'white' | 'subtle'>(() =>
    detectGoldPreset(initialGoldStyle)
  );
  const [goldFontSize, setGoldFontSize] = useState<number>(
    initialGoldStyle?.fontSize ?? GOLD_PRESET_STYLES[detectGoldPreset(initialGoldStyle)].fontSize ?? 36
  );
  const [goldTextAlpha, setGoldTextAlpha] = useState<number>(
    initialGoldStyle?.textColor?.[3] ?? GOLD_PRESET_STYLES[detectGoldPreset(initialGoldStyle)].textColor?.[3] ?? 255
  );
  const [goldBorderAlpha, setGoldBorderAlpha] = useState<number>(
    initialGoldStyle?.borderColor?.[3] ?? GOLD_PRESET_STYLES[detectGoldPreset(initialGoldStyle)].borderColor?.[3] ?? 240
  );
  const [goldBgAlpha, setGoldBgAlpha] = useState<number>(
    initialGoldStyle?.backgroundColor?.[3] ?? GOLD_PRESET_STYLES[detectGoldPreset(initialGoldStyle)].backgroundColor?.[3] ?? 232
  );

  const initialHidden = config.filter.hiddenItemsStyle;
  const [hiddenEnabled, setHiddenEnabled] = useState<boolean>(Boolean(initialHidden?.enabled));
  const [hiddenFontSize, setHiddenFontSize] = useState<number>(initialHidden?.fontSize ?? DEFAULT_HIDDEN_STYLE.fontSize);
  const [hiddenKeepNativeText, setHiddenKeepNativeText] = useState<boolean>(
    Boolean(initialHidden?.keepNativeTextColor)
  );
  const [hiddenTextOpacity, setHiddenTextOpacity] = useState<number>(
    initialHidden?.textOpacity ?? initialHidden?.textColor?.[3] ?? DEFAULT_HIDDEN_STYLE.textOpacity ?? 165
  );
  const [hiddenBorderOpacity, setHiddenBorderOpacity] = useState<number>(
    initialHidden?.borderOpacity ?? initialHidden?.borderColor?.[3] ?? DEFAULT_HIDDEN_STYLE.borderOpacity
  );
  const [hiddenBgOpacity, setHiddenBgOpacity] = useState<number>(
    initialHidden?.backgroundOpacity ?? initialHidden?.backgroundColor?.[3] ?? DEFAULT_HIDDEN_STYLE.backgroundOpacity
  );

  const configRef = useRef(config);
  configRef.current = config;
  const saveTimerRef = useRef<number | null>(null);
  const goldTimerRef = useRef<number | null>(null);
  const hiddenTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (saveTimerRef.current !== null || goldTimerRef.current !== null) return;
    setFilterName(config.filter.filterName);
    setAppendDateTime(config.filter.appendDateTime === true);
    setMinGoldStack(config.filter.minGoldStack ?? 200);
    setGoldVisibility(config.filter.groupRules?.gold?.visibility ?? 'auto');
    const gs = config.filter.groupRules?.gold?.customStyle;
    const preset = detectGoldPreset(gs);
    setGoldPreset(preset);
    setGoldFontSize(gs?.fontSize ?? GOLD_PRESET_STYLES[preset].fontSize ?? 36);
    setGoldTextAlpha(gs?.textColor?.[3] ?? GOLD_PRESET_STYLES[preset].textColor?.[3] ?? 255);
    setGoldBorderAlpha(gs?.borderColor?.[3] ?? GOLD_PRESET_STYLES[preset].borderColor?.[3] ?? 240);
    setGoldBgAlpha(gs?.backgroundColor?.[3] ?? GOLD_PRESET_STYLES[preset].backgroundColor?.[3] ?? 232);
  }, [
    config.filter.filterName,
    config.filter.appendDateTime,
    config.filter.minGoldStack,
    config.filter.groupRules?.gold
  ]);

  useEffect(() => {
    if (hiddenTimerRef.current !== null) return;
    const hs = config.filter.hiddenItemsStyle;
    setHiddenEnabled(Boolean(hs?.enabled));
    setHiddenFontSize(hs?.fontSize ?? DEFAULT_HIDDEN_STYLE.fontSize);
    setHiddenKeepNativeText(Boolean(hs?.keepNativeTextColor));
    setHiddenTextOpacity(hs?.textOpacity ?? hs?.textColor?.[3] ?? DEFAULT_HIDDEN_STYLE.textOpacity ?? 165);
    setHiddenBorderOpacity(hs?.borderOpacity ?? hs?.borderColor?.[3] ?? DEFAULT_HIDDEN_STYLE.borderOpacity);
    setHiddenBgOpacity(hs?.backgroundOpacity ?? hs?.backgroundColor?.[3] ?? DEFAULT_HIDDEN_STYLE.backgroundOpacity);
  }, [config.filter.hiddenItemsStyle]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
      if (goldTimerRef.current !== null) window.clearTimeout(goldTimerRef.current);
      if (hiddenTimerRef.current !== null) window.clearTimeout(hiddenTimerRef.current);
    };
  }, []);

  const scheduleGeneralSave = (overrides?: Partial<{
    filterName: string;
    appendDateTime: boolean;
    outputDirectory: string;
    mode: 'standalone' | 'patch';
    patchSourcePath: string;
    autoSyncMinutes: number;
    clipboardWatcherEnabled: boolean;
  }>, immediate = false) => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const run = () => {
      const cur = configRef.current;
      void onSaveConfig(
        {
          autoSyncMinutes: overrides?.autoSyncMinutes ?? autoSyncMinutes,
          clipboardWatcherEnabled: overrides?.clipboardWatcherEnabled ?? clipboardWatcherEnabled,
          filter: {
            ...cur.filter,
            filterName: overrides?.filterName ?? filterName,
            appendDateTime: overrides?.appendDateTime ?? appendDateTime,
            outputDirectory: overrides?.outputDirectory ?? outputDirectory,
            mode: overrides?.mode ?? mode,
            patchSourcePath: overrides?.patchSourcePath ?? patchSourcePath
          }
        },
        { silent: true }
      );
    };
    if (immediate) {
      run();
    } else {
      saveTimerRef.current = window.setTimeout(run, 280);
    }
  };

  const commitGoldPatch = (
    overrides?: Partial<{
      visibility: RuleVisibility;
      minStack: number;
      preset: 'gold' | 'white' | 'subtle';
      fontSize: number;
      textAlpha: number;
      borderAlpha: number;
      bgAlpha: number;
    }>,
    immediate = false
  ) => {
    if (goldTimerRef.current !== null) {
      window.clearTimeout(goldTimerRef.current);
      goldTimerRef.current = null;
    }
    const run = () => {
      const cur = configRef.current;
      const preset = overrides?.preset ?? goldPreset;
      const base = GOLD_PRESET_STYLES[preset];
      const tc = base.textColor ?? [255, 225, 110, 255];
      const bc = base.borderColor ?? [220, 175, 45, 240];
      const bg = base.backgroundColor ?? [38, 30, 8, 232];
      const nextGroupRules = {
        ...(cur.filter.groupRules ?? {}),
        gold: {
          visibility: overrides?.visibility ?? goldVisibility,
          customStyle: {
            ...base,
            fontSize: Math.max(18, Math.min(45, Math.round(overrides?.fontSize ?? goldFontSize ?? 36))),
            textColor: [tc[0], tc[1], tc[2], clampAlpha(overrides?.textAlpha ?? goldTextAlpha)] as [number, number, number, number],
            borderColor: [bc[0], bc[1], bc[2], clampAlpha(overrides?.borderAlpha ?? goldBorderAlpha)] as [number, number, number, number],
            backgroundColor: [bg[0], bg[1], bg[2], clampAlpha(overrides?.bgAlpha ?? goldBgAlpha)] as [number, number, number, number]
          }
        }
      };
      void onSaveConfig(
        {
          filter: {
            ...cur.filter,
            minGoldStack: Math.max(1, Math.round(overrides?.minStack ?? minGoldStack ?? 1)),
            groupRules: nextGroupRules
          }
        },
        { silent: true }
      );
    };
    if (immediate) {
      run();
    } else {
      goldTimerRef.current = window.setTimeout(run, 220);
    }
  };

  const handleSelectGoldPreset = (nextPreset: 'gold' | 'white' | 'subtle') => {
    const ps = GOLD_PRESET_STYLES[nextPreset];
    const nextFont = ps.fontSize ?? 36;
    const nextText = ps.textColor?.[3] ?? 255;
    const nextBorder = ps.borderColor?.[3] ?? 240;
    const nextBg = ps.backgroundColor?.[3] ?? 232;
    setGoldPreset(nextPreset);
    setGoldFontSize(nextFont);
    setGoldTextAlpha(nextText);
    setGoldBorderAlpha(nextBorder);
    setGoldBgAlpha(nextBg);
    commitGoldPatch(
      { preset: nextPreset, fontSize: nextFont, textAlpha: nextText, borderAlpha: nextBorder, bgAlpha: nextBg },
      true
    );
  };

  const commitHiddenPatch = (override?: Partial<HiddenItemsStyleConfig>, immediate = false) => {
    const next: HiddenItemsStyleConfig = {
      enabled: override?.enabled ?? hiddenEnabled,
      fontSize: Math.max(18, Math.min(45, Math.round(override?.fontSize ?? hiddenFontSize ?? 18))),
      keepNativeTextColor: override?.keepNativeTextColor ?? hiddenKeepNativeText,
      textOpacity: clampAlpha(override?.textOpacity ?? hiddenTextOpacity),
      borderOpacity: clampAlpha(override?.borderOpacity ?? hiddenBorderOpacity),
      backgroundOpacity: clampAlpha(override?.backgroundOpacity ?? hiddenBgOpacity),
      textColor: [185, 185, 195, clampAlpha(override?.textOpacity ?? hiddenTextOpacity)],
      borderColor: [60, 60, 70, clampAlpha(override?.borderOpacity ?? hiddenBorderOpacity)],
      backgroundColor: [12, 12, 14, clampAlpha(override?.backgroundOpacity ?? hiddenBgOpacity)]
    };
    setHiddenEnabled(next.enabled);
    setHiddenFontSize(next.fontSize);
    setHiddenKeepNativeText(Boolean(next.keepNativeTextColor));
    setHiddenTextOpacity(next.textOpacity ?? 165);
    setHiddenBorderOpacity(next.borderOpacity);
    setHiddenBgOpacity(next.backgroundOpacity);

    if (hiddenTimerRef.current !== null) {
      window.clearTimeout(hiddenTimerRef.current);
      hiddenTimerRef.current = null;
    }
    const run = () => {
      const cur = configRef.current;
      void onSaveConfig(
        {
          filter: {
            ...cur.filter,
            hiddenItemsStyle: next
          }
        },
        { silent: true }
      );
    };
    if (immediate) {
      run();
    } else {
      hiddenTimerRef.current = window.setTimeout(run, 220);
    }
  };

  const goldBaseStyle = GOLD_PRESET_STYLES[goldPreset];
  const goldPreviewText = goldBaseStyle.textColor ?? [255, 225, 110, 255];
  const goldPreviewBorder = goldBaseStyle.borderColor ?? [220, 175, 45, 240];
  const goldPreviewBg = goldBaseStyle.backgroundColor ?? [38, 30, 8, 232];
  const hasSpecialGoldOverride = Boolean(
    config.filter.tierListStyles?.special?.gold || config.filter.tierListStyles?.special?.goldHuge
  );

  const previewBaseName = (filterName.replace(/[^a-z0-9_ -]/gi, '').trim() || 'PoE2MarketSync')
    .replace(/\.filter$/i, '')
    .replace(/_\d{4}-\d{2}-\d{2}(?:_\d{2}-\d{2})?$/, '');
  const now = new Date();
  const previewStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}`;
  const previewFileName = appendDateTime
    ? `${previewBaseName}_${previewStamp}.filter`
    : `${previewBaseName}.filter`;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveConfig({
      autoSyncMinutes,
      clipboardWatcherEnabled,
      ...(poeSessIdInput.trim() ? { poeSessId: poeSessIdInput.trim() } : {}),
      filter: {
        ...config.filter,
        filterName,
        appendDateTime,
        outputDirectory,
        mode,
        patchSourcePath
      }
    });
    setPoeSessIdInput('');
  };

  const currHlCfg = config.filter.currencyHighlightThreshold ?? { value: 5, unit: 'exalted' };
  const hlCfg = config.filter.highlightThreshold ?? { value: 5, unit: 'exalted' };
  const totalTierItems = lastFilterResult
    ? Object.values(lastFilterResult.stats.tierCounts).reduce((a, b) => a + b, 0)
    : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {!isStaticMode && <GithubUpdate busy={busy} />}

      <div className="grid-4">
        <div className="kpi-card accent-gold">
          <div className="kpi-label">
            <span>Divine Orb</span>
            <Coins size={15} color="#f8d88e" />
          </div>
          <div className="kpi-value gold">
            {snapshotSummary ? `${snapshotSummary.rates.divineInExalted.toFixed(1)} Ex` : '—'}
          </div>
          <div className="kpi-sub tabular">
            {snapshotSummary ? `≈ ${snapshotSummary.rates.divineInChaos.toFixed(1)} Chaos` : 'Нет данных'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Chaos Orb</span>
            <Coins size={15} color="#94a3b8" />
          </div>
          <div className="kpi-value">
            {snapshotSummary ? `${snapshotSummary.rates.chaosInExalted.toFixed(2)} Ex` : '—'}
          </div>
          <div className="kpi-sub tabular">
            {snapshotSummary
              ? `5 Ex ≈ ${(5 / snapshotSummary.rates.chaosInExalted).toFixed(2)} Chaos`
              : 'Ожидание синхронизации'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Подсветка лута</span>
            <Sparkles size={15} color="#fbbf24" />
          </div>
          <div className="kpi-value" style={{ fontSize: 18 }}>
            Валюта ≥ {currHlCfg.value} {currHlCfg.unit === 'exalted' ? 'Ex' : currHlCfg.unit === 'chaos' ? 'Chaos' : 'Div'}
            {' • '}
            Шмот ≥ {hlCfg.value} {hlCfg.unit === 'exalted' ? 'Ex' : hlCfg.unit === 'chaos' ? 'Chaos' : 'Div'}
          </div>
          <div className="kpi-sub">
            {config.filter.autoLevelScaling ? 'Авто-рост по AreaLevel ВКЛ' : `Пресет: ${config.filter.strictness}`}{' '}
            •{' '}
            <button
              type="button"
              onClick={onOpenFilterTab}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                color: '#f8d88e',
                cursor: 'pointer',
                textDecoration: 'underline',
                fontSize: 'inherit'
              }}
            >
              Изменить
            </button>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>База рынка 1.0.1 (live)</span>
            <Database size={15} color="#60a5fa" />
          </div>
          <div className="kpi-value">
            {snapshotSummary ? snapshotSummary.itemCount : 0}
          </div>
          <div className="kpi-sub tabular">
            {lastFilterResult
              ? `${lastFilterResult.stats.blockCount} блоков в .filter`
              : 'Фильтр не пересобран'}
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h2>
            <FileCode2 size={18} color="#e0ad48" />
            Статус рынка и активного .filter
          </h2>

          {snapshotSummary ? (
            <div style={{ marginBottom: 16 }}>
              <div className="row-actions" style={{ marginBottom: 10 }}>
                <span className={`pill ${snapshotSummary.sourcesStatus.poeNinjaOk ? 'ok' : 'warn'}`}>
                  poe.ninja: {snapshotSummary.sourcesStatus.poeNinjaOk ? 'Подключено' : 'Ошибка'}
                </span>
                <span className={`pill ${snapshotSummary.sourcesStatus.poe2ScoutOk ? 'ok' : 'warn'}`}>
                  poe2scout: {snapshotSummary.sourcesStatus.poe2ScoutOk ? 'Подключено' : 'Ошибка'}
                </span>
                <span className="muted">
                  Обновлено: {new Date(snapshotSummary.updatedAt).toLocaleString()}
                </span>
                {nextAutoSyncAt && config.autoSyncMinutes > 0 && (
                  <span className="muted">
                    • След. автообновление: {new Date(nextAutoSyncAt).toLocaleTimeString()}
                  </span>
                )}
              </div>
              {lastAutoSyncError && (
                <div className="alert error" style={{ marginBottom: 10 }}>
                  Ошибка автообновления: {lastAutoSyncError}
                </div>
              )}
              {snapshotSummary.sourcesStatus.warnings.length > 0 && (
                <div className="alert warn" style={{ marginBottom: 10 }}>
                  {snapshotSummary.sourcesStatus.warnings.join(' | ')}
                </div>
              )}
            </div>
          ) : (
            <div className="alert info">
              Рынок ещё не синхронизирован. Нажми «Обновить цены и .filter», чтобы скачать актуальные цены лиги.
            </div>
          )}

          {lastFilterResult && (
            <div className="card-subtle" style={{ marginBottom: 14 }}>
              <div className="row-actions" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                <strong>Распределение тиров ({lastFilterResult.stats.blockCount} блоков)</strong>
                <span className="muted">{lastFilterResult.stats.ambiguousUniqueBases} общих баз уников защищено</span>
              </div>

              {totalTierItems > 0 && (
                <div className="tier-bar" title="Доля предметов по тирам">
                  {(['S', 'A', 'B', 'C', 'D', 'HIDE'] as const).map((tier) => {
                    const count = lastFilterResult.stats.tierCounts[tier];
                    if (count <= 0) return null;
                    return (
                      <div
                        key={tier}
                        style={{
                          width: `${(count / totalTierItems) * 100}%`,
                          backgroundColor: TIER_BAR_COLORS[tier]
                        }}
                        title={`${tier}: ${count}`}
                      />
                    );
                  })}
                </div>
              )}

              <div className="row-actions" style={{ marginBottom: 12 }}>
                {(['S', 'A', 'B', 'C', 'D', 'HIDE'] as const).map((tier) => (
                  <span key={tier} className={`tier-badge tier-${tier} tabular`}>
                    {tier}: {lastFilterResult.stats.tierCounts[tier]}
                  </span>
                ))}
              </div>

              <div className="muted" style={{ marginBottom: 6 }}>
                {isStaticMode ? 'Последний скачанный файл:' : 'Файлы `.filter` обновлены:'}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {lastFilterResult.writtenPaths.map((p) => (
                  <div key={p} className="path-chip">
                    {p}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="alert info" style={{ marginBottom: 14 }}>
            {isStaticMode ? (
              <>
                Настройки хранятся локально в этом браузере. Нажми <strong>Сохранить фильтр</strong> вверху,
                чтобы записать файл в <strong>Documents\My Games\Path of Exile 2\</strong>, и выбери его в игре:{' '}
                <strong>Options → Game → Item Filter</strong>.
              </>
            ) : (
              <>
                В клиенте PoE 2 открой{' '}
                <strong>
                  Options → Game → Item Filter → {config.filter.filterName}
                  {config.filter.appendDateTime === true ? '_ГГГГ-ММ-ДД_ЧЧ-ММ' : ''}
                </strong>{' '}
                и нажимай <strong>Reload</strong> после обновления цен.
              </>
            )}
          </div>

          <div className="row-actions" style={{ flexWrap: 'wrap', gap: 8 }}>
            <button
              className="btn"
              disabled={busy}
              onClick={() => void onSyncAll()}
            >
              <RefreshCw size={15} className={busy ? 'spin' : ''} />
              {busy
                ? 'Синхронизация...'
                : isStaticMode
                  ? 'Обновить цены'
                  : 'Синхронизировать рынок'}
            </button>
          </div>
        </div>

        <form className="card" onSubmit={(e) => void handleSave(e)}>
          <h2>
            <Settings size={18} color="#e0ad48" />
            {isStaticMode ? 'Параметры фильтра и файла' : 'Настройки интеграции и фона'}
          </h2>

          <div className="grid-2" style={{ gridTemplateColumns: isStaticMode ? '1fr' : '1fr 1fr', gap: 12 }}>
            <label className="field">
              Название `.filter` файла
              <input
                value={filterName}
                onChange={(e) => {
                  const val = e.target.value;
                  setFilterName(val);
                  scheduleGeneralSave({ filterName: val });
                }}
                placeholder="PoE2MarketSync"
              />
            </label>

            {!isStaticMode && (
              <label className="field">
                Автообновление (минут)
                <input
                  type="number"
                  min={0}
                  max={1440}
                  value={autoSyncMinutes}
                  onChange={(e) => {
                    const val = Number(e.target.value) || 0;
                    setAutoSyncMinutes(val);
                    scheduleGeneralSave({ autoSyncMinutes: val });
                  }}
                />
              </label>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 8,
              marginBottom: 12,
              padding: '8px 10px',
              borderRadius: 6,
              background: '#0a0d14',
              border: '1px solid var(--border)'
            }}
          >
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                fontSize: '0.84rem',
                cursor: 'pointer'
              }}
            >
              <input
                type="checkbox"
                checked={appendDateTime}
                onChange={(e) => {
                  const val = e.target.checked;
                  setAppendDateTime(val);
                  scheduleGeneralSave({ appendDateTime: val }, true);
                }}
              />
              Добавлять дату и время к названию фильтра
            </label>
            <span className="mono muted" style={{ fontSize: '0.76rem' }}>
              Файл: <strong style={{ color: '#f2ca74' }}>{previewFileName}</strong>
            </span>
            <span className="muted" style={{ fontSize: '0.74rem', width: '100%' }}>
              Без даты — файл всегда перезаписывается и работает Reload в PoE 2. С датой — старые копии удаляются автоматически.
            </span>
          </div>

          {!isStaticMode && (
            <>
              <label className="field">
                Папка фильтров PoE 2
                <input
                  value={outputDirectory}
                  onChange={(e) => {
                    const val = e.target.value;
                    setOutputDirectory(val);
                    scheduleGeneralSave({ outputDirectory: val });
                  }}
                  placeholder="C:\Users\...\Documents\My Games\Path of Exile 2"
                />
              </label>

              <div className="grid-2" style={{ gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <label className="field">
                  Режим генерации
                  <select
                    value={mode}
                    onChange={(e) => {
                      const val = e.target.value as 'standalone' | 'patch';
                      setMode(val);
                      scheduleGeneralSave({ mode: val }, true);
                    }}
                  >
                    <option value="standalone">Автономный .filter</option>
                    <option value="patch">Поверх NeverSink / своего (.bak)</option>
                  </select>
                </label>

                <label className="field">
                  Мониторинг буфера (`Ctrl+C`)
                  <select
                    value={clipboardWatcherEnabled ? 'on' : 'off'}
                    onChange={(e) => {
                      const val = e.target.value === 'on';
                      setClipboardWatcherEnabled(val);
                      scheduleGeneralSave({ clipboardWatcherEnabled: val }, true);
                    }}
                  >
                    <option value="on">Включён ({watcherRunning ? 'активен' : 'запуск...'})</option>
                    <option value="off">Отключён</option>
                  </select>
                </label>
              </div>

              {mode === 'patch' && (
                <label className="field">
                  Путь к исходному `.filter` файлу
                  <input
                    value={patchSourcePath}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPatchSourcePath(val);
                      scheduleGeneralSave({ patchSourcePath: val });
                    }}
                    placeholder="C:\Users\...\Documents\My Games\Path of Exile 2\NeverSink.filter"
                  />
                </label>
              )}

              <label className="field">
                Опциональный POESESSID (для прямых запросов к Trade2 API)
                <input
                  type="password"
                  value={poeSessIdInput}
                  onChange={(e) => setPoeSessIdInput(e.target.value)}
                  placeholder={
                    config.hasPoeSessId
                      ? 'Сохранён локально (оставь пустым, чтобы не менять)'
                      : 'Не задан (открытие ссылок Trade2 работает и без него)'
                  }
                />
              </label>
            </>
          )}

          {isStaticMode && (
            <p className="muted" style={{ marginTop: 0, marginBottom: 0, fontSize: '0.82rem' }}>
              Все изменения применяются в черновик автоматически. Чтобы записать их в игровой файл,
              нажмите <strong>«Сохранить фильтр»</strong> вверху. Для переноса настроек используйте блок
              «Резервная копия настроек (.json)» ниже.
            </p>
          )}

          {!isStaticMode && (poeSessIdInput.trim() || config.hasPoeSessId) && (
            <div className="row-actions">
              {poeSessIdInput.trim() && (
                <button type="submit" className="btn primary" disabled={busy}>
                  <Save size={15} />
                  Обновить POESESSID
                </button>
              )}
              {config.hasPoeSessId && (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => void onSaveConfig({ clearPoeSessId: true })}
                >
                  Очистить POESESSID
                </button>
              )}
            </div>
          )}
        </form>
      </div>

      <SpecialStylesPanel config={config} busy={busy} onSaveConfig={onSaveConfig} />

      <div className="card" style={{ marginBottom: 16 }}>
        <h2 style={{ marginBottom: 4 }}>
          <Coins size={18} color="#f2ca74" />
          Отображение золота (Gold)
        </h2>
        <p className="muted" style={{ marginTop: 0, marginBottom: 12, fontSize: '0.84rem' }}>
          Управляет подсветкой и скрытием мелких кучек золота в PoE 2.
        </p>

        <div className="grid-2" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12, marginBottom: 12 }}>
          <label className="field">
            Режим отображения
            <select
              value={goldVisibility}
              onChange={(e) => {
                const val = e.target.value as RuleVisibility;
                setGoldVisibility(val);
                commitGoldPatch({ visibility: val }, true);
              }}
            >
              <option value="auto">Авто (скрывать меньше порога)</option>
              <option value="show">Показывать всё (мелочь тихо)</option>
              <option value="hide">Скрывать всё золото</option>
            </select>
          </label>

          <label className="field">
            Подсвечивать от (монет)
            <input
              type="number"
              min={1}
              max={10000}
              value={minGoldStack}
              onChange={(e) => {
                const val = Math.max(1, Number(e.target.value) || 1);
                setMinGoldStack(val);
                commitGoldPatch({ minStack: val });
              }}
            />
          </label>

          <label className="field">
            Стиль таблички золота
            <select
              value={goldPreset}
              onChange={(e) => handleSelectGoldPreset(e.target.value as 'gold' | 'white' | 'subtle')}
            >
              <option value="gold">Золотистый (жёлтая рамка)</option>
              <option value="white">Белая рамка (как классика)</option>
              <option value="subtle">Компактный полупрозрачный</option>
            </select>
          </label>
        </div>

        <div className="grid-4" style={{ gap: 12, marginBottom: 12 }}>
          <div className="loot-mini-slider">
            <div className="loot-mini-slider-head">
              <span>Размер шрифта</span>
              <strong className="tabular">{goldFontSize}</strong>
            </div>
            <input
              type="range"
              min={18}
              max={45}
              value={goldFontSize}
              onChange={(e) => {
                const val = Number(e.target.value);
                setGoldFontSize(val);
                commitGoldPatch({ fontSize: val });
              }}
            />
          </div>

          <div className="loot-mini-slider">
            <div className="loot-mini-slider-head">
              <span>Фон (видимость)</span>
              <strong className="tabular">{alphaPct(goldBgAlpha)} ({goldBgAlpha})</strong>
            </div>
            <input
              type="range"
              min={0}
              max={255}
              value={goldBgAlpha}
              onChange={(e) => {
                const val = Number(e.target.value);
                setGoldBgAlpha(val);
                commitGoldPatch({ bgAlpha: val });
              }}
            />
          </div>

          <div className="loot-mini-slider">
            <div className="loot-mini-slider-head">
              <span>Рамка (видимость)</span>
              <strong className="tabular">{alphaPct(goldBorderAlpha)} ({goldBorderAlpha})</strong>
            </div>
            <input
              type="range"
              min={0}
              max={255}
              value={goldBorderAlpha}
              onChange={(e) => {
                const val = Number(e.target.value);
                setGoldBorderAlpha(val);
                commitGoldPatch({ borderAlpha: val });
              }}
            />
          </div>

          <div className="loot-mini-slider">
            <div className="loot-mini-slider-head">
              <span>Текст (видимость)</span>
              <strong className="tabular">{alphaPct(goldTextAlpha)} ({goldTextAlpha})</strong>
            </div>
            <input
              type="range"
              min={0}
              max={255}
              value={goldTextAlpha}
              onChange={(e) => {
                const val = Number(e.target.value);
                setGoldTextAlpha(val);
                commitGoldPatch({ textAlpha: val });
              }}
            />
          </div>
        </div>

        <div className="alt-preview-strip">
          <span className="muted" style={{ fontSize: '0.76rem', marginRight: 4 }}>Превью:</span>
          <span
            className="alt-preview-label"
            style={{
              fontSize: previewPx(goldFontSize),
              color: rgbaStr(goldPreviewText[0], goldPreviewText[1], goldPreviewText[2], goldTextAlpha),
              borderColor: rgbaStr(goldPreviewBorder[0], goldPreviewBorder[1], goldPreviewBorder[2], goldBorderAlpha),
              backgroundColor: rgbaStr(goldPreviewBg[0], goldPreviewBg[1], goldPreviewBg[2], goldBgAlpha)
            }}
          >
            {Math.max(1, minGoldStack)} Gold
          </span>
          {hasSpecialGoldOverride && (
            <span className="muted" style={{ fontSize: '0.75rem', marginLeft: 'auto' }}>
              Для части групп задан отдельный стиль в «Особые стили → Золото».
            </span>
          )}
        </div>

        <div className="row-actions" style={{ gap: 6, flexWrap: 'wrap' }}>
          <span className="muted" style={{ fontSize: '0.78rem' }}>Быстрый порог:</span>
          {[1, 100, 200, 500, 1000, 2000].map((v) => (
            <button
              key={v}
              type="button"
              className={`btn sm ${minGoldStack === v ? 'primary' : ''}`}
              onClick={() => {
                setMinGoldStack(v);
                commitGoldPatch({ minStack: v }, true);
              }}
            >
              {v}+
            </button>
          ))}
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 4 }}>
          <h2 style={{ margin: 0 }}>
            <EyeOff size={18} color="#94a3b8" />
            Скрытые предметы (при нажатии ALT)
          </h2>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={hiddenEnabled}
              onChange={(e) => commitHiddenPatch({ enabled: e.target.checked }, true)}
            />
            Включить свой размер и прозрачность
          </label>
        </div>
        <p className="muted" style={{ marginTop: 0, marginBottom: 12, fontSize: '0.84rem' }}>
          Когда на земле много мусора и вы нажимаете <strong>ALT</strong>, скрытые предметы остаются видны.
          Уменьшите шрифт (до 18) и сделайте рамки/фон прозрачными, чтобы они не перекрывали весь экран.
        </p>

        <div className="grid-4" style={{ gap: 12, marginBottom: 12, opacity: hiddenEnabled ? 1 : 0.55 }}>
          <div className="loot-mini-slider">
            <div className="loot-mini-slider-head">
              <span>Размер шрифта</span>
              <strong className="tabular">{hiddenFontSize}</strong>
            </div>
            <input
              type="range"
              min={18}
              max={45}
              disabled={!hiddenEnabled}
              value={hiddenFontSize}
              onChange={(e) => commitHiddenPatch({ fontSize: Number(e.target.value) })}
            />
          </div>

          <div className="loot-mini-slider">
            <div className="loot-mini-slider-head">
              <span>Фон (видимость)</span>
              <strong className="tabular">{alphaPct(hiddenBgOpacity)} ({hiddenBgOpacity})</strong>
            </div>
            <input
              type="range"
              min={0}
              max={255}
              disabled={!hiddenEnabled}
              value={hiddenBgOpacity}
              onChange={(e) => commitHiddenPatch({ backgroundOpacity: Number(e.target.value) })}
            />
          </div>

          <div className="loot-mini-slider">
            <div className="loot-mini-slider-head">
              <span>Рамка (видимость)</span>
              <strong className="tabular">{alphaPct(hiddenBorderOpacity)} ({hiddenBorderOpacity})</strong>
            </div>
            <input
              type="range"
              min={0}
              max={255}
              disabled={!hiddenEnabled}
              value={hiddenBorderOpacity}
              onChange={(e) => commitHiddenPatch({ borderOpacity: Number(e.target.value) })}
            />
          </div>

          <div className="loot-mini-slider">
            <div className="loot-mini-slider-head">
              <span>Текст (видимость)</span>
              <strong className="tabular">
                {hiddenKeepNativeText ? 'родной' : `${alphaPct(hiddenTextOpacity)} (${hiddenTextOpacity})`}
              </strong>
            </div>
            <input
              type="range"
              min={0}
              max={255}
              disabled={!hiddenEnabled || hiddenKeepNativeText}
              value={hiddenTextOpacity}
              onChange={(e) => commitHiddenPatch({ textOpacity: Number(e.target.value) })}
            />
          </div>
        </div>

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            fontSize: '0.82rem',
            marginBottom: 10,
            cursor: hiddenEnabled ? 'pointer' : 'default',
            opacity: hiddenEnabled ? 1 : 0.55
          }}
        >
          <input
            type="checkbox"
            disabled={!hiddenEnabled}
            checked={hiddenKeepNativeText}
            onChange={(e) => commitHiddenPatch({ keepNativeTextColor: e.target.checked }, true)}
          />
          Сохранять родной цвет редкости текста (белый/синий/жёлтый, без SetTextColor)
        </label>

        <div className="alt-preview-strip">
          <span className="muted" style={{ fontSize: '0.76rem', marginRight: 4 }}>Превью ALT:</span>
          {[
            { name: 'Iron Hat', native: [210, 210, 210] as const },
            { name: 'Sapphire Ring', native: [136, 175, 255] as const },
            { name: 'Strife Pick', native: [255, 240, 100] as const }
          ].map((sample) => (
            <span
              key={sample.name}
              className="alt-preview-label"
              style={
                hiddenEnabled
                  ? {
                      fontSize: previewPx(hiddenFontSize),
                      color: hiddenKeepNativeText
                        ? `rgba(${sample.native[0]}, ${sample.native[1]}, ${sample.native[2]}, 1)`
                        : rgbaStr(185, 185, 195, hiddenTextOpacity),
                      borderColor: rgbaStr(60, 60, 70, hiddenBorderOpacity),
                      backgroundColor: rgbaStr(12, 12, 14, hiddenBgOpacity)
                    }
                  : {
                      fontSize: previewPx(32),
                      color: `rgba(${sample.native[0]}, ${sample.native[1]}, ${sample.native[2]}, 1)`,
                      borderColor: 'rgba(130, 130, 130, 0.7)',
                      backgroundColor: 'rgba(0, 0, 0, 0.85)'
                    }
              }
            >
              {sample.name}
            </span>
          ))}
        </div>

        <div className="row-actions" style={{ gap: 6, flexWrap: 'wrap' }}>
          <span className="muted" style={{ fontSize: '0.78rem' }}>Пресеты:</span>
          <button
            type="button"
            className="btn sm"
            disabled={busy}
            onClick={() =>
              commitHiddenPatch(
                {
                  enabled: true,
                  fontSize: 18,
                  keepNativeTextColor: false,
                  textOpacity: 155,
                  borderOpacity: 0,
                  backgroundOpacity: 60
                },
                true
              )
            }
          >
            Минимум (18, без рамок)
          </button>
          <button
            type="button"
            className="btn sm"
            disabled={busy}
            onClick={() =>
              commitHiddenPatch(
                {
                  enabled: true,
                  fontSize: 18,
                  keepNativeTextColor: true,
                  borderOpacity: 0,
                  backgroundOpacity: 75
                },
                true
              )
            }
          >
            Родные цвета (18)
          </button>
          <button
            type="button"
            className="btn sm"
            disabled={busy}
            onClick={() =>
              commitHiddenPatch(
                {
                  enabled: true,
                  fontSize: 18,
                  keepNativeTextColor: false,
                  textOpacity: 95,
                  borderOpacity: 0,
                  backgroundOpacity: 20
                },
                true
              )
            }
          >
            Почти прозрачно
          </button>
          <button
            type="button"
            className="btn sm"
            disabled={busy}
            onClick={() => commitHiddenPatch({ enabled: false }, true)}
          >
            Стандарт PoE 2
          </button>
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginBottom: 4 }}>
          <FileJson size={18} color="#e0ad48" />
          Резервная копия настроек (.json)
        </h2>
        <p className="muted" style={{ marginTop: 0, marginBottom: 14 }}>
          Сохраняет правила, тиры, пороги цен, цвета, пресеты стилей, списки баз и все пины в один файл.
          Удобно для переноса при смене браузера или компьютера. Локальные пути и <code>POESESSID</code> не передаются.
        </p>
        <div className="row-actions">
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => void onExportSettings()}
          >
            <Download size={15} />
            Экспортировать (.json)
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={busy}
            onClick={onOpenImportModal}
          >
            <Upload size={15} />
            Импортировать (.json)
          </button>
        </div>
      </div>
    </div>
  );
};
