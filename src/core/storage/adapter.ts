import type { Material } from '../schema/material';
import type { MediaAsset } from '../schema/media';
import type { ClassProfile, MemoryEvent } from '../schema/memory';
import type { QuarantinedRecord } from './quarantine';

export type {
  ClassProfile,
  Material,
  MediaAsset,
  MemoryEvent,
  QuarantinedRecord,
};

/** A `QUESTION_RESULT` event is upserted by its natural question key. */
export type QuestionResultEvent = Extract<
  MemoryEvent,
  { type: 'QUESTION_RESULT' }
>;

/**
 * Storage metadata used by the seed/bootstrap flow and (later) backup
 * manifests. It lives in the separate `meta` table so that business entities
 * stay exactly as specified in the blueprint.
 */
export interface StorageMetaStore {
  getMeta(key: string): Promise<unknown | undefined>;
  setMeta(key: string, value: unknown): Promise<void>;
  deleteMeta(key: string): Promise<void>;
}

/** Metadata describing the active storage backend (when exposed). */
export interface StorageBackendInfo {
  kind: 'indexeddb' | 'file-server';
  dataDir?: string;
  snapshotCount?: number;
  updatedAt?: number | null;
}

/**
 * The only storage contract the rest of the app may depend on. React UI code
 * and services must never touch Dexie directly.
 *
 * Method names follow blueprint §5.1: class profiles use
 * `listClasses`/`saveClass`/`deleteClass`, media is read with
 * `listMediaByMaterial(materialId)`, and memory events can be removed with
 * `deleteMemoryEvent(id)`.
 *
 * Ordering is not specified by the blueprint; the Dexie adapter keeps it
 * deterministic (materials newest-first, classes/media/events chronological).
 */
export interface IStorageAdapter {
  /** Optional discriminator identifying the backing persistence engine. */
  readonly backendKind?: 'indexeddb' | 'file-server';

  getMaterial(id: string): Promise<Material | undefined>;
  listMaterials(): Promise<Material[]>;
  saveMaterial(material: Material): Promise<void>;
  deleteMaterial(id: string): Promise<void>;

  listClasses(): Promise<ClassProfile[]>;
  saveClass(profile: ClassProfile): Promise<void>;
  deleteClass(id: string): Promise<void>;

  appendMemoryEvent(event: MemoryEvent): Promise<void>;
  queryMemoryEvents(filter: MemoryQueryFilter): Promise<MemoryEvent[]>;
  upsertQuestionResult(event: QuestionResultEvent): Promise<void>;
  deleteMemoryEvent(id: string): Promise<void>;

  saveMediaAsset(asset: MediaAsset): Promise<void>;
  getMediaAsset(id: string): Promise<MediaAsset | undefined>;
  listMediaByMaterial(materialId: string): Promise<MediaAsset[]>;
  deleteMediaAsset(id: string): Promise<void>;

  /** Optional capability: adapters without a meta store may omit these. */
  getMeta?(key: string): Promise<unknown | undefined>;
  setMeta?(key: string, value: unknown): Promise<void>;
  deleteMeta?(key: string): Promise<void>;

  /**
   * Optional capability: rows that list reads skipped because they failed
   * validation. They stay untouched in storage (never auto-deleted).
   */
  listQuarantined?(): QuarantinedRecord[];

  /** Optional capability: exposes file-server location and snapshot count. */
  getBackendInfo?(): Promise<StorageBackendInfo | null>;

  /** Optional capability: persists a safety snapshot before risky operations. */
  createSnapshot?(reason?: string): Promise<void>;
}

/**
 * Filter for `queryMemoryEvents`. All provided fields are AND-combined.
 * `since` is inclusive and compared against the event's timestamp
 * (`updatedAt` for QUESTION_RESULT, `createdAt` for every other event).
 */
export interface MemoryQueryFilter {
  classId?: string;
  materialId?: string;
  type?: MemoryEvent['type'];
  lemma?: string;
  since?: number;
}
