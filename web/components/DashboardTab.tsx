import React, { useEffect, useState } from 'react';
import { Coins, Database, Download, FileCode2, FileJson, RefreshCw, Save, Settings, Sparkles, Upload } from 'lucide-react';
import { GithubUpdate } from './GithubUpdate';
import { SpecialStylesPanel } from './SpecialStylesPanel';
import type { CustomItemStyle, FilterResultSummary, PublicAppConfig, RuleVisibility, SnapshotSummary } from '../types';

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
  onSaveConfig: (patch: Record<string, unknown>) => Promise<void>;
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
  const [appendDateTime, setAppendDateTime] = useState(config.filter.appendDateTime ?? true);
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
  const [goldPreset, setGoldPreset] = useState<'gold' | 'white' | 'subtle'>(() => {
    const bg = config.filter.groupRules?.gold?.customStyle?.backgroundColor;
    const brd = config.filter.groupRules?.gold?.customStyle?.borderColor;
    if (bg && bg[3] < 160) return 'subtle';
    if (brd && brd[0] > 230 && brd[1] > 230 && brd[2] > 230) return 'white';
    return 'gold';
  });

  useEffect(() => {
    setFilterName(config.filter.filterName);
    setAppendDateTime(config.filter.appendDateTime ?? true);
    setMinGoldStack(config.filter.minGoldStack ?? 200);
    setGoldVisibility(config.filter.groupRules?.gold?.visibility ?? 'auto');
  }, [config.filter.filterName, config.filter.appendDateTime, config.filter.minGoldStack, config.filter.groupRules?.gold?.visibility]);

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

  const handleSaveGold = async () => {
    const nextGroupRules = {
      ...(config.filter.groupRules ?? {}),
      gold: {
        visibility: goldVisibility,
        customStyle: GOLD_PRESET_STYLES[goldPreset]
      }
    };
    await onSaveConfig({
      filter: {
        ...config.filter,
        minGoldStack: Math.max(1, Math.round(minGoldStack || 1)),
        groupRules: nextGroupRules
      }
    });
  };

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
                Настройки хранятся локально в этом браузере. Нажми <strong>Скачать .filter</strong>,
                положи файл в <strong>Documents\My Games\Path of Exile 2\</strong> и выбери его в игре:{' '}
                <strong>Options → Game → Item Filter</strong>.
              </>
            ) : (
              <>
                В клиенте PoE 2 открой{' '}
                <strong>
                  Options → Game → Item Filter → {config.filter.filterName}
                  {(config.filter.appendDateTime ?? true) ? '_ГГГГ-ММ-ДД_ЧЧ-ММ' : ''}
                </strong>{' '}
                и нажимай <strong>Reload</strong> после обновления цен.
              </>
            )}
          </div>

          <div className="row-actions" style={{ flexWrap: 'wrap', gap: 8 }}>
            {isStaticMode && (
              <button className="btn primary" disabled={busy} onClick={() => void onGenerateFilter()}>
                <Download size={15} />
                Скачать .filter
              </button>
            )}
            <button
              className={isStaticMode ? 'btn' : 'btn primary'}
              disabled={busy}
              onClick={() => void onSyncAll()}
            >
              <RefreshCw size={15} className={busy ? 'spin' : ''} />
              {busy
                ? 'Синхронизация...'
                : isStaticMode
                  ? 'Обновить цены'
                  : 'Синхронизировать рынок и обновить .filter'}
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
                onChange={(e) => setFilterName(e.target.value)}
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
                  onChange={(e) => setAutoSyncMinutes(Number(e.target.value) || 0)}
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
                onChange={(e) => setAppendDateTime(e.target.checked)}
              />
              Добавлять дату и время к названию фильтра
            </label>
            <span className="mono muted" style={{ fontSize: '0.76rem' }}>
              Файл: <strong style={{ color: '#f2ca74' }}>{previewFileName}</strong>
            </span>
          </div>

          {!isStaticMode && (
            <>
              <label className="field">
                Папка фильтров PoE 2
                <input
                  value={outputDirectory}
                  onChange={(e) => setOutputDirectory(e.target.value)}
                  placeholder="C:\Users\...\Documents\My Games\Path of Exile 2"
                />
              </label>

              <div className="grid-2" style={{ gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <label className="field">
                  Режим генерации
                  <select value={mode} onChange={(e) => setMode(e.target.value as 'standalone' | 'patch')}>
                    <option value="standalone">Автономный .filter</option>
                    <option value="patch">Поверх NeverSink / своего (.bak)</option>
                  </select>
                </label>

                <label className="field">
                  Мониторинг буфера (`Ctrl+C`)
                  <select
                    value={clipboardWatcherEnabled ? 'on' : 'off'}
                    onChange={(e) => setClipboardWatcherEnabled(e.target.value === 'on')}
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
                    onChange={(e) => setPatchSourcePath(e.target.value)}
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
            <p className="muted" style={{ marginTop: 0, marginBottom: 12, fontSize: '0.82rem' }}>
              Все изменения сохраняются автоматически в <code>localStorage</code> вашего браузера.
              Чтобы перенести их на другой компьютер или браузер, используйте блок «Резервная копия
              настроек (.json)» ниже.
            </p>
          )}

          <div className="row-actions">
            <button type="submit" className="btn primary" disabled={busy}>
              <Save size={15} />
              Сохранить настройки
            </button>
            {!isStaticMode && config.hasPoeSessId && (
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
              onChange={(e) => setGoldVisibility(e.target.value as RuleVisibility)}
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
              onChange={(e) => setMinGoldStack(Math.max(1, Number(e.target.value) || 1))}
            />
          </label>

          <label className="field">
            Стиль таблички золота
            <select
              value={goldPreset}
              onChange={(e) => setGoldPreset(e.target.value as 'gold' | 'white' | 'subtle')}
            >
              <option value="gold">Золотистый (жёлтая рамка)</option>
              <option value="white">Белая рамка (как классика)</option>
              <option value="subtle">Компактный полупрозрачный</option>
            </select>
          </label>
        </div>

        <div className="row-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div className="row-actions" style={{ gap: 6 }}>
            <span className="muted" style={{ fontSize: '0.78rem' }}>Быстрый порог:</span>
            {[1, 100, 200, 500, 1000, 2000].map((v) => (
              <button
                key={v}
                type="button"
                className={`btn sm ${minGoldStack === v ? 'primary' : ''}`}
                onClick={() => setMinGoldStack(v)}
              >
                {v}+
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn primary"
            disabled={busy}
            onClick={() => void handleSaveGold()}
          >
            <Save size={14} />
            Сохранить золото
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
