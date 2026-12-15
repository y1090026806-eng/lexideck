import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import {
  DexieStorageAdapter,
  LEXIDECK_STORES,
  createLexiDeckDB,
} from '../index';
import type { Material } from '../../schema/material';
import type { MediaAsset } from '../../schema/media';
import type { ClassProfile, MemoryEvent } from '../../schema/memory';

/**
 * Shared fixtures and lifecycle helpers for the storage-layer tests.
 * Every test gets its own uniquely named IndexedDB database; `disposeHarnesses`
 * (registered in each test file's `afterEach`) deletes them again.
 */

export type RawRecord = Record<string, unknown>;

export type WordLookupEvent = Extract<MemoryEvent, { type: 'WORD_LOOKUP' }>;
export type QuestionResultEvent = Extract<MemoryEvent, { type: 'QUESTION_RESULT' }>;
export type SavedSentenceEvent = Extract<MemoryEvent, { type: 'SAVED_SENTENCE' }>;
export type AnnotationEvent = Extract<MemoryEvent, { type: 'ANNOTATION' }>;

/** Fixed base timestamp so ordering assertions are deterministic. */
export const T0 = 1_700_000_000_000;

export interface Harness {
  name: string;
  db: Dexie;
  adapter: DexieStorageAdapter;
}

const activeHarnesses: Harness[] = [];
let nameCounter = 0;

