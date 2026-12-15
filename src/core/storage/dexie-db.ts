import Dexie, { type Table } from 'dexie';
import { CURRENT_SCHEMA_VERSION } from '../schema/common';
import type { Material } from '../schema/material';
import type { MediaAsset } from '../schema/media';
import type { ClassProfile, MemoryEvent } from '../schema/memory';

export const LEXIDECK_DB_NAME = 'lexideck';
export const LEXIDECK_DB_VERSION = 1;

/**
 * Indexes follow blueprint §5.2; the extra `meta` table is infrastructure for
 * the seed marker and only stores small JSON values. `meta` is not a business
 * entity and has no migration kind of its own.
 */
export const LEXIDECK_STORES = {
  materials: 'id, sourceType, *tags, createdAt, updatedAt',
  media_assets: 'id, materialId, mimeType, createdAt',
  class_profiles: 'id, name, createdAt',
  memory_events:
    'id, type, classId, materialId, [classId+type], [classId+materialId], [classId+lemma], [classId+knowledgeTag], createdAt',
  meta: 'key',
} as const;

export interface MetaRecord {
  key: string;
  value: unknown;
  schemaVersion: number;
  updatedAt: number;
}

/**
 * The single Dexie database. Only `DexieStorageAdapter` should use this class
 * in application code; UI and services go through `IStorageAdapter`.
 */
export class LexiDeckDB extends Dexie {
  materials!: Table<Material, string>;
  media_assets!: Table<MediaAsset, string>;
  class_profiles!: Table<ClassProfile, string>;
  memory_events!: Table<MemoryEvent, string>;
  meta!: Table<MetaRecord, string>;

  constructor(name: string = LEXIDECK_DB_NAME) {
    super(name);
    this.version(LEXIDECK_DB_VERSION).stores(LEXIDECK_STORES);
  }

  /** camelCase aliases for callers that prefer them; same tables. */
  get mediaAssets(): Table<MediaAsset, string> {
    return this.media_assets;
  }

  get classProfiles(): Table<ClassProfile, string> {
    return this.class_profiles;
  }

  get memoryEvents(): Table<MemoryEvent, string> {
    return this.memory_events;
  }
}

export type LexiDeckDatabase = LexiDeckDB;

export function createLexiDeckDB(name: string = LEXIDECK_DB_NAME): LexiDeckDB {
  return new LexiDeckDB(name);
}

export function createMetaRecord(
  key: string,
  value: unknown,
  updatedAt: number = Date.now(),
): MetaRecord {
  return {
    key,
    value,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    updatedAt,
  };
}
