import {
  ExtractedProductData,
  GeneratorMode,
  UploadedImageItem,
  VLMProviderId,
} from '@/types/product';

const DB_NAME = 'geo-generator-db';
const DB_VERSION = 1;
const STORE_NAME = 'imageBlobs';

interface ImageBlobRecord {
  id: string;
  mode: GeneratorMode;
  file: File;
  name: string;
  size: number;
  type: string;
  createdAt: number;
}

const openImageDb = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('by_mode', 'mode', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open 요청 실패'));
  });
};

/**
 * @pattern Strategy Pattern (best-effort persistence)
 * @description All IndexedDB helpers below swallow errors silently - image
 * session-restore is a token-cost-saving convenience, not a correctness
 * requirement, so a failure here (private browsing, quota, no IndexedDB
 * support) must never break the upload flow itself.
 */
export const putImageBlob = async (
  mode: GeneratorMode,
  item: UploadedImageItem,
): Promise<void> => {
  try {
    const db = await openImageDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const record: ImageBlobRecord = {
        id: item.id,
        mode,
        file: item.file,
        name: item.name,
        size: item.size,
        type: item.file.type,
        createdAt: Date.now(),
      };
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB put 트랜잭션 실패'));
    });
    db.close();
  } catch {
    // Best-effort only - see doc comment above.
  }
};

export const deleteImageBlob = async (id: string): Promise<void> => {
  try {
    const db = await openImageDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB delete 트랜잭션 실패'));
    });
    db.close();
  } catch {
    // Ignore - already gone, or IndexedDB unavailable.
  }
};

export const getImageBlob = async (id: string): Promise<File | undefined> => {
  try {
    const db = await openImageDb();
    const record = await new Promise<ImageBlobRecord | undefined>(
      (resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(id);
        req.onsuccess = () =>
          resolve(req.result as ImageBlobRecord | undefined);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB get 요청 실패'));
      },
    );
    db.close();
    return record?.file;
  } catch {
    return undefined;
  }
};

export const clearAllImageBlobs = async (): Promise<void> => {
  try {
    const db = await openImageDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB clear 트랜잭션 실패'));
    });
    db.close();
  } catch {
    // Nothing to wipe, or IndexedDB unavailable - fine either way.
  }
};

// Bumped 4 -> 5 to reintroduce publishingDom, this time as a reference-only
// field: it is sent to the AI purely to ground block placement guidance
// (see Source D in lib/ai/route-helpers.ts) and is never physically
// merged/rendered into a preview, unlike the removed v3 feature this field
// is named after. The version check in readModeSession() below discards any
// old-shaped session rather than trying to coerce it, so no migration code
// is needed.
const SESSION_PAYLOAD_VERSION = 5;

export const SESSION_LIVE_FLAG_KEY = 'geo_generator_session_live';

export interface PersistedModeSession {
  version: number;
  targetUrl: string;
  scrapedUrlContent: string;
  urlScrapeError: string | null;
  manualProductInfo: string;
  publishingDom: string;
  resultsByEngine: Record<VLMProviderId, ExtractedProductData | null>;
  imageMeta: Array<{ id: string; name: string; size: number }>;
  regenCounts: Record<VLMProviderId, number>;
  regenSignatures: Record<VLMProviderId, string>;
}

export const sessionKey = (mode: GeneratorMode): string => {
  return `geo_generator_session_v${SESSION_PAYLOAD_VERSION}:${mode}`;
};

/**
 * Reads back a mode's persisted session. Returns null (and discards the
 * stored key) on a parse failure or a version mismatch from an older schema -
 * never attempts to coerce a stale shape into the current one.
 */
export const readModeSession = (
  mode: GeneratorMode,
): PersistedModeSession | null => {
  try {
    const raw = sessionStorage.getItem(sessionKey(mode));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedModeSession>;
    if (parsed.version !== SESSION_PAYLOAD_VERSION) {
      sessionStorage.removeItem(sessionKey(mode));
      return null;
    }
    return parsed as PersistedModeSession;
  } catch {
    try {
      sessionStorage.removeItem(sessionKey(mode));
    } catch {
      // ignore
    }
    return null;
  }
};

/**
 * Persists a mode's text/result fields to sessionStorage. Defensively
 * re-strips `originalImages`/`segmentedImages` on each result even though
 * `parseJsonResponse` (lib/ai/route-helpers.ts) already always emits them
 * empty today - if that ever changes, this keeps base64/blob data from
 * silently blowing sessionStorage's quota.
 */
export const writeModeSession = (
  mode: GeneratorMode,
  data: Omit<PersistedModeSession, 'version'>,
): void => {
  try {
    const sanitizedResults = Object.fromEntries(
      Object.entries(data.resultsByEngine).map(([providerId, result]) => [
        providerId,
        result
          ? {
              ...result,
              originalImages: [],
              segmentedImages: [],
            }
          : null,
      ]),
    ) as Record<VLMProviderId, ExtractedProductData | null>;

    const payload: PersistedModeSession = {
      version: SESSION_PAYLOAD_VERSION,
      ...data,
      resultsByEngine: sanitizedResults,
    };
    sessionStorage.setItem(sessionKey(mode), JSON.stringify(payload));
  } catch {
    // Storage full/unavailable - restoring on next reload just won't work.
  }
};

export const isSessionLive = (): boolean => {
  try {
    return sessionStorage.getItem(SESSION_LIVE_FLAG_KEY) !== null;
  } catch {
    return true; // Can't tell - default to not wiping destructively.
  }
};

export const markSessionLive = (): void => {
  try {
    sessionStorage.setItem(SESSION_LIVE_FLAG_KEY, '1');
  } catch {
    // ignore
  }
};
