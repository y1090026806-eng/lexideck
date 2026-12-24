/**
 * Read-side quarantine for corrupted IndexedDB rows.
 *
 * A single row that fails migration/Zod validation must never make a whole
 * list read throw: that would block app boot and every backup export. List
 * reads skip such rows and record them here instead. The raw row is NEVER
 * deleted or rewritten by the quarantine — it stays in IndexedDB untouched so
 * it can be exported and repaired later. An entry is resolved as soon as the
 * same id is successfully saved or deleted.
 */

export type QuarantineTable = 'materials' | 'class_profiles' | 'memory_events' | 'media_assets';

export interface QuarantinedRecord {
  table: QuarantineTable;
  /** Row id, or `#<index>` when the raw row has no usable string id. */
  id: string;
  /** Validation / migration error message. */
  detail: string;
  /** The untouched raw row as read from IndexedDB. */
  raw: unknown;
}

function rawId(raw: unknown, index: number): string {
  if (typeof raw === 'object' && raw !== null) {
    const id = (raw as { id?: unknown }).id;
    if (typeof id === 'string' && id !== '') return id;
  }
  return `#${index}`;
}

export class QuarantineLog {
  private readonly entries = new Map<string, QuarantinedRecord>();

  /** Migrates every row; failing rows are recorded and skipped, never thrown. */
  migrateAll<T>(table: QuarantineTable, rows: readonly unknown[], migrate: (raw: unknown) => T): T[] {
    const result: T[] = [];
    rows.forEach((raw, index) => {
      try {
        result.push(migrate(raw));
      } catch (error) {
        const id = rawId(raw, index);
        const detail = error instanceof Error ? error.message : String(error);
        this.entries.set(`${table}:${id}`, { table, id, detail, raw });
      }
    });
    return result;
  }

  /** Marks a row as no longer corrupted (it was overwritten or deleted). */
  resolve(table: QuarantineTable, id: string): void {
    this.entries.delete(`${table}:${id}`);
  }

  list(): QuarantinedRecord[] {
    return [...this.entries.values()];
  }
}
