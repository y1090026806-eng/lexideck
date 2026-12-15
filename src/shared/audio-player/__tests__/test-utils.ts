/**
 * Shared fixtures for the audio-player tests (not a test file itself).
 *
 * Every test gets its own uniquely named real IndexedDB database via
 * `createLexiDeckDB` + `DexieStorageAdapter`; `disposeAudioHarnesses`
 * (registered in each test file's `afterEach`) closes and deletes them again.
 */
import type { MediaAsset } from '../../../core/schema/media';
import {
  DexieStorageAdapter,
  createLexiDeckDB,
  type LexiDeckDB,
} from '../../../core/storage';

export interface AudioHarness {
  dbName: string;
  db: LexiDeckDB;
  adapter: DexieStorageAdapter;
}

const activeHarnesses: AudioHarness[] = [];
let harnessCounter = 0;

export function createAudioHarness(label: string): AudioHarness {
  harnessCounter += 1;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const dbName = `lexideck-audio-${label}-${harnessCounter}-${token}`;
  const db = createLexiDeckDB(dbName);
  const adapter = new DexieStorageAdapter(db, dbName);
  const harness: AudioHarness = { dbName, db, adapter };
  activeHarnesses.push(harness);
  return harness;
}

export async function disposeAudioHarnesses(): Promise<void> {
  const pending = activeHarnesses.splice(0);
  for (const harness of pending) {
    harness.adapter.close();
    await harness.db.delete();
  }
}

/** Minimal valid local audio file (non-empty, allowed extension + matching MIME). */
export function audioFile(
  name = 'listening.mp3',
  content = 'lexideck-fake-audio-bytes',
  type = 'audio/mpeg',
): File {
  return new File([content], name, { type });
}

/** Persists a ready-made audio asset for the given material without the UI. */
export async function seedAudioAsset(
  adapter: DexieStorageAdapter,
  id: string,
  materialId: string,
  options: { fileName?: string; content?: string } = {},
): Promise<MediaAsset> {
  const fileName = options.fileName ?? 'lesson.mp3';
  const content = options.content ?? `audio-${id}`;
  const blob = new Blob([content], { type: 'audio/mpeg' });
  const asset: MediaAsset = {
    schemaVersion: 1,
    id,
    materialId,
    fileName,
    mimeType: 'audio/mpeg',
    size: blob.size,
    createdAt: Date.now(),
    blob,
  };
  await adapter.saveMediaAsset(asset);
  return asset;
}

export interface ObjectUrlStubs {
  /** Every URL handed out by `URL.createObjectURL`, in creation order. */
  created: string[];
  /** Every URL passed to `URL.revokeObjectURL`, in revocation order. */
  revoked: string[];
  /** The blobs passed to `URL.createObjectURL`, in creation order. */
  blobs: Array<Blob | MediaSource>;
}

// Captured once at module load so each test can restore the jsdom default.
const originalCreateObjectUrl = URL.createObjectURL;
const originalRevokeObjectUrl = URL.revokeObjectURL;

/**
 * Installs deterministic `URL.createObjectURL` / `revokeObjectURL` stubs
 * (jsdom lacks or only partially supports them).
 */
export function installObjectUrlStubs(): ObjectUrlStubs {
  const state: ObjectUrlStubs = { created: [], revoked: [], blobs: [] };
  let counter = 0;
  URL.createObjectURL = ((blob: Blob | MediaSource): string => {
    counter += 1;
    const url = `blob:lexideck-test-${counter}`;
    state.created.push(url);
    state.blobs.push(blob);
    return url;
  }) as typeof URL.createObjectURL;
  URL.revokeObjectURL = ((url: string): void => {
    state.revoked.push(url);
  }) as typeof URL.revokeObjectURL;
  return state;
}

/** Restores whatever `URL` methods existed before `installObjectUrlStubs`. */
export function restoreObjectUrlStubs(): void {
  URL.createObjectURL = originalCreateObjectUrl;
  URL.revokeObjectURL = originalRevokeObjectUrl;
}

/** Reads an asset row from the real Dexie table (bypasses the adapter on purpose). */
export async function readMediaRow(
  harness: AudioHarness,
  id: string,
): Promise<MediaAsset | undefined> {
  return harness.db.media_assets.get(id);
}

/** Narrows a possibly-missing asset so tests can assert on its fields directly. */
export function requireMediaAsset(
  value: MediaAsset | undefined,
  label: string,
): MediaAsset {
  if (value === undefined) {
    throw new Error(`expected ${label} to exist`);
  }
  return value;
}
