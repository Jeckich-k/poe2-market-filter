import {
  SHAREABLE_UI_STORAGE_KEYS,
  type SettingsImportMode,
  type ShareableUiState
} from '../../src/config/settingsBundle';

export function collectLocalUiState(): ShareableUiState {
  const out: ShareableUiState = {};
  if (typeof window === 'undefined') return out;
  for (const key of SHAREABLE_UI_STORAGE_KEYS) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) {
        out[key] = JSON.parse(raw);
      }
    } catch {
      // ignore corrupted entries
    }
  }
  return out;
}

function isPlainObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function applyLocalUiState(
  uiState: ShareableUiState | undefined,
  mode: SettingsImportMode
): void {
  if (typeof window === 'undefined' || !uiState || Object.keys(uiState).length === 0) return;

  for (const key of SHAREABLE_UI_STORAGE_KEYS) {
    const incoming = uiState[key];
    try {
      if (incoming === undefined) {
        if (mode === 'replace') {
          window.localStorage.removeItem(key);
        }
        continue;
      }

      if (mode === 'merge' && isPlainObj(incoming)) {
        let existing: unknown = null;
        try {
          const raw = window.localStorage.getItem(key);
          if (raw) existing = JSON.parse(raw);
        } catch {
          existing = null;
        }
        if (isPlainObj(existing)) {
          window.localStorage.setItem(key, JSON.stringify({ ...existing, ...incoming }));
          continue;
        }
      }

      window.localStorage.setItem(key, JSON.stringify(incoming));
    } catch {
      // ignore storage quota errors
    }
  }
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
