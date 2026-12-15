import { createContext, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';
import type { IStorageAdapter } from '../core/storage/adapter';
import { DexieStorageAdapter } from '../core/storage/dexie-adapter';
import { createLexiDeckDB } from '../core/storage/dexie-db';

/**
 * Application-level storage wiring.
 *
 * Pages never import Dexie directly: they read the `IStorageAdapter` from this
 * context. The default browser adapter uses the real IndexedDB database; tests
 * inject an isolated `DexieStorageAdapter` (or an in-memory adapter) through
 * `<StorageProvider storage={...}>` / `<App storage={...}>`.
 */

let defaultAdapter: IStorageAdapter | null = null;

/** Create a fresh adapter over a named IndexedDB database. */
export function createStorageAdapter(dbName?: string): DexieStorageAdapter {
  const db = createLexiDeckDB(dbName);
  return new DexieStorageAdapter(db);
}

/** Browser singleton used by the production app (one connection per tab). */
export function getDefaultStorage(): IStorageAdapter {
  if (defaultAdapter === null) {
    defaultAdapter = createStorageAdapter();
  }
  return defaultAdapter;
}

export interface StorageProviderProps {
  storage?: IStorageAdapter;
  children: ReactNode;
}

const StorageContext = createContext<IStorageAdapter | null>(null);

export function StorageProvider({ storage, children }: StorageProviderProps): ReactNode {
  const adapter = useMemo(() => storage ?? getDefaultStorage(), [storage]);
  return <StorageContext.Provider value={adapter}>{children}</StorageContext.Provider>;
}

/** Resolve the app storage adapter; throws when used outside the provider. */
export function useStorage(): IStorageAdapter {
  const storage = useContext(StorageContext);
  if (storage === null) {
    throw new Error('useStorage 必须在 <StorageProvider> 内使用。');
  }
  return storage;
}
