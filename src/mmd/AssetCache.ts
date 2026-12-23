import { CachedAssetEntry, SavedModelState } from '../types';

const DB_NAME = 'mmd_studio_offline_db';
const DB_VERSION = 3;
const STORE_NAME = 'assets';
const MODEL_SAVES_STORE = 'model_saves';
const USER_SETTINGS_STORE = 'user_settings';

export interface StoredAssetPayload {
  id: string;
  name: string;
  kind: 'model' | 'motion' | 'camera_motion' | 'audio' | 'stage' | 'stage_vmd' | 'texture_bundle';
  stageKind?: 'glb' | 'obj' | 'pmx' | 'x';
  mimeType: string;
  buffer?: ArrayBuffer;
  blob?: Blob;
  extraParts?: { name: string; kind: 'glb' | 'obj' | 'pmx' | 'x'; buffer: ArrayBuffer }[];
  textures?: { path: string; mimeType: string; buffer: ArrayBuffer }[];
  texturesRefId?: string;
  sizeBytes?: number;
  createdAt: number;
}

let cachedDbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (cachedDbPromise) return cachedDbPromise;
  cachedDbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(MODEL_SAVES_STORE)) {
        db.createObjectStore(MODEL_SAVES_STORE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(USER_SETTINGS_STORE)) {
        db.createObjectStore(USER_SETTINGS_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        try {
          db.close();
        } catch {
          // ignore
        }
        cachedDbPromise = null;
      };
      db.onclose = () => {
        cachedDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedDbPromise = null;
      reject(req.error);
    };
  });
  return cachedDbPromise;
}

function computePayloadSize(item: StoredAssetPayload): number {
  if (typeof item.sizeBytes === 'number' && Number.isFinite(item.sizeBytes)) {
    return item.sizeBytes;
  }
  return (
    (item.blob?.size || item.buffer?.byteLength || 0) +
    (item.extraParts?.reduce((acc, p) => acc + (p.buffer?.byteLength || 0), 0) || 0) +
    (item.textures?.reduce((acc, t) => acc + (t.buffer?.byteLength || 0), 0) || 0)
  );
}

export async function saveCachedAsset(payload: StoredAssetPayload): Promise<void> {
  try {
    const db = await openDb();
    const record: StoredAssetPayload = {
      ...payload,
      sizeBytes: computePayloadSize(payload),
    };
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } catch {
      // Fallback for WebViews that disallow structured-cloning File/Blob inside IndexedDB
      if (record.blob && !record.buffer) {
        const fallbackBuf = await record.blob.arrayBuffer();
        const fallbackRec: StoredAssetPayload = {
          id: record.id,
          name: record.name,
          kind: record.kind,
          mimeType: record.mimeType,
          buffer: fallbackBuf,
          sizeBytes: fallbackBuf.byteLength,
          createdAt: record.createdAt,
        };
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(fallbackRec);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        });
      }
    }
  } catch {
    // Ignore storage quota issues cleanly
  }
}

export async function getCachedAsset(id: string): Promise<StoredAssetPayload | null> {
  try {
    const db = await openDb();
    const res = await new Promise<StoredAssetPayload | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result as StoredAssetPayload | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!res) return null;
    if (res.texturesRefId && (!res.textures || res.textures.length === 0)) {
      const bundle = await new Promise<StoredAssetPayload | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(res.texturesRefId!);
        req.onsuccess = () => resolve(req.result as StoredAssetPayload | undefined);
        req.onerror = () => reject(req.error);
      });
      if (bundle?.textures) {
        return { ...res, textures: bundle.textures };
      }
    }
    return res;
  } catch {
    return null;
  }
}

export async function listCachedAssets(): Promise<CachedAssetEntry[]> {
  try {
    const db = await openDb();
    const entries = await new Promise<CachedAssetEntry[]>((resolve, reject) => {
      const out: CachedAssetEntry[] = [];
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve(out);
          return;
        }
        const item = cursor.value as StoredAssetPayload | undefined;
        if (item && item.id && item.kind !== 'texture_bundle' && !item.id.startsWith('texbundle_')) {
          out.push({
            id: item.id,
            name: item.name,
            kind: item.kind,
            sizeBytes: computePayloadSize(item),
            createdAt: item.createdAt,
          });
        }
        cursor.continue();
      };
      req.onerror = () => reject(req.error);
      tx.onabort = () => reject(tx.error);
    });
    return entries.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function deleteCachedAsset(id: string): Promise<void> {
  try {
    const db = await openDb();
    const target = await new Promise<StoredAssetPayload | undefined>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result as StoredAssetPayload | undefined);
      req.onerror = () => resolve(undefined);
    });
    let orphanBundleId: string | null = null;
    if (target?.texturesRefId) {
      const stillReferenced = await new Promise<boolean>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).openCursor();
        let found = false;
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) {
            resolve(found);
            return;
          }
          const item = cursor.value as StoredAssetPayload | undefined;
          if (item && item.id !== id && item.texturesRefId === target.texturesRefId) {
            found = true;
            resolve(true);
            return;
          }
          cursor.continue();
        };
        req.onerror = () => resolve(true);
      });
      if (!stillReferenced) {
        orphanBundleId = target.texturesRefId;
      }
    }
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(id);
      if (orphanBundleId) store.delete(orphanBundleId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function saveModelChanges(state: SavedModelState): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MODEL_SAVES_STORE, 'readwrite');
      tx.objectStore(MODEL_SAVES_STORE).put(state);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage errors
  }
}

export async function getSavedModelChanges(key: string): Promise<SavedModelState | null> {
  try {
    const db = await openDb();
    const res = await new Promise<SavedModelState | undefined>((resolve, reject) => {
      const tx = db.transaction(MODEL_SAVES_STORE, 'readonly');
      const req = tx.objectStore(MODEL_SAVES_STORE).get(key);
      req.onsuccess = () => resolve(req.result as SavedModelState | undefined);
      req.onerror = () => reject(req.error);
    });
    return res || null;
  } catch {
    return null;
  }
}

export async function listSavedModelChanges(): Promise<SavedModelState[]> {
  try {
    const db = await openDb();
    const items = await new Promise<SavedModelState[]>((resolve, reject) => {
      const tx = db.transaction(MODEL_SAVES_STORE, 'readonly');
      const req = tx.objectStore(MODEL_SAVES_STORE).getAll();
      req.onsuccess = () => resolve((req.result as SavedModelState[]) || []);
      req.onerror = () => reject(req.error);
    });
    return items.sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
}

export async function deleteSavedModelChanges(key: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MODEL_SAVES_STORE, 'readwrite');
      tx.objectStore(MODEL_SAVES_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function saveUserVaultRecord<T>(id: string, data: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(USER_SETTINGS_STORE, 'readwrite');
      tx.objectStore(USER_SETTINGS_STORE).put({ id, data, savedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage errors cleanly
  }
}

export async function loadUserVaultRecord<T>(id: string): Promise<T | null> {
  try {
    const db = await openDb();
    const res = await new Promise<{ id: string; data: T } | undefined>((resolve, reject) => {
      const tx = db.transaction(USER_SETTINGS_STORE, 'readonly');
      const req = tx.objectStore(USER_SETTINGS_STORE).get(id);
      req.onsuccess = () => resolve(req.result as { id: string; data: T } | undefined);
      req.onerror = () => reject(req.error);
    });
    return res?.data ?? null;
  } catch {
    return null;
  }
}

