import { CompletedAction, impactId } from '@aerosathi/contracts';

const name = 'aerosathi-completed-activities';
const store = 'confirmed';
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('blocked'));
  });
}
async function transaction<T>(
  mode: IDBTransactionMode,
  operation: (table: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const request = operation(tx.objectStore(store));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(request.error ?? tx.error);
    });
  } finally {
    db.close();
  }
}
export async function loadImpact() {
  const rows: unknown[] = await transaction('readonly', (table) => table.getAll());
  return rows
    .map((row) => CompletedAction.parse(row))
    .sort((a, b) => impactId(b).localeCompare(impactId(a)));
}
export async function addImpact(input: CompletedAction) {
  const action = CompletedAction.parse(input);
  await transaction('readwrite', (table) => table.add(action, impactId(action)));
}
export const removeImpact = (key: string) => transaction('readwrite', (table) => table.delete(key));
export const clearImpact = () => transaction('readwrite', (table) => table.clear());
