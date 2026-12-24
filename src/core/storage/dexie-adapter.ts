import type Dexie from 'dexie';
import type { Table } from 'dexie';
import {
  migrateClassProfile,
  migrateMaterial,
  migrateMediaAsset,
  migrateMemoryEvent,
} from '../schema/migrations';
import type { Material } from '../schema/material';
import type { MediaAsset } from '../schema/media';
import type { ClassProfile, MemoryEvent } from '../schema/memory';
import type {
  IStorageAdapter,
  MemoryQueryFilter,
  QuestionResultEvent,
  StorageMetaStore,
} from './adapter';
import { createMetaRecord, type MetaRecord } from './dexie-db';
import { QuarantineLog, type QuarantinedRecord } from './quarantine';
import {
  compareClassProfiles,
  compareEvents,
  compareMaterials,
  compareMediaAssets,
  isMissingTableError,
  matchesFilter,
} from './query-utils';

/**
 * Dexie-backed `IStorageAdapter`.
 *
 * Every read goes through `migrateMaterial` / `migrateClassProfile` /
 * `migrateMemoryEvent` / `migrateMediaAsset`, so legacy records are upgraded
 * and stamped with `schemaVersion`; every write is migrated and validated
 * before it reaches IndexedDB. Caller input is never mutated.
 *
 * Deterministic ordering:
 * - `listMaterials`: newest first — `updatedAt` desc, `createdAt` desc, `id` asc
 * - `listClasses`: `createdAt` asc, `id` asc
 * - `listMediaByMaterial`: `createdAt` asc, `id` asc
 * - `queryMemoryEvents`: event timestamp asc (`updatedAt` for QUESTION_RESULT,
 *   `createdAt` otherwise), `id` asc
 *
 * Blueprint §5.1 names are primary; the old class names and `listMediaAssets`
 * stay as concrete-only aliases (not in `IStorageAdapter`).
 */
export class DexieStorageAdapter implements IStorageAdapter, StorageMetaStore {
  readonly db: Dexie;
  readonly dbName: string;
  private readonly quarantine = new QuarantineLog();

  constructor(db: Dexie, dbName: string = db.name) {
    this.db = db;
    this.dbName = dbName;
  }

  /**
   * Rows skipped by list reads because they failed migration/validation.
   * They remain untouched in IndexedDB; see `quarantine.ts`.
   */
  listQuarantined(): QuarantinedRecord[] {
    return this.quarantine.list();
  }

  /** Releases the underlying Dexie/IndexedDB connection. */
  close(): void {
    this.db.close();
  }

  // --- Materials ---------------------------------------------------------

  async getMaterial(id: string): Promise<Material | undefined> {
    const raw = await this.db.table<Material, string>('materials').get(id);
    return raw === undefined ? undefined : migrateMaterial(raw);
  }

  async listMaterials(): Promise<Material[]> {
    const raw = await this.db.table<Material, string>('materials').toArray();
    return this.quarantine.migrateAll('materials', raw, migrateMaterial).sort(compareMaterials);
  }

  async saveMaterial(material: Material): Promise<void> {
    const migrated = migrateMaterial(material);
    await this.db.table<Material, string>('materials').put(migrated);
    this.quarantine.resolve('materials', migrated.id);
  }

  /**
   * Deletes a material and, in one readwrite transaction over `materials`,
   * `media_assets` and `memory_events`: all of its media assets and only its
   * `ANNOTATION` memory events. `WORD_LOOKUP`, `QUESTION_RESULT` and
   * `SAVED_SENTENCE` are long-term assets and are preserved. Cascade cleanup
   * does not depend on the material row still existing, so orphaned media and
   * annotation rows for `id` are removed too; an unknown id with no related
   * rows is a safe no-op.
   */
  async deleteMaterial(id: string): Promise<void> {
    await this.db.transaction(
      'rw',
      'materials',
      'media_assets',
      'memory_events',
      async () => {
        const materials = this.db.table<Material, string>('materials');
        await materials.delete(id);

        const media = this.db.table<MediaAsset, string>('media_assets');
        const mediaKeys = await media.where('materialId').equals(id).primaryKeys();
        if (mediaKeys.length > 0) {
          await media.bulkDelete(mediaKeys);
        }

        const memory = this.db.table<MemoryEvent, string>('memory_events');
        const events = await memory.where('materialId').equals(id).toArray();
        const annotationIds = events
          .filter((event) => event.type === 'ANNOTATION')
          .map((event) => event.id);
        if (annotationIds.length > 0) {
          await memory.bulkDelete(annotationIds);
        }
      },
    );
    this.quarantine.resolve('materials', id);
  }

