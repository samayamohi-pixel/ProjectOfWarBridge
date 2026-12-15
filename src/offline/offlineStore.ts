const DB_NAME = 'warbridge-offline';
const DB_VERSION = 1;
const ACTIVE_ACCOUNT_STORAGE_KEY = 'warbridge-offline-account';

export type OfflineStatus = 'pending' | 'failed' | 'conflict' | 'submitted';

export type OfflineOperation = {
  id: string;
  accountKey: string;
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  path: string;
  body: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  status: OfflineStatus;
  attempts: number;
  lastError?: string;
  serverConfirmation?: string;
  expectedServerVersion?: string;
};

export type CachedOfflineRecord<T = unknown> = {
  key: string;
  value: T;
  savedAt: string;
};

let activeAccountKey = (() => {
  try {
    return window.localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)?.trim() || 'anonymous';
  } catch {
    return 'anonymous';
  }
})();

export function setActiveAccountKey(accountKey: string | null) {
  activeAccountKey = accountKey?.trim() || 'anonymous';
  try {
    if (activeAccountKey === 'anonymous') window.localStorage.removeItem(ACTIVE_ACCOUNT_STORAGE_KEY);
    else window.localStorage.setItem(ACTIVE_ACCOUNT_STORAGE_KEY, activeAccountKey);
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }
}

export function getActiveAccountKey() {
  return activeAccountKey;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('operations')) {
        const store = db.createObjectStore('operations', { keyPath: 'id' });
        store.createIndex('accountKey', 'accountKey');
        store.createIndex('status', 'status');
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('records')) {
        db.createObjectStore('records', { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact<T>(storeName: 'operations' | 'meta' | 'records', mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest | void): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    let request: IDBRequest | null = null;
    const result = action(store);
    if (result) request = result;
    tx.oncomplete = () => resolve((request?.result as T) ?? (undefined as T));
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function saveOperation(operation: OfflineOperation): Promise<void> {
  await transact('operations', 'readwrite', store => store.put(operation));
}

export async function getOperation(id: string): Promise<OfflineOperation | undefined> {
  return transact<OfflineOperation | undefined>('operations', 'readonly', store => store.get(id));
}

export async function getOperations(accountKey = activeAccountKey): Promise<OfflineOperation[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('operations', 'readonly');
    const request = tx.objectStore('operations').getAll();
    request.onsuccess = () => resolve((request.result as OfflineOperation[]).filter(item => item.accountKey === accountKey));
    request.onerror = () => reject(request.error);
  });
}

export async function updateOperation(operation: OfflineOperation): Promise<void> {
  await saveOperation(operation);
}

export async function deleteOperation(id: string): Promise<void> {
  await transact('operations', 'readwrite', store => store.delete(id));
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await transact('meta', 'readwrite', store => store.put({ key, value }));
}

export async function getMeta<T = unknown>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('meta', 'readonly');
    const request = tx.objectStore('meta').get(key);
    request.onsuccess = () => resolve(request.result ? request.result.value as T : undefined);
    request.onerror = () => reject(request.error);
  });
}

export async function saveCachedRecord<T>(key: string, value: T): Promise<void> {
  await transact('records', 'readwrite', store => store.put({
    key,
    value,
    savedAt: new Date().toISOString(),
  } satisfies CachedOfflineRecord<T>));
}

export async function getCachedRecord<T>(key: string): Promise<CachedOfflineRecord<T> | undefined> {
  return transact<CachedOfflineRecord<T> | undefined>('records', 'readonly', store => store.get(key));
}

export async function clearAccountData(accountKey: string): Promise<void> {
  const operations = await getOperations(accountKey);
  for (const operation of operations) await deleteOperation(operation.id);
}

export function createOperationId(): string {
  const cryptoApi = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  const bytes = new Uint8Array(16);
  if (cryptoApi?.getRandomValues) {
    cryptoApi.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
