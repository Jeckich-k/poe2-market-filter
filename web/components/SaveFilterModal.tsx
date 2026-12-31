import React, { useEffect, useState } from 'react';
import { AlertTriangle, Download, FolderOpen, Save, X } from 'lucide-react';
import { DEFAULT_POE2_PATH_DISPLAY } from '../services/filterSave';

export type SaveFilterModalMode = 'request-permission' | 'missing-folder';

interface Props {
  open: boolean;
  mode: SaveFilterModalMode;
  isStaticMode: boolean;
  supportsFsAccess: boolean;
  defaultPath: string;
  customPath: string;
  errorText?: string | null;
  busy: boolean;
  onClose: () => void;
  onAllowAndSave: () => Promise<void>;
  onPickOtherFolder: () => Promise<void>;
  onSaveCustomPath: (dir: string) => Promise<void>;
  onFallbackDownload: () => Promise<void>;
}

export const SaveFilterModal: React.FC<Props> = ({
  open,
  mode,
  isStaticMode,
  supportsFsAccess,
  defaultPath,
  customPath,
  errorText,
  busy,
  onClose,
  onAllowAndSave,
  onPickOtherFolder,
  onSaveCustomPath,
  onFallbackDownload
}) => {
  const [pathInput, setPathInput] = useState(customPath || defaultPath);

  useEffect(() => {
    setPathInput(customPath || defaultPath);
  }, [customPath, defaultPath, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  const displayTarget = defaultPath || DEFAULT_POE2_PATH_DISPLAY;

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-filter-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="modal-card" style={{ maxWidth: 540 }}>
        <div className="modal-header">
          <h2 id="save-filter-modal-title">
            {mode === 'missing-folder' ? (
              <>
                <AlertTriangle size={18} color="#f59e0b" />
                Папка PoE 2 не найдена
              </>
            ) : (
              <>
                <Save size={18} color="#f0c45e" />
                Автосохранение фильтра
              </>
            )}
          </h2>
          <button
            type="button"
            className="modal-close-btn"
            disabled={busy}
            onClick={onClose}
            aria-label="Закрыть"
          >
            <X size={15} />
          </button>
        </div>

        {mode === 'missing-folder' ? (
          <div className="alert warn" style={{ marginBottom: 12 }}>
            Папка <code>Documents\My Games\Path of Exile 2</code> не найдена по пути{' '}
            <code>{displayTarget}</code>. Выберите другую папку для сохранения файла <code>.filter</code>.
          </div>
        ) : (
          <p className="muted" style={{ marginTop: 0, marginBottom: 10, lineHeight: 1.5 }}>
            Разрешить автосохранение файла <code>.filter</code> в папку по умолчанию:
          </p>
        )}

        <div className="path-chip" style={{ marginBottom: 12, wordBreak: 'break-all' }}>
          {displayTarget}
        </div>

        {isStaticMode && mode === 'request-permission' && supportsFsAccess && (
          <p className="muted" style={{ marginTop: 0, marginBottom: 12, fontSize: '0.82rem', lineHeight: 1.45 }}>
            В открывшемся окне браузера выберите папку <strong>Documents</strong> (или сразу{' '}
            <strong>My Games\Path of Exile 2</strong>) и подтвердите разрешение на запись.
            В следующий раз фильтр сохранится туда автоматически.
          </p>
        )}

        {isStaticMode && !supportsFsAccess && (
          <p className="muted" style={{ marginTop: 0, marginBottom: 12, fontSize: '0.82rem', lineHeight: 1.45 }}>
            Этот браузер не поддерживает прямой доступ к папкам (File System Access API).
            Файл можно скачать обычным способом и положить в папку фильтров PoE 2.
          </p>
        )}

        {!isStaticMode && (
          <label className="field" style={{ marginBottom: 12 }}>
            {mode === 'missing-folder' ? 'Укажите путь к папке для сохранения:' : 'Путь сохранения (можно изменить):'}
            <input
              value={pathInput}
              onChange={(e) => setPathInput(e.target.value)}
              placeholder={DEFAULT_POE2_PATH_DISPLAY}
            />
          </label>
        )}

        {errorText && (
          <div className="alert error" style={{ marginBottom: 12 }}>
            {errorText}
          </div>
        )}

        <div className="row-actions" style={{ justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Отмена
          </button>

          {isStaticMode ? (
            <>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => void onFallbackDownload()}
              >
                <Download size={14} />
                Скачать файл
              </button>
              {supportsFsAccess && (
                <button
                  type="button"
                  className="btn primary"
                  disabled={busy}
                  onClick={() =>
                    void (mode === 'missing-folder' ? onPickOtherFolder() : onAllowAndSave())
                  }
                >
                  <FolderOpen size={14} />
                  {mode === 'missing-folder' ? 'Выбрать другую папку' : 'Разрешить и сохранить'}
                </button>
              )}
            </>
          ) : (
            <>
              {supportsFsAccess && mode === 'missing-folder' && (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => void onPickOtherFolder()}
                >
                  <FolderOpen size={14} />
                  Выбрать через браузер
                </button>
              )}
              {mode === 'missing-folder' ? (
                <button
                  type="button"
                  className="btn primary"
                  disabled={busy || !pathInput.trim()}
                  onClick={() => void onSaveCustomPath(pathInput.trim())}
                >
                  <Save size={14} />
                  Сохранить по этому пути
                </button>
              ) : (
                <button
                  type="button"
                  className="btn primary"
                  disabled={busy}
                  onClick={() => void onAllowAndSave()}
                >
                  <Save size={14} />
                  Разрешить автосохранение
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
