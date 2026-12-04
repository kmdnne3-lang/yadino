const DB_NAME = 'yadino-db';
const DB_VERSION = 1;

let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('notes')) db.createObjectStore('notes', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('categories')) db.createObjectStore('categories', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
  return dbp;
}

function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((res, rej) => {
        const t = db.transaction(store, mode);
        const r = fn(t.objectStore(store));
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      })
  );
}

export const dbGetAll = <T>(store: string): Promise<T[]> => tx<T[]>(store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>);
export const dbGet = <T>(store: string, key: string): Promise<T | undefined> => tx<T | undefined>(store, 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>);
export const dbPut = (store: string, value: unknown): Promise<IDBValidKey> => tx(store, 'readwrite', (s) => s.put(value as never));
export const dbPutKV = (key: string, value: unknown): Promise<IDBValidKey> => tx('kv', 'readwrite', (s) => s.put(value as never, key));
export const dbDelete = (store: string, key: string): Promise<undefined> => tx<undefined>(store, 'readwrite', (s) => s.delete(key) as IDBRequest<undefined>);
export const dbClear = (store: string): Promise<undefined> => tx<undefined>(store, 'readwrite', (s) => s.clear() as IDBRequest<undefined>);
