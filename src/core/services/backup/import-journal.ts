import type { IStorageAdapter } from '../../storage/adapter';
import type { ClassProfile, Material, MediaAsset, MemoryEvent } from '../../schema';

/**
 * Undo journal for `.zip` imports.
 *
 * `IStorageAdapter` has no cross-table transaction, so an import captures the
 * pre-import state of every record it may touch and, if any write fails,
 * restores it record by record. Memory events are journaled as a full
 * snapshot because `upsertQuestionResult` may overwrite a row whose id differs
 * from the imported one (natural-key upsert).
 */
export interface ImportJournal {
  classes: Map<string, ClassProfile | undefined>;
  materials: Map<string, Material | undefined>;
  media: Map<string, MediaAsset | undefined>;
  events: Map<string, MemoryEvent>;
  /** Locally corrupted event ids: if the import overwrote them with valid data, keep it. */
  corruptEventIds: Set<string>;
}

export interface ImportTargets {
  classIds: readonly string[];
  materialIds: readonly string[];
  mediaIds: readonly string[];
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Reads the current state of every record the import will write.
 *
 * Locally corrupted rows (quarantined, or failing a single get) are not
 * journaled: their raw form cannot be restored through the validating
 * adapter, so if the import overwrites them with valid backup data, a later
 * rollback keeps that repaired version instead of deleting the row.
 */
export async function createImportJournal(
  storage: IStorageAdapter,
  targets: ImportTargets,
): Promise<ImportJournal> {
  const existingClasses = new Map(
    (await storage.listClasses()).map((profile) => [profile.id, profile] as const),
  );
  const events = new Map(
    (await storage.queryMemoryEvents({})).map((event) => [event.id, event] as const),
  );
  const quarantined = storage.listQuarantined?.() ?? [];
  const corruptIds = (table: string): Set<string> =>
    new Set(quarantined.filter((record) => record.table === table).map((record) => record.id));
  const corruptClassIds = corruptIds('class_profiles');

  const classes = new Map<string, ClassProfile | undefined>();
  for (const id of targets.classIds) {
    if (!corruptClassIds.has(id)) classes.set(id, existingClasses.get(id));
  }

  const materials = new Map<string, Material | undefined>();
  for (const id of targets.materialIds) {
    try {
      materials.set(id, await storage.getMaterial(id));
    } catch {
      // Corrupted local row: not journaled (see above).
    }
  }

  const media = new Map<string, MediaAsset | undefined>();
  for (const id of targets.mediaIds) {
    try {
      media.set(id, await storage.getMediaAsset(id));
    } catch {
      // Corrupted local row: not journaled (see above).
    }
  }

  return { classes, materials, media, events, corruptEventIds: corruptIds('memory_events') };
}

async function attempt(failures: string[], label: string, run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } catch (error) {
    failures.push(`${label}：${describe(error)}`);
  }
}

/**
 * Restores the journaled state. Order matters: materials first (deleting a
 * new material cascades its media/annotations), then media, classes and
 * finally memory events, so anything a cascade removed is put back.
 * Returns the records that could not be restored (empty = full rollback).
 */
export async function rollbackImport(
  storage: IStorageAdapter,
  journal: ImportJournal,
): Promise<string[]> {
  const failures: string[] = [];

  for (const [id, previous] of journal.materials) {
    await attempt(failures, `资料 ${id}`, () =>
      previous === undefined ? storage.deleteMaterial(id) : storage.saveMaterial(previous),
    );
  }
  for (const [id, previous] of journal.media) {
    await attempt(failures, `音频 ${id}`, () =>
      previous === undefined ? storage.deleteMediaAsset(id) : storage.saveMediaAsset(previous),
    );
  }
  for (const [id, previous] of journal.classes) {
    await attempt(failures, `班级 ${id}`, () =>
      previous === undefined ? storage.deleteClass(id) : storage.saveClass(previous),
    );
  }

  let current: MemoryEvent[] = [];
  try {
    current = await storage.queryMemoryEvents({});
  } catch (error) {
    failures.push(`记忆记录：${describe(error)}`);
    return failures;
  }
  const currentById = new Map(current.map((event) => [event.id, event] as const));
  for (const event of current) {
    if (!journal.events.has(event.id) && !journal.corruptEventIds.has(event.id)) {
      await attempt(failures, `记忆记录 ${event.id}`, () => storage.deleteMemoryEvent(event.id));
    }
  }
  for (const [id, previous] of journal.events) {
    const now = currentById.get(id);
    if (now !== undefined && JSON.stringify(now) === JSON.stringify(previous)) continue;
    await attempt(failures, `记忆记录 ${id}`, () => storage.appendMemoryEvent(previous));
  }
  return failures;
}
