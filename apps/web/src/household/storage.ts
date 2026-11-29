import { HouseholdStore } from '@aerosathi/contracts';

const database = 'aerosathi-households';
const collection = 'local';
const key = 'household-state';

export const emptyHouseholds = (): HouseholdStore => ({
  version: 1,
  revision: null,
  profiles: [],
  privacy: { cloudConsent: null },
});

export class HouseholdConflict extends Error {}
export class HouseholdStorageError extends Error {}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(collection);
    request.onerror = () => reject(new HouseholdStorageError());
    request.onblocked = () => reject(new HouseholdStorageError());
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
  });
}

function transaction<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  operation: (
    store: IDBObjectStore,
    done: (result: T) => void,
    fail: (error: Error) => void,
  ) => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(collection, mode);
    let result: T;
    let failure: Error | undefined;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure ?? new HouseholdStorageError());
    operation(
      tx.objectStore(collection),
      (value) => {
        result = value;
      },
      (error) => {
        failure = error;
        tx.abort();
      },
    );
  }).finally(() => db.close());
}

function parse(value: unknown): HouseholdStore {
  if (value === undefined) return emptyHouseholds();
  const result = HouseholdStore.safeParse(value);
  if (!result.success) throw new HouseholdStorageError();
  return result.data;
}

export async function readHouseholds() {
  return transaction<HouseholdStore>(await openDatabase(), 'readonly', (store, done, fail) => {
    const get = store.get(key);
    get.onsuccess = () => {
      try {
        done(parse(get.result));
      } catch {
        fail(new HouseholdStorageError());
      }
    };
  });
}

export async function persistHouseholds(next: HouseholdStore) {
  const validated = HouseholdStore.parse({ ...next, revision: crypto.randomUUID() });
  return transaction<HouseholdStore>(await openDatabase(), 'readwrite', (store, done, fail) => {
    const get = store.get(key);
    get.onsuccess = () => {
      try {
        if (parse(get.result).revision !== next.revision) {
          fail(new HouseholdConflict());
          return;
        }
        store.put(validated, key);
        done(validated);
      } catch {
        fail(new HouseholdStorageError());
      }
    };
  });
}

export async function eraseHouseholds() {
  const reset = { ...emptyHouseholds(), revision: crypto.randomUUID() };
  return transaction<HouseholdStore>(await openDatabase(), 'readwrite', (store, done) => {
    store.put(reset, key);
    done(reset);
  });
}
