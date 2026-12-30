import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, FileJson, ShieldCheck, Upload, X } from 'lucide-react';
import type { SettingsBundleSummary, SettingsImportMode } from '../types';

interface Props {
  open: boolean;
  currentLeague: string;
  busy: boolean;
  onClose: () => void;
  onExport: () => Promise<void>;
  onApplyImport: (
    data: unknown,
    mode: SettingsImportMode,
    applyLeague: boolean
  ) => Promise<void>;
}

const STRICTNESS_LABELS: Record<string, string> = {
  soft: 'Soft',
  'semi-strict': 'Semi-Strict',
  strict: 'Strict',
  'very-strict': 'Very Strict'
};

export const SettingsShareModal: React.FC<Props> = ({
  open,
  currentLeague,
  busy,
  onClose,
  onExport,
  onApplyImport
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<number>(0);
  const [parsedData, setParsedData] = useState<unknown>(null);
  const [summary, setSummary] = useState<SettingsBundleSummary | null>(null);
  const [mode, setMode] = useState<SettingsImportMode>('replace');
  const [applyLeague, setApplyLeague] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [validating, setValidating] = useState(false);

  const resetState = () => {
    setDragging(false);
    setFileName(null);
    setFileSize(0);
    setParsedData(null);
    setSummary(null);
    setMode('replace');
    setApplyLeague(true);
    setError(null);
    setValidating(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !busy) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  useEffect(() => {
    if (!open) {
      resetState();
    }
  }, [open]);

  if (!open) return null;

  const inspectFile = async (file: File) => {
    setError(null);
    setSummary(null);
    setParsedData(null);
    setFileName(file.name);
    setFileSize(file.size);
    setValidating(true);

    try {
      const text = await file.text();
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error('Файл не является корректным JSON.');
      }

      const res = await fetch('/api/config/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: json, dryRun: true })
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || 'Не удалось проверить файл настроек.');
      }

      setParsedData(json);
      setSummary(payload.summary as SettingsBundleSummary);
      setApplyLeague(Boolean(payload.summary?.league && payload.summary.league !== currentLeague));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setValidating(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void inspectFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void inspectFile(file);
    }
  };

  const handleConfirmImport = async () => {
    if (!parsedData || !summary) return;
    setError(null);
    try {
      await onApplyImport(parsedData, mode, applyLeague);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} Б`;
    return `${(bytes / 1024).toFixed(1)} КБ`;
  };

  return (
    <div
      className="modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="modal-card" role="dialog" aria-modal="true" aria-label="Импорт и экспорт настроек">
        <div className="modal-header">
          <h2>
            <FileJson size={18} color="#e0ad48" />
            Импорт и экспорт настроек
          </h2>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            disabled={busy}
            title="Закрыть"
          >
            <X size={16} />
          </button>
        </div>

        <p className="muted" style={{ margin: 0 }}>
          Выбери файл настроек <span className="mono">.json</span>, чтобы применить правила фильтра,
          тиры, пороги, пресеты стилей и списки баз. После применения файл{' '}
          <span className="mono">.filter</span> обновится автоматически.
        </p>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          style={{ display: 'none' }}
          onChange={handleFileChange}
        />

        <div
          className={`import-dropzone ${dragging ? 'dragging' : ''}`}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
        >
          <Upload size={22} color="#e0ad48" />
          <strong style={{ fontSize: '0.92rem' }}>
            {fileName
              ? `${fileName} (${formatSize(fileSize)})`
              : 'Перетащи .json файл сюда или нажми для выбора'}
          </strong>
          <span className="muted" style={{ fontSize: '0.78rem' }}>
            Поддерживаются экспортированные файлы настроек и обычный data/config.json
          </span>
        </div>

        {validating && <div className="alert info">Проверка файла настроек...</div>}
        {error && <div className="alert error">{error}</div>}

        {summary && (
          <>
            <div className="card-subtle" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="row-actions" style={{ justifyContent: 'space-between' }}>
                <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.88rem' }}>
                  <CheckCircle2 size={15} color="#26c281" />
                  Файл проверен ({summary.sourceFormat === 'bundle' ? 'файл настроек' : 'config.json'})
                </strong>
                {summary.exportedAt && (
                  <span className="muted" style={{ fontSize: '0.76rem' }}>
                    {new Date(summary.exportedAt).toLocaleString()}
                  </span>
                )}
              </div>

              <div className="import-summary-grid">
                <div className="import-stat-item">
                  <span className="muted">Имя фильтра</span>
                  <strong>{summary.filterName ?? 'Без изменения'}</strong>
                </div>
                <div className="import-stat-item">
                  <span className="muted">Строгость</span>
                  <strong>{summary.strictness ? (STRICTNESS_LABELS[summary.strictness] ?? summary.strictness) : 'Без изменения'}</strong>
                </div>
                <div className="import-stat-item">
                  <span className="muted">Точечных правил</span>
                  <strong className="tabular">{summary.itemRulesCount}</strong>
                </div>
                <div className="import-stat-item">
                  <span className="muted">Правил категорий</span>
                  <strong className="tabular">{summary.groupRulesCount}</strong>
                </div>
                <div className="import-stat-item">
                  <span className="muted">Тиров / стадий AreaLevel</span>
                  <strong className="tabular">
                    {summary.tiersCount} / {summary.levelStagesCount}
                  </strong>
                </div>
                <div className="import-stat-item">
                  <span className="muted">Пресетов стилей / правок баз</span>
                  <strong className="tabular">
                    {summary.stylePresetsCount} / {summary.baseListOverridesCount}
                  </strong>
                </div>
              </div>

              {summary.league && (
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: '0.83rem',
                    cursor: 'pointer'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={applyLeague}
                    onChange={(e) => setApplyLeague(e.target.checked)}
                  />
                  Также переключить лигу на <strong>{summary.league}</strong>
                  {summary.league === currentLeague && <span className="muted">(уже выбрана)</span>}
                </label>
              )}
            </div>

            <div>
              <div className="muted" style={{ fontSize: '0.78rem', marginBottom: 6 }}>
                Способ применения:
              </div>
              <div className="import-mode-options">
                <button
                  type="button"
                  className={`import-mode-card ${mode === 'replace' ? 'active' : ''}`}
                  onClick={() => setMode('replace')}
                >
                  <strong>Полная замена</strong>
                  <span>Настройки станут точно такими же, как в файле</span>
                </button>
                <button
                  type="button"
                  className={`import-mode-card ${mode === 'merge' ? 'active' : ''}`}
                  onClick={() => setMode('merge')}
                >
                  <strong>Объединить</strong>
                  <span>Сохранит ваши правила и добавит/обновит правила из файла</span>
                </button>
              </div>
            </div>
          </>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: '0.78rem',
            color: 'var(--text-muted)',
            background: 'rgba(38, 194, 129, 0.06)',
            border: '1px solid rgba(38, 194, 129, 0.22)',
            borderRadius: 6,
            padding: '8px 10px'
          }}
        >
          <ShieldCheck size={15} color="#26c281" style={{ flexShrink: 0 }} />
          <span>
            Безопасно для обмена: локальный <code>POESESSID</code>, путь к папке фильтров и режим патча
            никогда не экспортируются и не перезаписываются при импорте.
          </span>
        </div>

        <div className="row-actions" style={{ justifyContent: 'space-between', marginTop: 2 }}>
          <button type="button" className="btn sm" disabled={busy} onClick={() => void onExport()}>
            <Download size={14} />
            Скачать мои настройки
          </button>

          <div className="row-actions">
            <button type="button" className="btn" disabled={busy} onClick={onClose}>
              Отмена
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={busy || validating || !summary}
              onClick={() => void handleConfirmImport()}
            >
              <Upload size={14} />
              {busy ? 'Применение...' : 'Применить настройки'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
