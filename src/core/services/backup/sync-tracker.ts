import type { IStorageAdapter } from '../../storage/adapter';

const LAST_EXPORT_KEY = 'lexideck.sync.lastExportAt';

function readLocalStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Returns the epoch ms when the teacher last exported a backup/sync pack. */
export function getLastExportAt(): number | null {
  const store = readLocalStorage();
  if (store === null) return null;
  const raw = store.getItem(LAST_EXPORT_KEY);
  if (raw === null) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** Records a successful export timestamp locally on this device. */
export function recordExportCompleted(at: number = Date.now()): void {
  const store = readLocalStorage();
  if (store === null) return;
  try {
    store.setItem(LAST_EXPORT_KEY, String(at));
  } catch {
    // Storage quota or privacy mode must never fail an already completed export.
  }
}

export interface PendingChangeCounts {
  materials: number;
  memoryEvents: number;
  total: number;
}

/** Counts materials and memory events changed strictly after `since`. */
export async function countPendingChanges(
  storage: IStorageAdapter,
  since: number | null,
): Promise<PendingChangeCounts> {
  const [materials, events] = await Promise.all([
    storage.listMaterials(),
    storage.queryMemoryEvents(since !== null ? { since: since + 1 } : {}),
  ]);
  const changedMaterials =
    since === null ? materials.length : materials.filter((item) => item.updatedAt > since).length;
  return {
    materials: changedMaterials,
    memoryEvents: events.length,
    total: changedMaterials + events.length,
  };
}
