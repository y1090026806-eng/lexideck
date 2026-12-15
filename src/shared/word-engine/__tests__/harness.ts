import 'fake-indexeddb/auto';
import { waitFor } from '@testing-library/react';
import { expect } from 'vitest';
import { DexieStorageAdapter } from '../../../core/storage/dexie-adapter';
import { createLexiDeckDB } from '../../../core/storage/dexie-db';
import type { LexiDeckDB } from '../../../core/storage/dexie-db';
import type { IStorageAdapter, MemoryEvent, MemoryQueryFilter } from '../../../core/storage/adapter';

/**
 * Real storage harness for the word-engine tests: a uniquely named Dexie
 * database plus the real `DexieStorageAdapter`. No mocking: every lookup is
 * recorded through the production recorder and read back through the
 * production adapter. `disposeWordEngineHarnesses` closes and deletes every
 * database opened through `createWordEngineHarness`.
 */

export type WordLookupEvent = Extract<MemoryEvent, { type: 'WORD_LOOKUP' }>;
export type SavedSentenceEvent = Extract<MemoryEvent, { type: 'SAVED_SENTENCE' }>;

export interface WordEngineHarness {
  db: LexiDeckDB;
  adapter: DexieStorageAdapter;
  dbName: string;
}

const active: WordEngineHarness[] = [];
let counter = 0;

function randomToken(): string {
  const webCrypto = globalThis.crypto;
  if (webCrypto !== undefined && typeof webCrypto.randomUUID === 'function') {
    return webCrypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createWordEngineHarness(label: string): WordEngineHarness {
  counter += 1;
  const dbName = `lexideck-we-${label}-${counter}-${randomToken()}`;
  const db = createLexiDeckDB(dbName);
  const adapter = new DexieStorageAdapter(db, dbName);
  const harness: WordEngineHarness = { db, adapter, dbName };
  active.push(harness);
  return harness;
}

export async function disposeWordEngineHarnesses(): Promise<void> {
  const pending = active.splice(0);
  for (const harness of pending) {
    harness.db.close();
    await harness.db.delete();
  }
}

/** Wait until the adapter holds exactly `count` events matching `filter`. */
export async function waitForEvents(
  adapter: IStorageAdapter,
  filter: MemoryQueryFilter,
  count: number,
): Promise<MemoryEvent[]> {
  await waitFor(async () => {
    const events = await adapter.queryMemoryEvents(filter);
    expect(events).toHaveLength(count);
  });
  return adapter.queryMemoryEvents(filter);
}

/** Narrow a result list to its single WORD_LOOKUP event. */
export function lookupEvent(events: readonly MemoryEvent[]): WordLookupEvent {
  const event = events[0];
  if (event === undefined || event.type !== 'WORD_LOOKUP') {
    throw new Error('expected a WORD_LOOKUP event');
  }
  return event;
}

/** Narrow a result list to its single SAVED_SENTENCE event. */
export function savedSentenceEvent(events: readonly MemoryEvent[]): SavedSentenceEvent {
  const event = events[0];
  if (event === undefined || event.type !== 'SAVED_SENTENCE') {
    throw new Error('expected a SAVED_SENTENCE event');
  }
  return event;
}
