import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Crown, Layers, Package, RefreshCw, Save, ShieldCheck, SlidersHorizontal, Sparkles, TrendingUp } from 'lucide-react';
import { ChanceBasesTab } from './components/ChanceBasesTab';
import { DashboardTab } from './components/DashboardTab';
import { ItemsTierTab } from './components/ItemsTierTab';
import { ModsTierTab } from './components/ModsTierTab';
import { SaveFilterModal, type SaveFilterModalMode } from './components/SaveFilterModal';
import { ScoutMarketTab } from './components/ScoutMarketTab';
import { SettingsShareModal } from './components/SettingsShareModal';
import { TierListTab } from './components/TierListTab';
import { UniquesTierTab } from './components/UniquesTierTab';
import {
  DEFAULT_POE2_PATH_DISPLAY,
  clearSavedDirectoryHandle,
  ensureDirectoryPermission,
  getSavedDirectoryHandle,
  hasFileSystemAccess,
  hasLocalAutoSavePermission,
  pickAndResolvePoe2Folder,
  saveDirectoryHandle,
  setLocalAutoSavePermission,
  writeFilterFileToHandle
} from './services/filterSave';
import { runtime } from './services/runtime';
import type {
  FilterDirectoryInfo,
  ItemLanguage,
  ItemOverrideRule,
  PublicAppConfig,
  SettingsImportMode,
  SnapshotSummary,
  StrictnessPreset,
  StylePreset,
  FilterResultSummary
} from './types';

type TabKey = 'dashboard' | 'market' | 'tier-list' | 'uniques' | 'chance-bases' | 'items' | 'mods';

