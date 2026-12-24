import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { IStorageAdapter } from '../core/storage/adapter';
import { DexieStorageAdapter } from '../core/storage/dexie-adapter';
import { createLexiDeckDB } from '../core/storage/dexie-db';
import {
  FileServerStorageAdapter,
  probeLocalFileStore,
} from '../core/storage/http-file-adapter';

/**
 * Application-level storage wiring.
 *
 * Pages never import Dexie directly: they read the `IStorageAdapter` from this
 * context. In production (no injected `storage` prop) we probe the local
 * loopback file-store service once: when reachable, data persists directly in
 * plain `data/` files on disk/USB; otherwise we transparently fall back to the
 * browser's IndexedDB (`DexieStorageAdapter`). Tests inject an adapter through
 * `<StorageProvider storage={...}>` / `<App storage={...}>` and never probe.
 */

let defaultAdapter: IStorageAdapter | null = null;
let defaultAdapterPromise: Promise<IStorageAdapter> | null = null;

/** Create a fresh IndexedDB adapter over a named database. */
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

function resolveDefaultStorage(): Promise<IStorageAdapter> {
  if (defaultAdapterPromise === null) {
    defaultAdapterPromise = probeLocalFileStore().then((available) => {
      if (available) {
        defaultAdapter = new FileServerStorageAdapter();
      } else {
        defaultAdapter = getDefaultStorage();
      }
      return defaultAdapter;
    });
  }
  return defaultAdapterPromise;
}

export interface StorageProviderProps {
  storage?: IStorageAdapter;
  children: ReactNode;
}

const StorageContext = createContext<IStorageAdapter | null>(null);

export function StorageProvider({ storage, children }: StorageProviderProps): ReactNode {
  const [resolved, setResolved] = useState<IStorageAdapter | null>(
    () => storage ?? defaultAdapter,
  );

  useEffect(() => {
    if (storage !== undefined) {
      setResolved(storage);
      return undefined;
    }
    let cancelled = false;
    void resolveDefaultStorage().then((adapter) => {
      if (!cancelled) setResolved(adapter);
    });
    return () => {
      cancelled = true;
    };
  }, [storage]);

  if (resolved === null) {
    return (
      <div
        data-testid="app-loading"
        role="status"
        className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-slate-600"
      >
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
          <span
            aria-hidden="true"
            className="h-4 w-4 animate-spin rounded-full border-2 border-sky-500 border-t-transparent"
          />
          <span className="text-sm">正在连接本地资料库…</span>
        </div>
      </div>
    );
  }

  return <StorageContext.Provider value={resolved}>{children}</StorageContext.Provider>;
}

/** Resolve the app storage adapter; throws when used outside the provider. */
export function useStorage(): IStorageAdapter {
  const storage = useContext(StorageContext);
  if (storage === null) {
    throw new Error('useStorage 必须在 <StorageProvider> 内使用。');
  }
  return storage;
}
