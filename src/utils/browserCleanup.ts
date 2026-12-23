const RECENT_APP_RESET_MARKER = 'mmd_studio_cleared_recent_app_9292929anns_v1';

const KNOWN_LEGACY_DBS = [
  'uzdoom_js_launcher_db_v1',
  'mmd_studio_offline_db',
];

function deleteIndexedDbSafe(name: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
      resolve();
      return;
    }

    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        resolve();
      }
    };

    const timer = window.setTimeout(finish, 900);

    try {
      const req = window.indexedDB.deleteDatabase(name);
      req.onsuccess = () => {
        window.clearTimeout(timer);
        finish();
      };
      req.onerror = () => {
        window.clearTimeout(timer);
        finish();
      };
      req.onblocked = () => {
        window.clearTimeout(timer);
        finish();
      };
    } catch {
      window.clearTimeout(timer);
      finish();
    }
  });
}

async function clearServiceWorkersSafe(): Promise<void> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      navigator.serviceWorker &&
      typeof navigator.serviceWorker.getRegistrations === 'function'
    ) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.allSettled(regs.map((reg) => reg.unregister()));
    }
  } catch {
    // Ignore restricted storage contexts
  }
}

async function clearCacheStorageSafe(): Promise<void> {
  try {
    if (
      typeof window !== 'undefined' &&
      'caches' in window &&
      window.caches &&
      typeof window.caches.keys === 'function'
    ) {
      const keys = await window.caches.keys();
      await Promise.allSettled(keys.map((key) => window.caches.delete(key)));
    }
  } catch {
    // Ignore restricted cache contexts
  }
}

async function clearAllIndexedDbsSafe(): Promise<void> {
  try {
    if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
      return;
    }
    const idb = window.indexedDB as IDBFactory & {
      databases?: () => Promise<Array<{ name?: string }>>;
    };
    const dbNames = new Set<string>(KNOWN_LEGACY_DBS);
    if (typeof idb.databases === 'function') {
      const list = await idb.databases();
      for (const entry of list) {
        if (entry?.name) {
          dbNames.add(entry.name);
        }
      }
    }
    await Promise.allSettled(Array.from(dbNames).map((name) => deleteIndexedDbSafe(name)));
  } catch {
    // Ignore restricted IndexedDB contexts
  }
}

function clearWebStorageSafe(): void {
  try {
    window.localStorage.clear();
  } catch {
    // Ignore private/restricted localStorage
  }
  try {
    window.sessionStorage.clear();
  } catch {
    // Ignore private/restricted sessionStorage
  }
}

/**
 * Clears leftover browser state (Service Workers, CacheStorage, IndexedDB,
 * localStorage, sessionStorage) from any previous app once before booting
 * MMD Studio, then records a one-time marker so future user saves persist.
 */
export async function clearPreviousAppFromBrowserOnce(): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    if (window.localStorage.getItem(RECENT_APP_RESET_MARKER) === '1') {
      return;
    }
  } catch {
    // Proceed cleanly if localStorage check fails
  }

  const cleanupTask = Promise.allSettled([
    clearServiceWorkersSafe(),
    clearCacheStorageSafe(),
    clearAllIndexedDbsSafe(),
  ]).then(() => {
    clearWebStorageSafe();
    try {
      window.localStorage.setItem(RECENT_APP_RESET_MARKER, '1');
    } catch {
      // Ignore private/restricted localStorage
    }
  });

  const timeoutGuard = new Promise<void>((resolve) => {
    window.setTimeout(resolve, 1400);
  });

  await Promise.race([cleanupTask, timeoutGuard]);
}
