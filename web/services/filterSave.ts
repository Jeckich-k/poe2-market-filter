const DB_NAME = 'poe2_filter_fs_v1';
const STORE_NAME = 'handles';
const DIR_KEY = 'default_filter_dir';

export const AUTOSAVE_PERMISSION_KEY = 'poe2_autosave_permission_v1';
export const DEFAULT_POE2_PATH_DISPLAY = 'C:\\Users\\*USERNAME*\\Documents\\My Games\\Path of Exile 2';

type PermissionStateLike = 'granted' | 'denied' | 'prompt';

interface DirectoryHandleWithPermissions extends FileSystemDirectoryHandle {
  queryPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionStateLike>;
  requestPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionStateLike>;
}

interface WindowWithDirectoryPicker extends Window {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
    startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
  }) => Promise<FileSystemDirectoryHandle>;
}

export function hasFileSystemAccess(): boolean {
  return typeof window !== 'undefined' && typeof (window as WindowWithDirectoryPicker).showDirectoryPicker === 'function';
}

export function hasLocalAutoSavePermission(): boolean {
  try {
    return window.localStorage.getItem(AUTOSAVE_PERMISSION_KEY) === 'granted';
  } catch {
    return false;
  }
}

export function setLocalAutoSavePermission(granted: boolean): void {
  try {
    if (granted) {
      window.localStorage.setItem(AUTOSAVE_PERMISSION_KEY, 'granted');
    } else {
      window.localStorage.removeItem(AUTOSAVE_PERMISSION_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Не удалось открыть IndexedDB'));
  });
}

export async function getSavedDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openHandleDb();
    return await new Promise<FileSystemDirectoryHandle | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(DIR_KEY);
      req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openHandleDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(handle, DIR_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // ignore persistence errors
  }
}

export async function clearSavedDirectoryHandle(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openHandleDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(DIR_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // ignore
  }
}

export async function ensureDirectoryPermission(
  handle: FileSystemDirectoryHandle,
  requestIfNeeded: boolean
): Promise<boolean> {
  const h = handle as DirectoryHandleWithPermissions;
  const opts = { mode: 'readwrite' as const };
  if (typeof h.queryPermission === 'function') {
    const current = await h.queryPermission(opts);
    if (current === 'granted') return true;
    if (!requestIfNeeded) return false;
  }
  if (typeof h.requestPermission === 'function') {
    const next = await h.requestPermission(opts);
    return next === 'granted';
  }
  return true;
}

export type PickPoe2FolderResult =
  | { status: 'ok'; handle: FileSystemDirectoryHandle; folderLabel: string }
  | { status: 'missing_poe2_folder'; pickedName: string }
  | { status: 'cancelled' }
  | { status: 'unsupported' };

export async function pickAndResolvePoe2Folder(preferExactPath = true): Promise<PickPoe2FolderResult> {
  const picker = (window as WindowWithDirectoryPicker).showDirectoryPicker;
  if (typeof picker !== 'function') {
    return { status: 'unsupported' };
  }

  let picked: FileSystemDirectoryHandle;
  try {
    picked = await picker({
      id: 'poe2-filter-dir',
      mode: 'readwrite',
      startIn: 'documents'
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { status: 'cancelled' };
    }
    throw err;
  }

  if (preferExactPath) {
    const lowerName = picked.name.trim().toLowerCase();
    // If the user picked Documents (default picker folder), look for My Games\Path of Exile 2 without creating it.
    if (lowerName === 'documents' || lowerName === 'документы') {
      try {
        const myGames = await picked.getDirectoryHandle('My Games', { create: false });
        const poe2 = await myGames.getDirectoryHandle('Path of Exile 2', { create: false });
        return {
          status: 'ok',
          handle: poe2,
          folderLabel: 'Documents\\My Games\\Path of Exile 2'
        };
      } catch {
        return { status: 'missing_poe2_folder', pickedName: picked.name };
      }
    }

    // If the user picked My Games, look for Path of Exile 2 without creating it.
    if (lowerName === 'my games') {
      try {
        const poe2 = await picked.getDirectoryHandle('Path of Exile 2', { create: false });
        return {
          status: 'ok',
          handle: poe2,
          folderLabel: 'My Games\\Path of Exile 2'
        };
      } catch {
        return { status: 'missing_poe2_folder', pickedName: picked.name };
      }
    }
  }

  return {
    status: 'ok',
    handle: picked,
    folderLabel: picked.name
  };
}

function normalizeFilterBaseName(name: string): string {
  return (name.replace(/[^a-z0-9_ -]/gi, '').trim() || 'PoE2MarketSync')
    .replace(/\.filter$/i, '')
    .replace(/_\d{4}-\d{2}-\d{2}(?:_\d{2}-\d{2})?$/, '');
}

async function cleanupOldDatedFiltersInHandle(
  handle: FileSystemDirectoryHandle,
  baseName: string,
  keepFileName: string
): Promise<void> {
  const iterableHandle = handle as unknown as {
    values?: () => AsyncIterable<FileSystemHandle>;
    entries?: () => AsyncIterable<[string, FileSystemHandle]>;
    removeEntry?: (name: string) => Promise<void>;
  };
  if (typeof iterableHandle.removeEntry !== 'function') {
    return;
  }
  const cleanBase = normalizeFilterBaseName(baseName);
  const escapedBase = cleanBase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const datedRe = new RegExp(`^${escapedBase}_\\d{4}-\\d{2}-\\d{2}(?:_\\d{2}-\\d{2})?\\.filter$`, 'i');
  const toDelete: string[] = [];
  try {
    if (typeof iterableHandle.values === 'function') {
      for await (const entryHandle of iterableHandle.values()) {
        if (
          entryHandle.kind === 'file' &&
          datedRe.test(entryHandle.name) &&
          entryHandle.name.toLowerCase() !== keepFileName.toLowerCase()
        ) {
          toDelete.push(entryHandle.name);
        }
      }
    } else if (typeof iterableHandle.entries === 'function') {
      for await (const [entryName, entryHandle] of iterableHandle.entries()) {
        if (
          entryHandle.kind === 'file' &&
          datedRe.test(entryName) &&
          entryName.toLowerCase() !== keepFileName.toLowerCase()
        ) {
          toDelete.push(entryName);
        }
      }
    }
    for (const entryName of toDelete) {
      await iterableHandle.removeEntry(entryName).catch(() => {});
    }
  } catch {
    // Ignore permission/iteration issues during cleanup
  }
}

export async function writeFilterFileToHandle(
  handle: FileSystemDirectoryHandle,
  filename: string,
  content: string,
  baseName?: string
): Promise<void> {
  const fileHandle = await handle.getFileHandle(filename, { create: true });
  const writable = await fileHandle.createWritable({ keepExistingData: false });
  await writable.write(content);
  await writable.close();
  await cleanupOldDatedFiltersInHandle(handle, baseName || filename, filename);
}

export async function getDirectoryHandleMeta(
  handle: FileSystemDirectoryHandle
): Promise<{ name: string; accessible: boolean }> {
  try {
    const iter = (handle as unknown as { values: () => AsyncIterable<unknown> }).values();
    await iter[Symbol.asyncIterator]().next();
    return { name: handle.name, accessible: true };
  } catch {
    return { name: handle.name, accessible: false };
  }
}