  // --- Class profiles ----------------------------------------------------

  async listClasses(): Promise<ClassProfile[]> {
    const raw = await this.db.table<ClassProfile, string>('class_profiles').toArray();
    return this.quarantine
      .migrateAll('class_profiles', raw, migrateClassProfile)
      .sort(compareClassProfiles);
  }

  async saveClass(profile: ClassProfile): Promise<void> {
    const migrated = migrateClassProfile(profile);
    await this.db.table<ClassProfile, string>('class_profiles').put(migrated);
    this.quarantine.resolve('class_profiles', migrated.id);
  }

  /** Deletes only the class profile; memory events remain long-term assets. */
  async deleteClass(id: string): Promise<void> {
    await this.db.table<ClassProfile, string>('class_profiles').delete(id);
    this.quarantine.resolve('class_profiles', id);
  }

  // --- Concrete-only class aliases (not part of IStorageAdapter) ----------

  async getClassProfile(id: string): Promise<ClassProfile | undefined> {
    const raw = await this.db.table<ClassProfile, string>('class_profiles').get(id);
    return raw === undefined ? undefined : migrateClassProfile(raw);
  }

  listClassProfiles(): Promise<ClassProfile[]> { return this.listClasses(); }

  saveClassProfile(profile: ClassProfile): Promise<void> { return this.saveClass(profile); }

  deleteClassProfile(id: string): Promise<void> { return this.deleteClass(id); }

  // --- Long-term memory events -------------------------------------------

  async appendMemoryEvent(event: MemoryEvent): Promise<void> {
    const migrated = migrateMemoryEvent(event);
    await this.db.table<MemoryEvent, string>('memory_events').put(migrated);
    this.quarantine.resolve('memory_events', migrated.id);
  }

  /**
   * Returns events matching every provided filter field (AND), ordered
   * chronologically by event timestamp then id. `since` is inclusive and is
   * compared against `updatedAt` for QUESTION_RESULT, `createdAt` otherwise.
   * An empty filter returns all events. Every returned record is migrated.
   */
  async queryMemoryEvents(filter: MemoryQueryFilter = {}): Promise<MemoryEvent[]> {
    const raw = await this.memoryCandidates(filter);
    return this.quarantine
      .migrateAll('memory_events', raw, migrateMemoryEvent)
      .filter((event) => matchesFilter(event, filter))
      .sort(compareEvents);
  }

  /**
   * Inserts or updates a `QUESTION_RESULT` by its natural key
   * `(classId, materialId, blockId, questionId)`. The first event's `id` is
   * preserved on update; a non-QUESTION_RESULT event is rejected.
   */
  async upsertQuestionResult(event: QuestionResultEvent): Promise<void> {
    const migrated = migrateMemoryEvent(event);
    if (migrated.type !== 'QUESTION_RESULT') {
      throw new TypeError(
        `upsertQuestionResult requires a QUESTION_RESULT event; received ${migrated.type}`,
      );
    }
    const incoming: QuestionResultEvent = migrated;

    await this.db.transaction('rw', 'memory_events', async () => {
      const table = this.db.table<MemoryEvent, string>('memory_events');
      const existing = await table
        .where('[classId+materialId]')
        .equals([incoming.classId, incoming.materialId])
        .filter(
          (candidate) =>
            candidate.type === 'QUESTION_RESULT' &&
            candidate.blockId === incoming.blockId &&
            candidate.questionId === incoming.questionId,
        )
        .first();
      // Validate the row we are about to replace: a future-version (or
      // malformed) same-key row must fail loudly instead of being downgraded
      // to the incoming version. Legacy rows migrate to v1 and keep their id.
      const existingMigrated =
        existing === undefined ? undefined : migrateMemoryEvent(existing);
      const persisted: QuestionResultEvent =
        existingMigrated === undefined ? incoming : { ...incoming, id: existingMigrated.id };
      await table.put(persisted);
    });
  }

