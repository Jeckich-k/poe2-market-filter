import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Crown, Layers, Package, RefreshCw, ShieldCheck, SlidersHorizontal, Sparkles, TrendingUp } from 'lucide-react';
import { ChanceBasesTab } from './components/ChanceBasesTab';
import { DashboardTab } from './components/DashboardTab';
import { ItemsTierTab } from './components/ItemsTierTab';
import { ModsTierTab } from './components/ModsTierTab';
import { ScoutMarketTab } from './components/ScoutMarketTab';
import { SettingsShareModal } from './components/SettingsShareModal';
import { TierListTab } from './components/TierListTab';
import { UniquesTierTab } from './components/UniquesTierTab';
import type {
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
  const [shareModalOpen, setShareModalOpen] = useState(false);

  const loadState = useCallback(async () => {
    const res = await fetch('/api/state');
    const data = await res.json();
    setConfig(data.config);
    setWatcherRunning(Boolean(data.watcherRunning));
    setNextAutoSyncAt(data.nextAutoSyncAt ?? null);
    setLastAutoSyncError(data.lastAutoSyncError ?? null);
    setSnapshotSummary(data.snapshotSummary ?? null);
    setLastFilterResult(data.lastFilterResult ?? null);
  }, []);

  useEffect(() => {
    void loadState();
    void fetch('/api/leagues')
      .then((r) => r.json())
      .then((d) => setLeagues(d.leagues ?? []))
      .catch(() => {});
  }, [loadState]);

  useEffect(() => {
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
      const res = await fetch('/api/market/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceRefresh: true, generateFilter: true })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sync failed');
      setSnapshotSummary(data.snapshotSummary ?? null);
      setLastFilterResult(data.filterResult ?? null);
      setMarketRefreshToken((n) => n + 1);
      setBanner({
        kind: 'info',
        text: `Рынок синхронизирован (${data.snapshotSummary?.itemCount ?? 0} предметов) и .filter обновлён!`
      });
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveConfig = async (patch: Record<string, unknown>) => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update config');
      setConfig(data.config);
      setWatcherRunning(Boolean(data.watcherRunning));
      await loadState();
      setBanner({ kind: 'info', text: 'Настройки сохранены.' });
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleApplyPreset = async (strictness: StrictnessPreset) => {
    setBusy(true);
    try {
      const res = await fetch('/api/config/preset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ strictness })
      });
      const data = await res.json();
      if (data.config) setConfig(data.config);
      setBanner({ kind: 'info', text: `Применён пресет строгости: ${strictness}` });
    } finally {
      setBusy(false);
    }
  };

  const handleApplyDefaultHighlights = async () => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch('/api/config/default-highlights', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Не удалось применить дефолтную подсветку');
      if (data.config) setConfig(data.config);
      if (data.filterResult) setLastFilterResult(data.filterResult);
      setMarketRefreshToken((n) => n + 1);
      setBanner({
        kind: 'info',
        text: data.filterResult
          ? `Применена классическая подсветка (валюта, уники и базы Normal/Magic/Rare). .filter обновлён (${data.filterResult.stats.blockCount} блоков).`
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
      const res = await fetch('/api/filter/generate', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Filter generation failed');
      setLastFilterResult(data.filterResult);
      setBanner({
        kind: 'info',
        text: `.filter обновлён (${data.filterResult.stats.blockCount} блоков). Нажми Reload в PoE 2.`
      });
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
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
      const res = await fetch('/api/filter/item-rule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rule, remove, applyNow })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save item rule');
      setConfig(data.config);
      if (data.filterResult) {
        setLastFilterResult(data.filterResult);
        setBanner({
          kind: 'info',
          text: `Правило для "${rule.name}" сохранено и записано в .filter.`
        });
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
      const res = await fetch('/api/config/export');
      if (!res.ok) throw new Error('Не удалось экспортировать настройки');
      const disposition = res.headers.get('Content-Disposition') ?? '';
      const match = /filename="([^"]+)"/.exec(disposition);
      const filename = match?.[1] || 'poe2-filter-settings.json';
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setBanner({
        kind: 'info',
        text: `Файл настроек скачан: ${filename}. Его можно отправить другому человеку.`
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
      const res = await fetch('/api/config/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data, mode, applyLeague })
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Не удалось импортировать настройки');
      setConfig(payload.config);
      if (payload.filterResult) {
        setLastFilterResult(payload.filterResult);
      }
      setMarketRefreshToken((n) => n + 1);
      await loadState();
      const modeLabel = mode === 'merge' ? 'объединены' : 'применены';
      const filterNote = payload.filterResult
        ? ` .filter обновлён (${payload.filterResult.stats.blockCount} блоков).`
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

          <span
            className={`scout-status-dot ${watcherRunning && sseConnected ? 'ok' : 'warn'}`}
            title={watcherRunning ? 'Ctrl+C Буфер активен' : 'Буфер выключен'}
          >
            <Activity size={13} />
          </span>

          <button className="btn primary sm" disabled={busy} onClick={() => void handleSyncAll()}>
            <RefreshCw size={13} className={busy ? 'spin' : ''} />
            {busy ? 'Синхронизация...' : 'Обновить цены'}
          </button>
        </nav>
      </header>

      <main className="scout-main">
      {banner && <div className={`alert ${banner.kind}`}>{banner.text}</div>}

      {tab === 'dashboard' && (
        <DashboardTab
          config={config}
          snapshotSummary={snapshotSummary}
          lastFilterResult={lastFilterResult}
          watcherRunning={watcherRunning}
          nextAutoSyncAt={nextAutoSyncAt}
          lastAutoSyncError={lastAutoSyncError}
          busy={busy}
          onSyncAll={handleSyncAll}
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
          onGenerateFilter={handleGenerateFilter}
          onExportSettings={handleExportSettings}
          onOpenImportModal={() => setShareModalOpen(true)}
        />
      )}

      {tab === 'uniques' && (
        <UniquesTierTab
          league={config.league}
          config={config}
          rates={snapshotSummary?.rates ?? null}
          refreshToken={marketRefreshToken}
          busy={busy}
          onSaveConfig={handleSaveConfig}
          onApplyPreset={handleApplyPreset}
          onSavePresets={handleSavePresets}
          onGenerateFilter={handleGenerateFilter}
        />
      )}

      {tab === 'chance-bases' && (
        <ChanceBasesTab
          league={config.league}
          config={config}
          refreshToken={marketRefreshToken}
          busy={busy}
          onSaveConfig={handleSaveConfig}
          onSavePresets={handleSavePresets}
          onGenerateFilter={handleGenerateFilter}
        />
      )}

      {tab === 'items' && (
        <ItemsTierTab
          config={config}
          busy={busy}
          onSaveConfig={handleSaveConfig}
          onSavePresets={handleSavePresets}
          onGenerateFilter={handleGenerateFilter}
        />
      )}

      {tab === 'mods' && <ModsTierTab />}
      </main>

      <SettingsShareModal
        open={shareModalOpen}
        currentLeague={config.league}
        busy={busy}
        onClose={() => setShareModalOpen(false)}
        onExport={handleExportSettings}
        onApplyImport={handleImportSettings}
      />
    </div>
  );
};
