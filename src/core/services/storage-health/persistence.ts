/**
 * Browser storage durability (StorageManager API).
 *
 * All LexiDeck data lives in IndexedDB. Without a persistence grant the
 * browser may evict it under storage pressure ("best-effort" bucket), which
 * would silently wipe a teacher's long-term class memory. This service asks
 * for the grant once and reports the honest result; it never pretends a grant
 * exists. Pure TypeScript, no React.
 */

export type PersistenceState = 'persisted' | 'not-persisted' | 'unsupported';

export interface StorageHealth {
  state: PersistenceState;
  /** Bytes used by this origin, when the browser reports it. */
  usageBytes?: number;
  /** Approximate quota for this origin, when the browser reports it. */
  quotaBytes?: number;
}

/** Minimal structural subset of `StorageManager`, injectable for tests. */
export interface StorageManagerLike {
  persisted?: () => Promise<boolean>;
  persist?: () => Promise<boolean>;
  estimate?: () => Promise<{ usage?: number; quota?: number }>;
}

function defaultManager(): StorageManagerLike | undefined {
  if (typeof navigator === 'undefined') return undefined;
  const manager = (navigator as Navigator & { storage?: StorageManagerLike }).storage;
  return manager ?? undefined;
}

async function readEstimate(
  manager: StorageManagerLike,
): Promise<Pick<StorageHealth, 'usageBytes' | 'quotaBytes'>> {
  if (typeof manager.estimate !== 'function') return {};
  try {
    const estimate = await manager.estimate();
    const result: Pick<StorageHealth, 'usageBytes' | 'quotaBytes'> = {};
    if (typeof estimate.usage === 'number' && Number.isFinite(estimate.usage)) {
      result.usageBytes = estimate.usage;
    }
    if (typeof estimate.quota === 'number' && Number.isFinite(estimate.quota)) {
      result.quotaBytes = estimate.quota;
    }
    return result;
  } catch {
    // Estimates are informational only; a failure must not hide the grant state.
    return {};
  }
}

/**
 * Checks the persistence grant and requests it when missing. Never throws:
 * API errors are reported as `not-persisted`, a missing API as `unsupported`.
 */
export async function ensurePersistentStorage(
  manager: StorageManagerLike | undefined = defaultManager(),
): Promise<StorageHealth> {
  if (manager === undefined || typeof manager.persist !== 'function') {
    return { state: 'unsupported' };
  }
  let granted = false;
  try {
    const already = typeof manager.persisted === 'function' ? await manager.persisted() : false;
    granted = already === true ? true : (await manager.persist()) === true;
  } catch {
    granted = false;
  }
  const estimate = await readEstimate(manager);
  return { state: granted ? 'persisted' : 'not-persisted', ...estimate };
}

let cached: Promise<StorageHealth> | null = null;

/**
 * App-wide single-flight wrapper: boot requests the grant once, and UI panels
 * read the same result instead of re-prompting (Firefox shows a prompt).
 */
export function getStorageHealth(): Promise<StorageHealth> {
  if (cached === null) {
    cached = ensurePersistentStorage();
  }
  return cached;
}

/** Formats a byte count for teacher-facing copy (MB / GB, one decimal). */
export function formatBytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  return `${mb.toFixed(1)} MB`;
}