export const App: React.FC = () => {
  const [tab, setTab] = useState<TabKey>(window.location.hash === '#settings' ? 'dashboard' : 'tier-list');
  const itemLang: ItemLanguage = 'en';
  const [config, setConfig] = useState<PublicAppConfig | null>(null);
  const [leagues, setLeagues] = useState<string[]>([]);
  const [snapshotSummary, setSnapshotSummary] = useState<SnapshotSummary | null>(null);
  const [lastFilterResult, setLastFilterResult] = useState<FilterResultSummary | null>(null);
  const [watcherRunning, setWatcherRunning] = useState(false);
  const [nextAutoSyncAt, setNextAutoSyncAt] = useState<string | null>(null);
  const [lastAutoSyncError, setLastAutoSyncError] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [marketRefreshToken, setMarketRefreshToken] = useState(0);
  const [uiReloadKey, setUiReloadKey] = useState(0);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [filterDirInfo, setFilterDirInfo] = useState<FilterDirectoryInfo | null>(null);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saveModalMode, setSaveModalMode] = useState<SaveFilterModalMode>('request-permission');
  const [saveModalError, setSaveModalError] = useState<string | null>(null);
  const [hasPendingChanges, setHasPendingChanges] = useState(false);

  const loadState = useCallback(async () => {
    try {
      const data = await runtime.getState();
      setConfig(data.config);
      setWatcherRunning(Boolean(data.watcherRunning));
      setNextAutoSyncAt(data.nextAutoSyncAt ?? null);
      setLastAutoSyncError(data.lastAutoSyncError ?? null);
      setFilterDirInfo(data.filterDirectoryInfo ?? null);
      setSnapshotSummary(data.snapshotSummary ?? null);
      setLastFilterResult(data.lastFilterResult ?? null);
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : String(err)
      });
    }
  }, []);

  useEffect(() => {
    void loadState();
    void runtime
      .getLeagues()
      .then((list) => setLeagues(list))
      .catch(() => {});
  }, [loadState]);

  useEffect(() => {
    if (runtime.isStatic) return;
    const events = new EventSource('/api/events');
    events.addEventListener('connected', () => setSseConnected(true));
    events.addEventListener('market-synced', (ev) => {
      const data = JSON.parse((ev as MessageEvent).data);
      setSnapshotSummary({
        league: data.league,
        updatedAt: data.updatedAt,
        rates: data.rates,
        itemCount: data.itemCount,
        sourcesStatus: data.sourcesStatus
      });
      if (data.filterResult) setLastFilterResult(data.filterResult);
      if (data.nextAutoSyncAt !== undefined) setNextAutoSyncAt(data.nextAutoSyncAt);
      setLastAutoSyncError(null);
      setMarketRefreshToken((n) => n + 1);
    });
    events.addEventListener('filter-generated', (ev) => {
      const data = JSON.parse((ev as MessageEvent).data);
      if (data) setLastFilterResult(data);
    });
    events.addEventListener('sync-error', (ev) => {
      const data = JSON.parse((ev as MessageEvent).data);
      setLastAutoSyncError(data.message ?? 'Ошибка автообновления');
    });
    events.onerror = () => setSseConnected(false);

    return () => events.close();
  }, []);

  const handleSyncAll = async () => {
    setBusy(true);
    setBanner(null);
    try {
      const data = await runtime.syncMarket({ downloadFilter: false });
      setSnapshotSummary(data.snapshotSummary ?? null);
      setLastFilterResult(data.filterResult ?? null);
      setMarketRefreshToken((n) => n + 1);
      setBanner({
        kind: 'info',
        text: runtime.isStatic
          ? `Рынок обновлён (${data.snapshotSummary?.itemCount ?? 0} предметов). Чтобы сохранить изменения в игру, нажмите «Скачать .filter».`
          : `Рынок синхронизирован (${data.snapshotSummary?.itemCount ?? 0} предметов) и .filter обновлён!`
      });
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveConfig = async (
    patch: Record<string, unknown>,
    options?: { silent?: boolean }
  ) => {
    const silent = Boolean(options?.silent);
    if (!silent) setBusy(true);
    try {
      const data = await runtime.saveConfig(patch);
      setConfig(data.config);
      setWatcherRunning(Boolean(data.watcherRunning));
      setHasPendingChanges(true);
      if (!silent) {
        await loadState();
        setBanner(null);
      }
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      if (!silent) setBusy(false);
    }
  };

  const handleApplyPreset = async (strictness: StrictnessPreset) => {
    setBusy(true);
    try {
      const data = await runtime.applyPreset(strictness);
      if (data.config) setConfig(data.config);
      setHasPendingChanges(true);
      setBanner(null);
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleApplyDefaultHighlights = async () => {
    setBusy(true);
    setBanner(null);
    try {
      const data = await runtime.applyDefaultHighlights();
      if (data.config) setConfig(data.config);
      if (data.filterResult) setLastFilterResult(data.filterResult);
      setMarketRefreshToken((n) => n + 1);
      setBanner({
        kind: 'info',
        text: data.filterResult
          ? `Применена классическая подсветка (валюта, уники и базы Normal/Magic/Rare). (${data.filterResult.stats.blockCount} блоков).`
          : 'Применена классическая подсветка (валюта, уники и базы Normal/Magic/Rare).'
      });
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateFilter = async () => {
    setBusy(true);
    setBanner(null);
    try {
      const data = await runtime.generateFilter({ download: runtime.isStatic });
      setLastFilterResult(data.filterResult);
      setHasPendingChanges(false);
      const savedPath = data.filterResult.writtenPaths[data.filterResult.writtenPaths.length - 1] ?? 'PoE2MarketSync.filter';
      setBanner({
        kind: 'info',
        text: runtime.isStatic
          ? `Файл ${savedPath} скачан (${data.filterResult.stats.blockCount} блоков). Положите его в Documents\\My Games\\Path of Exile 2 и нажмите Reload в игре.`
          : `Файл сохранён: ${savedPath} (${data.filterResult.stats.blockCount} блоков). Нажми Reload в PoE 2.`
      });
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const writeToBrowserHandle = async (handle: FileSystemDirectoryHandle, folderLabel?: string) => {
    const data = await runtime.generateFilter({ download: false });
    const filename = data.filterResult.writtenPaths[0] || 'PoE2MarketSync.filter';
    const text = data.filterText ?? '';
    await writeFilterFileToHandle(handle, filename, text, config?.filter.filterName || filename);
    setLastFilterResult(data.filterResult);
    setHasPendingChanges(false);
    const label = folderLabel || handle.name;
    setBanner({
      kind: 'info',
      text: `Файл «${filename}» сохранён в папку «${label}» (${data.filterResult.stats.blockCount} блоков). Нажмите Reload в PoE 2.`
    });
  };

  const runServerSaveFilter = async (targetDir?: string) => {
    if (targetDir && config && config.filter.outputDirectory !== targetDir) {
      const savedCfg = await runtime.saveConfig({
        filter: {
          ...config.filter,
          outputDirectory: targetDir
        }
      });
      setConfig(savedCfg.config);
    }
    const data = await runtime.generateFilter({ download: false });
    setLastFilterResult(data.filterResult);
    setHasPendingChanges(false);
    await loadState();
    const written = data.filterResult.writtenPaths;
    const savedPath = written[written.length - 1] ?? 'PoE2MarketSync.filter';
    setBanner({
      kind: 'info',
      text: `Файл фильтра сохранён: ${savedPath} (${data.filterResult.stats.blockCount} блоков). Нажмите Reload в PoE 2.`
    });
  };

  const handleSaveFilterClick = async () => {
    setSaveModalError(null);
    if (runtime.isStatic) {
      if (!hasFileSystemAccess()) {
        setSaveModalMode('request-permission');
        setSaveModalOpen(true);
        return;
      }
      setBusy(true);
      setBanner(null);
      try {
        const savedHandle = await getSavedDirectoryHandle();
        if (!savedHandle) {
          setSaveModalMode('request-permission');
          setSaveModalOpen(true);
          return;
        }
        const permitted = await ensureDirectoryPermission(savedHandle, true);
        if (!permitted) {
          setSaveModalError('Браузер не получил разрешение на запись в выбранную папку.');
          setSaveModalMode('request-permission');
          setSaveModalOpen(true);
          return;
        }
        try {
          await writeToBrowserHandle(savedHandle);
        } catch {
          await clearSavedDirectoryHandle();
          setSaveModalError('Ранее выбранная папка недоступна или была удалена.');
          setSaveModalMode('missing-folder');
          setSaveModalOpen(true);
        }
      } catch (err) {
        setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
      } finally {
        setBusy(false);
      }
      return;
    }

    // Local server mode
    setBusy(true);
    setBanner(null);
    try {
      const state = await runtime.getState();
      const info = state.filterDirectoryInfo ?? null;
      setFilterDirInfo(info);
      setConfig(state.config);
      const hasDefault = Boolean(info?.defaultDirExists);
      const hasConfigured = Boolean(info?.outputDirectoryExists);
      const permitted = hasLocalAutoSavePermission();

      if (permitted && (hasConfigured || hasDefault)) {
        const target = hasConfigured ? info!.outputDirectory : info!.defaultDir;
        await runServerSaveFilter(target);
        return;
      }

      if (!hasDefault && !hasConfigured) {
        setSaveModalMode('missing-folder');
        setSaveModalOpen(true);
        return;
      }

      setSaveModalMode('request-permission');
      setSaveModalOpen(true);
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleAllowAndSaveFilter = async () => {
    setBusy(true);
    setSaveModalError(null);
    setBanner(null);
    try {
      if (runtime.isStatic) {
        const result = await pickAndResolvePoe2Folder(true);
        if (result.status === 'cancelled') return;
        if (result.status === 'unsupported') {
          setSaveModalError('Браузер не поддерживает выбор папки. Используйте кнопку «Скачать файл».');
          return;
        }
        if (result.status === 'missing_poe2_folder') {
          setSaveModalMode('missing-folder');
          return;
        }
        await saveDirectoryHandle(result.handle);
        await writeToBrowserHandle(result.handle, result.folderLabel);
        setSaveModalOpen(false);
        return;
      }

      if (filterDirInfo && !filterDirInfo.defaultDirExists && !filterDirInfo.outputDirectoryExists) {
        setSaveModalMode('missing-folder');
        return;
      }

      setLocalAutoSavePermission(true);
      const preferredDir = filterDirInfo?.defaultDirExists
        ? filterDirInfo.defaultDir
        : filterDirInfo?.outputDirectory;
      await runServerSaveFilter(preferredDir);
      setSaveModalOpen(false);
    } catch (err) {
      setSaveModalError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePickOtherFilterFolder = async () => {
    setBusy(true);
    setSaveModalError(null);
    setBanner(null);
    try {
      const result = await pickAndResolvePoe2Folder(false);
      if (result.status === 'cancelled') return;
      if (result.status === 'unsupported' || result.status === 'missing_poe2_folder') {
        setSaveModalError('Не удалось выбрать папку через браузер.');
        return;
      }
      await saveDirectoryHandle(result.handle);
      if (runtime.isStatic) {
        await writeToBrowserHandle(result.handle, result.folderLabel);
      } else {
        const preview = await runtime.previewFilter();
        const rawSafeName = (config?.filter.filterName.replace(/[^a-z0-9_ -]/gi, '').trim() || 'PoE2MarketSync')
          .replace(/\.filter$/i, '')
          .replace(/_\d{4}-\d{2}-\d{2}(?:_\d{2}-\d{2})?$/, '');
        const d = new Date();
        const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}-${String(d.getMinutes()).padStart(2, '0')}`;
        const filename = config?.filter.appendDateTime === true ? `${rawSafeName}_${stamp}.filter` : `${rawSafeName}.filter`;
        await writeFilterFileToHandle(result.handle, filename, preview.filterText, rawSafeName);
        setBanner({
          kind: 'info',
          text: `Файл «${filename}» сохранён в папку «${result.folderLabel}» (${preview.stats.blockCount} блоков). Нажмите Reload в PoE 2.`
        });
      }
      setSaveModalOpen(false);
    } catch (err) {
      setSaveModalError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCustomFilterPath = async (dir: string) => {
    setBusy(true);
    setSaveModalError(null);
    setBanner(null);
    try {
      setLocalAutoSavePermission(true);
      await runServerSaveFilter(dir);
      setSaveModalOpen(false);
    } catch (err) {
      setSaveModalError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleFallbackDownloadFilter = async () => {
    setBusy(true);
    setBanner(null);
    try {
      const data = await runtime.generateFilter({ download: true });
      setLastFilterResult(data.filterResult);
      setHasPendingChanges(false);
      const fileLabel = data.filterResult.writtenPaths[0] ?? 'PoE2MarketSync.filter';
      setBanner({
        kind: 'info',
        text: `Файл «${fileLabel}» скачан (${data.filterResult.stats.blockCount} блоков). Положите его в ${DEFAULT_POE2_PATH_DISPLAY} и нажмите Reload в PoE 2.`
      });
      setSaveModalOpen(false);
    } catch (err) {
      setSaveModalError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveItemRule = async (
    rule: ItemOverrideRule,
    remove = false,
    applyNow = false
  ) => {
    setBusy(true);
    setBanner(null);
    try {
      const data = await runtime.saveItemRule(rule, remove, applyNow);
      setConfig(data.config);
      if (data.filterResult) {
        setLastFilterResult(data.filterResult);
        setHasPendingChanges(false);
        setBanner({
          kind: 'info',
          text: runtime.isStatic
            ? `Правило для "${rule.name}" сохранено в браузере.`
            : `Правило для "${rule.name}" сохранено и записано в .filter.`
        });
      } else {
        setHasPendingChanges(true);
      }
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  if (!config) {
    return <div className="app-shell">Загрузка PoE 2 Market Filter...</div>;
  }

  const handleSavePresets = async (nextPresets: StylePreset[]) => {
    if (!config) return;
    await handleSaveConfig({
      filter: {
        ...config.filter,
        stylePresets: nextPresets
      }
    });
  };

  const handleExportSettings = async () => {
    setBusy(true);
    setBanner(null);
    try {
      const filename = await runtime.exportSettings();
      setBanner({
        kind: 'info',
        text: `Файл настроек скачан: ${filename}. Его можно загрузить в другом браузере или на другом компьютере.`
      });
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleImportSettings = async (
    data: unknown,
    mode: SettingsImportMode,
    applyLeague: boolean
  ) => {
    setBusy(true);
    setBanner(null);
    try {
      const payload = await runtime.importSettings(data, mode, applyLeague);
      setConfig(payload.config);
      if (payload.filterResult) {
        setLastFilterResult(payload.filterResult);
      }
      if (payload.uiStateApplied) {
        setUiReloadKey((k) => k + 1);
      }
      setMarketRefreshToken((n) => n + 1);
      await loadState();
      const modeLabel = mode === 'merge' ? 'объединены' : 'применены';
      const filterNote = payload.filterResult
        ? runtime.isStatic
          ? ` Готово блоков: ${payload.filterResult.stats.blockCount}. Нажмите «Скачать .filter», чтобы сохранить файл для игры.`
          : ` .filter обновлён (${payload.filterResult.stats.blockCount} блоков).`
        : ' Нажми «Обновить цены», чтобы загрузить цены и собрать .filter.';
      setBanner({
        kind: 'info',
        text: `Настройки успешно ${modeLabel}!${filterNote}`
      });
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
      throw err;
    } finally {
      setBusy(false);
    }
  };

  const activeOverridesCount =
    Object.keys(config.filter.itemRules ?? {}).length +
    Object.keys(config.filter.groupRules ?? {}).length;

  const TAB_LABELS: Record<TabKey, string> = {
    dashboard: 'Настройки',
    market: 'Рынок',
    'tier-list': 'Currency',
    uniques: 'Uniques',
    'chance-bases': 'Chance Bases',
    items: 'Items',
    mods: 'Mods'
  };

  return (
    <div className="app-shell">
      <div className="sticky-top-stack">
        <header className="scout-navbar">
        <div className="scout-nav-left">
          <div className="scout-brand" onClick={() => setTab('tier-list')} role="button" tabIndex={0}>
            <div className="scout-brand-icon">
              <ShieldCheck size={17} color="#f0c45e" />
            </div>
            <strong>PoE2 Filter</strong>
          </div>
          <span className="scout-crumb-sep">/</span>
          <span className="scout-crumb-active">{TAB_LABELS[tab]}</span>
          <select
            className="scout-league-select"
            value={config.league}
            onChange={(e) => void handleSaveConfig({ league: e.target.value })}
            title="Лига Path of Exile 2"
          >
            {(leagues.length > 0 ? leagues : [config.league]).map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          {snapshotSummary && (
            <span className="scout-rate-pill tabular">
              1 Div = {snapshotSummary.rates.divineInExalted.toFixed(0)} Ex
            </span>
          )}
        </div>

        <nav className="scout-nav-right">
          <button
            className={`scout-nav-btn ${tab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setTab('dashboard')}
          >
            Настройки
          </button>
          <button
            className={`scout-nav-btn ${tab === 'market' ? 'active' : ''}`}
            onClick={() => setTab('market')}
          >
            <TrendingUp size={13} />
            Рынок
          </button>
          <button
            className={`scout-nav-btn ${tab === 'tier-list' ? 'active' : ''}`}
            onClick={() => setTab('tier-list')}
          >
            <Layers size={13} />
            Currency
            {activeOverridesCount > 0 && <span className="scout-nav-count tabular">{activeOverridesCount}</span>}
          </button>
          <button
            className={`scout-nav-btn ${tab === 'uniques' ? 'active' : ''}`}
            onClick={() => setTab('uniques')}
          >
            <Crown size={13} />
            Uniques
          </button>
          <button
            className={`scout-nav-btn ${tab === 'chance-bases' ? 'active' : ''}`}
            onClick={() => setTab('chance-bases')}
          >
            <Sparkles size={13} />
            Chance Bases
          </button>
          <button
            className={`scout-nav-btn ${tab === 'items' ? 'active' : ''}`}
            onClick={() => setTab('items')}
          >
            <Package size={13} />
            Items
          </button>
          <button
            className={`scout-nav-btn ${tab === 'mods' ? 'active' : ''}`}
            onClick={() => setTab('mods')}
          >
            <SlidersHorizontal size={13} />
            Mods
          </button>

          {!runtime.isStatic && (
            <span
              className={`scout-status-dot ${watcherRunning && sseConnected ? 'ok' : 'warn'}`}
              title={watcherRunning ? 'Ctrl+C Буфер активен' : 'Буфер выключен'}
            >
              <Activity size={13} />
            </span>
          )}

          <button
            className="btn sm scout-icon-btn"
            disabled={busy}
            onClick={() => void handleSyncAll()}
            title={busy ? 'Синхронизация...' : 'Обновить цены'}
            aria-label={busy ? 'Синхронизация...' : 'Обновить цены'}
          >
            <RefreshCw size={14} className={busy ? 'spin' : ''} />
          </button>

          <button
            className={`btn primary sm ${hasPendingChanges ? 'has-pending-save' : ''}`}
            disabled={busy}
            onClick={() => void handleSaveFilterClick()}
            title={hasPendingChanges ? 'Есть несохранённые изменения — нажмите, чтобы обновить .filter' : 'Сохранить файл .filter'}
          >
            <Save size={13} />
            Сохранить фильтр
            {hasPendingChanges && <span className="pending-save-dot" aria-hidden="true" />}
          </button>
        </nav>
      </header>

      {hasPendingChanges && (
        <div className="sticky-unsaved-bar" role="status">
          <span className="sticky-unsaved-text">
            Есть несохранённые изменения — нажмите «Сохранить фильтр», чтобы обновить файл для игры.
          </span>
          <button
            type="button"
            className="btn primary sm"
            disabled={busy}
            onClick={() => void handleSaveFilterClick()}
          >
            <Save size={13} />
            Сохранить фильтр
          </button>
        </div>
      )}

      {banner && (
        <div className={`sticky-banner alert ${banner.kind}`}>
          <span>{banner.text}</span>
          <button
            type="button"
            className="sticky-banner-close"
            onClick={() => setBanner(null)}
            aria-label="Закрыть уведомление"
          >
            ×
          </button>
        </div>
      )}
      </div>

      <main className="scout-main">

      {tab === 'dashboard' && (
        <DashboardTab
          config={config}
          snapshotSummary={snapshotSummary}
          lastFilterResult={lastFilterResult}
          watcherRunning={watcherRunning}
          nextAutoSyncAt={nextAutoSyncAt}
          lastAutoSyncError={lastAutoSyncError}
          busy={busy}
          isStaticMode={runtime.isStatic}
          onSyncAll={handleSyncAll}
          onGenerateFilter={handleSaveFilterClick}
          onSaveConfig={handleSaveConfig}
          onOpenFilterTab={() => setTab('tier-list')}
          onExportSettings={handleExportSettings}
          onOpenImportModal={() => setShareModalOpen(true)}
        />
      )}

      {tab === 'market' && (
        <ScoutMarketTab
          league={config.league}
          refreshToken={marketRefreshToken}
        />
      )}

      {tab === 'tier-list' && (
        <TierListTab
          key={`tiers-${uiReloadKey}`}
          league={config.league}
          config={config}
          itemLang={itemLang}
          rates={snapshotSummary?.rates ?? null}
          refreshToken={marketRefreshToken}
          busy={busy}
          onSaveConfig={handleSaveConfig}
          onApplyPreset={handleApplyPreset}
          onApplyDefaultHighlights={handleApplyDefaultHighlights}
          onSaveItemRule={handleSaveItemRule}
          onSavePresets={handleSavePresets}
          onGenerateFilter={handleSaveFilterClick}
          onExportSettings={handleExportSettings}
          onOpenImportModal={() => setShareModalOpen(true)}
        />
      )}

      {tab === 'uniques' && (
        <UniquesTierTab
          key={`uniques-${uiReloadKey}`}
          league={config.league}
          config={config}
          rates={snapshotSummary?.rates ?? null}
          refreshToken={marketRefreshToken}
          busy={busy}
          onSaveConfig={handleSaveConfig}
          onApplyPreset={handleApplyPreset}
          onSavePresets={handleSavePresets}
          onGenerateFilter={handleSaveFilterClick}
        />
      )}

      {tab === 'chance-bases' && (
        <ChanceBasesTab
          key={`chance-${uiReloadKey}`}
          league={config.league}
          config={config}
          refreshToken={marketRefreshToken}
          busy={busy}
          onSaveConfig={handleSaveConfig}
          onSavePresets={handleSavePresets}
          onGenerateFilter={handleSaveFilterClick}
        />
      )}

      {tab === 'items' && (
        <ItemsTierTab
          key={`items-${uiReloadKey}`}
          config={config}
          busy={busy}
          onSaveConfig={handleSaveConfig}
          onSavePresets={handleSavePresets}
          onGenerateFilter={handleSaveFilterClick}
        />
      )}

      {tab === 'mods' && <ModsTierTab key={`mods-${uiReloadKey}`} />}
      </main>

      <SettingsShareModal
        open={shareModalOpen}
        currentLeague={config.league}
        busy={busy}
        onClose={() => setShareModalOpen(false)}
        onExport={handleExportSettings}
        onApplyImport={handleImportSettings}
      />

      <SaveFilterModal
        open={saveModalOpen}
        mode={saveModalMode}
        isStaticMode={runtime.isStatic}
        supportsFsAccess={hasFileSystemAccess()}
        defaultPath={filterDirInfo?.defaultDir || DEFAULT_POE2_PATH_DISPLAY}
        customPath={filterDirInfo?.outputDirectory || config.filter.outputDirectory}
        errorText={saveModalError}
        busy={busy}
        onClose={() => setSaveModalOpen(false)}
        onAllowAndSave={handleAllowAndSaveFilter}
        onPickOtherFolder={handlePickOtherFilterFolder}
        onSaveCustomPath={handleSaveCustomFilterPath}
        onFallbackDownload={handleFallbackDownloadFilter}
      />
    </div>
  );
};