function randomToken(): string {
  const webCrypto = globalThis.crypto;
  if (webCrypto !== undefined && typeof webCrypto.randomUUID === 'function') {
    return webCrypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function uniqueDbName(label: string): string {
  nameCounter += 1;
  return `lexideck-test-${label}-${nameCounter}-${randomToken()}`;
}

/** Real `LexiDeckDB` + `DexieStorageAdapter`, tracked for cleanup. */
export function createHarness(label: string): Harness {
  const name = uniqueDbName(label);
  const db: Dexie = createLexiDeckDB(name);
  const adapter = new DexieStorageAdapter(db, name);
  const harness: Harness = { name, db, adapter };
  activeHarnesses.push(harness);
  return harness;
}

/** Plain `Dexie` instance with the LexiDeck stores (or a custom store map). */
export function createPlainHarness(
  label: string,
  stores: Record<string, string> = { ...LEXIDECK_STORES },
): Harness {
  const name = uniqueDbName(label);
  const db = new Dexie(name);
  db.version(1).stores(stores);
  const adapter = new DexieStorageAdapter(db, name);
  const harness: Harness = { name, db, adapter };
  activeHarnesses.push(harness);
  return harness;
}

/** The blueprint tables except the optional `meta` store. */
export function storesWithoutMeta(): Record<string, string> {
  return {
    materials: LEXIDECK_STORES.materials,
    media_assets: LEXIDECK_STORES.media_assets,
    class_profiles: LEXIDECK_STORES.class_profiles,
    memory_events: LEXIDECK_STORES.memory_events,
  };
}

/** Closes and deletes every database opened through the factories above. */
export async function disposeHarnesses(): Promise<void> {
  const pending = activeHarnesses.splice(0);
  for (const harness of pending) {
    harness.db.close();
    await harness.db.delete();
  }
}

// --- Raw table access (bypasses the adapter on purpose) -------------------

export async function putRaw(
  harness: Harness,
  table: string,
  raw: RawRecord,
): Promise<void> {
  await harness.db.table<RawRecord, string>(table).put(raw);
}

export async function readRaw(
  harness: Harness,
  table: string,
  key: string,
): Promise<RawRecord | undefined> {
  return harness.db.table<RawRecord, string>(table).get(key);
}

export async function countRows(
  harness: Harness,
  table: string,
): Promise<number> {
  return harness.db.table<RawRecord, string>(table).count();
}

// --- Entity fixtures ------------------------------------------------------

export function materialFixture(
  id: string,
  overrides: Partial<Material> = {},
): Material {
  return {
    schemaVersion: 1,
    id,
    title: `Material ${id}`,
    sourceType: 'custom',
    tags: [],
    contextVocab: [],
    blocks: [],
    createdAt: T0,
    updatedAt: T0,
    ...overrides,
  };
}

export function classProfileFixture(
  id: string,
  overrides: Partial<ClassProfile> = {},
): ClassProfile {
  return {
    schemaVersion: 1,
    id,
    name: `Class ${id}`,
    grade: '高一',
    createdAt: T0,
    ...overrides,
  };
}

export function wordLookupEvent(
  id: string,
  classId: string,
  materialId: string,
  createdAt: number,
  overrides: Partial<WordLookupEvent> = {},
): WordLookupEvent {
  return {
    schemaVersion: 1,
    id,
    type: 'WORD_LOOKUP',
    classId,
    materialId,
    blockId: 'b1',
    word: 'felt',
    lemma: 'feel',
    flaggedAsTricky: false,
    createdAt,
    ...overrides,
  };
}

export function questionResultEvent(
  id: string,
  classId: string,
  materialId: string,
  updatedAt: number,
  overrides: Partial<QuestionResultEvent> = {},
): QuestionResultEvent {
  return {
    schemaVersion: 1,
    id,
    type: 'QUESTION_RESULT',
    classId,
    materialId,
    blockId: 'b1',
    questionId: 'q1',
    questionNumber: '21',
    knowledgeTag: 'reading_detail',
    difficulty: 'critical',
    updatedAt,
    ...overrides,
  };
}

export function savedSentenceEvent(
  id: string,
  classId: string,
  materialId: string,
  createdAt: number,
  overrides: Partial<SavedSentenceEvent> = {},
): SavedSentenceEvent {
  return {
    schemaVersion: 1,
    id,
    type: 'SAVED_SENTENCE',
    classId,
    materialId,
    sentence: 'Not until the speech ended did he relax.',
    themeTags: [],
    createdAt,
    ...overrides,
  };
}

export function annotationEvent(
  id: string,
  classId: string,
  materialId: string,
  createdAt: number,
  overrides: Partial<AnnotationEvent> = {},
): AnnotationEvent {
  return {
    schemaVersion: 1,
    id,
    type: 'ANNOTATION',
    classId,
    materialId,
    blockId: 'b1',
    paragraphId: 'p1',
    startOffset: 4,
    endOffset: 16,
    style: 'highlight',
    color: 'yellow',
    createdAt,
    ...overrides,
  };
}

export function mediaFixture(
  id: string,
  materialId: string,
  createdAt: number,
  blob: Blob = new Blob(['audio'], { type: 'audio/mpeg' }),
  overrides: Partial<MediaAsset> = {},
): MediaAsset {
  return {
    schemaVersion: 1,
    id,
    materialId,
    fileName: `${id}.mp3`,
    mimeType: blob.type.length > 0 ? blob.type : 'application/octet-stream',
    blob,
    createdAt,
    ...overrides,
  };
}

// --- Legacy / untyped payload helpers -------------------------------------

/**
 * Strips `schemaVersion` to simulate a record persisted before the field
 * existed. The returned plain object is what a legacy IndexedDB row looks like.
 */
export function legacyRecord(
  entity: { schemaVersion?: number },
  extra: RawRecord = {},
): RawRecord {
  const raw: RawRecord = { ...entity, ...extra };
  delete raw.schemaVersion;
  return raw;
}

/**
 * Reaches a typed adapter method with an untyped/legacy payload, exactly as a
 * JavaScript caller (or un-migrated persisted data) could. Kept in the test
 * helper so the test bodies stay free of inline casts.
 */
export function asMaterial(value: unknown): Material {
  return value as Material;
}

export function asClassProfile(value: unknown): ClassProfile {
  return value as ClassProfile;
}

export function asMemoryEvent(value: unknown): MemoryEvent {
  return value as MemoryEvent;
}

export function asQuestionResult(value: unknown): QuestionResultEvent {
  return value as QuestionResultEvent;
}

export function asMediaAsset(value: unknown): MediaAsset {
  return value as MediaAsset;
}