  /** Deletes one memory event by id; a missing id is a safe no-op. */
  async deleteMemoryEvent(id: string): Promise<void> {
    await this.db.table<MemoryEvent, string>('memory_events').delete(id);
    this.quarantine.resolve('memory_events', id);
  }

  /**
   * Narrows candidates with the best available index; every filter field is
   * still re-checked on the migrated events, so index choice never changes
   * the result set.
   */
  private async memoryCandidates(filter: MemoryQueryFilter): Promise<MemoryEvent[]> {
    const table = this.db.table<MemoryEvent, string>('memory_events');
    const { classId, materialId, type, lemma } = filter;
    if (classId !== undefined && type !== undefined) {
      return table.where('[classId+type]').equals([classId, type]).toArray();
    }
    if (classId !== undefined && materialId !== undefined) {
      return table.where('[classId+materialId]').equals([classId, materialId]).toArray();
    }
    if (classId !== undefined && lemma !== undefined) {
      return table.where('[classId+lemma]').equals([classId, lemma]).toArray();
    }
    if (classId !== undefined) {
      return table.where('classId').equals(classId).toArray();
    }
    if (materialId !== undefined) {
      return table.where('materialId').equals(materialId).toArray();
    }
    if (type !== undefined) {
      return table.where('type').equals(type).toArray();
    }
    return table.toArray();
  }

  // --- Media assets ------------------------------------------------------

  async saveMediaAsset(asset: MediaAsset): Promise<void> {
    const migrated = migrateMediaAsset(asset);
    await this.db.table<MediaAsset, string>('media_assets').put(migrated);
    this.quarantine.resolve('media_assets', migrated.id);
  }

  async getMediaAsset(id: string): Promise<MediaAsset | undefined> {
    const raw = await this.db.table<MediaAsset, string>('media_assets').get(id);
    return raw === undefined ? undefined : migrateMediaAsset(raw);
  }

  async listMediaByMaterial(materialId: string): Promise<MediaAsset[]> {
    const raw = await this.db
      .table<MediaAsset, string>('media_assets')
      .where('materialId')
      .equals(materialId)
      .toArray();
    return this.quarantine
      .migrateAll('media_assets', raw, migrateMediaAsset)
      .sort(compareMediaAssets);
  }

  listMediaAssets(materialId: string): Promise<MediaAsset[]> { return this.listMediaByMaterial(materialId); }

  async deleteMediaAsset(id: string): Promise<void> {
    await this.db.table<MediaAsset, string>('media_assets').delete(id);
    this.quarantine.resolve('media_assets', id);
  }

  // --- Meta (seed marker / future backup manifests) ----------------------

  async getMeta(key: string): Promise<unknown | undefined> {
    const table = this.metaTable();
    if (table === null) return undefined;
    const record = await table.get(key);
    return record?.value;
  }

  async setMeta(key: string, value: unknown): Promise<void> {
    const table = this.metaTable();
    if (table === null) return;
    await table.put(createMetaRecord(key, value));
  }

  async deleteMeta(key: string): Promise<void> {
    const table = this.metaTable();
    if (table === null) return;
    await table.delete(key);
  }

  /** `null` when the schema has no `meta` table (meta behaves as a no-op). */
  private metaTable(): Table<MetaRecord, string> | null {
    try {
      return this.db.table<MetaRecord, string>('meta');
    } catch (error) {
      if (isMissingTableError(error)) return null;
      throw error;
    }
  }
}
