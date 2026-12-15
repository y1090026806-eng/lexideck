import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import type { MemoryEvent } from '../../../schema/memory';
import { DexieStorageAdapter, createLexiDeckDB } from '../../../storage';
import {
  createLookupRecorder,
  type LookupRecorder,
  type RecordLookupInput,
} from '../lookup-recorder';
import type { LookupResult } from '../types';

/** Fixed clock origin for recorder tests (2023-11-14T22:13:20Z). */
export const T0 = 1_700_000_000_000;

export type WordLookupEvent = Extract<MemoryEvent, { type: 'WORD_LOOKUP' }>;
export type SavedSentenceEvent = Extract<MemoryEvent, { type: 'SAVED_SENTENCE' }>;

export interface RecorderHarness {
  db: Dexie;
  storage: DexieStorageAdapter;
  recorder: LookupRecorder;
  advance: (ms: number) => void;
}

const activeHarnesses: RecorderHarness[] = [];
let nameCounter = 0;

/** Opens a unique, isolated database plus a recorder whose clock the test controls. */
export function createRecorderHarness(label: string): RecorderHarness {
  nameCounter += 1;
  const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const name = `lexideck-dict-rec-${label}-${nameCounter}-${suffix}`;
  const db = createLexiDeckDB(name);
  const storage = new DexieStorageAdapter(db, name);
  const clock = { value: T0 };
  const recorder = createLookupRecorder({ storage, now: () => clock.value });
  const harness: RecorderHarness = {
    db,
    storage,
    recorder,
    advance: (ms) => {
      clock.value += ms;
    },
  };
  activeHarnesses.push(harness);
  return harness;
}

/** Closes and deletes every database opened by this test file. */
export async function disposeRecorderHarnesses(): Promise<void> {
  const pending = activeHarnesses.splice(0);
  for (const harness of pending) {
    harness.db.close();
    await harness.db.delete();
  }
}

/** A found lookup result; tests override the fields they care about. */
export function lookup(overrides: Partial<LookupResult> = {}): LookupResult {
  return {
    found: true,
    source: 'core-dict',
    word: 'felt',
    surface: 'felt',
    lemma: 'feel',
    isFamiliarWordNewMeaning: false,
    collocations: [],
    ...overrides,
  };
}

/** Default recordLookup input: class c1 / material m1 / block b1 / feel lookup. */
export function input(overrides: Partial<RecordLookupInput> = {}): RecordLookupInput {
  return { classId: 'c1', materialId: 'm1', blockId: 'b1', lookup: lookup(), ...overrides };
}

export function wordLookups(events: MemoryEvent[]): WordLookupEvent[] {
  return events.filter((event): event is WordLookupEvent => event.type === 'WORD_LOOKUP');
}

export function savedSentences(events: MemoryEvent[]): SavedSentenceEvent[] {
  return events.filter((event): event is SavedSentenceEvent => event.type === 'SAVED_SENTENCE');
}

export function wordEvent(event: MemoryEvent): WordLookupEvent {
  if (event.type !== 'WORD_LOOKUP') throw new Error(`expected WORD_LOOKUP, got ${event.type}`);
  return event;
}

export function sentenceEvent(event: MemoryEvent): SavedSentenceEvent {
  if (event.type !== 'SAVED_SENTENCE') {
    throw new Error(`expected SAVED_SENTENCE, got ${event.type}`);
  }
  return event;
}
