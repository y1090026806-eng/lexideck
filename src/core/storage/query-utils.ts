import type { Material } from '../schema/material';
import type { MediaAsset } from '../schema/media';
import type { ClassProfile, MemoryEvent } from '../schema/memory';
import type { MemoryQueryFilter } from './adapter';

/**
 * Pure, dependency-free ordering / filtering helpers shared by the storage
 * layer. Kept in a separate module so `dexie-adapter.ts` stays well under the
 * 300-line redline and these rules can be unit-tested without IndexedDB.
 *
 * Ordering contract (documented on `DexieStorageAdapter`):
 * - materials: newest first — `updatedAt` desc, `createdAt` desc, `id` asc
 * - class profiles: `createdAt` asc, `id` asc
 * - media assets: `createdAt` asc, `id` asc
 * - memory events: event timestamp asc, `id` asc
 */

/** Locale-independent, deterministic id ordering (final tie-breaker). */
export function compareIds(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function compareMaterials(a: Material, b: Material): number {
  return (
    b.updatedAt - a.updatedAt ||
    b.createdAt - a.createdAt ||
    compareIds(a.id, b.id)
  );
}

export function compareClassProfiles(a: ClassProfile, b: ClassProfile): number {
  return a.createdAt - b.createdAt || compareIds(a.id, b.id);
}

export function compareMediaAssets(a: MediaAsset, b: MediaAsset): number {
  return a.createdAt - b.createdAt || compareIds(a.id, b.id);
}

/** QUESTION_RESULT is timestamped by `updatedAt`; all other events use `createdAt`. */
export function eventTimestamp(event: MemoryEvent): number {
  return event.type === 'QUESTION_RESULT' ? event.updatedAt : event.createdAt;
}

export function compareEvents(a: MemoryEvent, b: MemoryEvent): number {
  return eventTimestamp(a) - eventTimestamp(b) || compareIds(a.id, b.id);
}

/**
 * AND-matches every provided filter field. `since` is inclusive and compares
 * against `eventTimestamp` (see above). `lemma` only exists on WORD_LOOKUP
 * events in the schema, so other event types never match a lemma filter.
 */
export function matchesFilter(event: MemoryEvent, filter: MemoryQueryFilter): boolean {
  if (filter.classId !== undefined && event.classId !== filter.classId) return false;
  if (filter.materialId !== undefined && event.materialId !== filter.materialId) return false;
  if (filter.type !== undefined && event.type !== filter.type) return false;
  if (filter.lemma !== undefined) {
    if (event.type !== 'WORD_LOOKUP' || event.lemma !== filter.lemma) return false;
  }
  if (filter.since !== undefined && eventTimestamp(event) < filter.since) return false;
  return true;
}

/**
 * `db.table()` throws when the schema has no such table (e.g. a plain Dexie
 * instance without the optional `meta` store). Only that case is treated as
 * "table absent"; real database errors still propagate.
 */
export function isMissingTableError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const name = (error as { name?: unknown }).name;
  return name === 'InvalidTableError' || name === 'NotFoundError';
}
