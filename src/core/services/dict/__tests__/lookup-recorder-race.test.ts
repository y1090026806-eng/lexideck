import type Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import type { MemoryEvent } from '../../../schema/memory';
import {
  DexieStorageAdapter,
  createLexiDeckDB,
  type IStorageAdapter,
  type MemoryQueryFilter,
} from '../../../storage';
import {
  LOOKUP_DEDUPE_WINDOW_MS,
  createLookupRecorder,
  type LookupRecorder,
} from '../lookup-recorder';
import {
  T0,
  createRecorderHarness as createHarness,
  disposeRecorderHarnesses,
  input as recordInput,
  lookup as lookupResult,
  wordEvent,
  wordLookups,
} from './helpers';

interface StorageHooks {
  query?: (
    filter: MemoryQueryFilter,
    next: () => Promise<MemoryEvent[]>,
  ) => Promise<MemoryEvent[]>;
  append?: (event: MemoryEvent, next: () => Promise<void>) => Promise<void>;
}

/** A controllable gate so tests can hold a storage call open without timers. */
function deferred(): { promise: Promise<void>; release: () => void } {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

/** Real Dexie adapter with optional per-call hooks (delay / failure injection). */
function createHookedStorage(db: Dexie, name: string, hooks: StorageHooks): IStorageAdapter {
  const storage = new DexieStorageAdapter(db, name);
  const query = storage.queryMemoryEvents.bind(storage);
  const append = storage.appendMemoryEvent.bind(storage);
  const { query: hookQuery, append: hookAppend } = hooks;
  if (hookQuery !== undefined) {
    storage.queryMemoryEvents = (filter = {}) => hookQuery(filter, () => query(filter));
  }
  if (hookAppend !== undefined) {
    storage.appendMemoryEvent = (event) => hookAppend(event, () => append(event));
  }
  return storage;
}

interface RaceHarness {
  storage: IStorageAdapter;
  recorder: LookupRecorder;
  advance: (ms: number) => void;
}

const extraDbs: Dexie[] = [];
let raceCounter = 0;

function createRaceHarness(label: string, hooks: StorageHooks = {}): RaceHarness {
  raceCounter += 1;
  const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const name = `lexideck-dict-race-${label}-${raceCounter}-${suffix}`;
  const db = createLexiDeckDB(name);
  extraDbs.push(db);
  const clock = { value: T0 };
  const storage = createHookedStorage(db, name, hooks);
  const recorder = createLookupRecorder({ storage, now: () => clock.value });
  return {
    storage,
    recorder,
    advance: (ms) => {
      clock.value += ms;
    },
  };
}

afterEach(async () => {
  await disposeRecorderHarnesses();
  for (const db of extraDbs.splice(0)) {
    db.close();
    await db.delete();
  }
});

describe('concurrent lookup recording (I1)', () => {
  it('coalesces concurrent lookups for one key and re-queries once released', async () => {
    const h = createHarness('race-same');
    const [first, second] = await Promise.all([
      h.recorder.recordLookup(recordInput()),
      h.recorder.recordLookup(recordInput({ lookup: lookupResult({ word: 'feel', surface: 'feel' }) })),
    ]);
    expect(second).toBe(first);
    expect(wordEvent(first).id).toBe(wordEvent(second).id);
    let stored = wordLookups(await h.storage.queryMemoryEvents({}));
    expect(stored).toHaveLength(1);
    expect(stored.map((event) => event.word)).toEqual(['felt']);
    // In-flight entry cleared: a later call within the window re-queries and merges.
    h.advance(2000);
    const third = wordEvent(await h.recorder.recordLookup(recordInput({ blockId: 'b3', sentence: 'I felt happy.' })));
    expect(third.id).toBe(wordEvent(first).id);
    expect(third.blockId).toBe('b3');
    expect(third.sentence).toBe('I felt happy.');
    stored = wordLookups(await h.storage.queryMemoryEvents({}));
    expect(stored).toHaveLength(1);
    expect(stored[0]).toEqual(third);
  });

  it('collapses a rapid double click in the provider path into one event', async () => {
    const gate = deferred();
    let gated = true;
    const h = createRaceHarness('double-click', {
      append: async (_event, next) => {
        if (gated) {
          gated = false;
          await gate.promise;
        }
        await next();
      },
    });
    const payload = { sentence: 'I felt happy.', flaggedAsTricky: false };
    const first = h.recorder.recordLookup(recordInput(payload));
    const second = h.recorder.recordLookup(recordInput(payload));
    gate.release();
    const [a, b] = await Promise.all([first, second]);
    expect(a).toBe(b);
    const stored = wordLookups(await h.storage.queryMemoryEvents({}));
    expect(stored).toHaveLength(1);
    expect(stored[0]?.id).toBe(a.id);
    expect(stored[0]?.sentence).toBe('I felt happy.');
  });

  it('keeps different words, classes and materials independent under concurrency', async () => {
    const h = createHarness('race-keys');
    const [feel, study, otherClass, otherMaterial] = await Promise.all([
      h.recorder.recordLookup(recordInput()),
      h.recorder.recordLookup(recordInput({ blockId: 'b2', lookup: lookupResult({ word: 'studies', surface: 'studies', lemma: 'study' }) })),
      h.recorder.recordLookup(recordInput({ classId: 'c2' })),
      h.recorder.recordLookup(recordInput({ materialId: 'm2' })),
    ]);
    const events = [feel, study, otherClass, otherMaterial].map(wordEvent);
    expect(new Set(events.map((event) => event.id)).size).toBe(4);
    expect(wordEvent(feel)).toMatchObject({ classId: 'c1', materialId: 'm1', lemma: 'feel' });
    expect(wordEvent(study)).toMatchObject({
      classId: 'c1',
      materialId: 'm1',
      lemma: 'study',
      blockId: 'b2',
    });
    expect(wordEvent(otherClass)).toMatchObject({ classId: 'c2', materialId: 'm1', lemma: 'feel' });
    expect(wordEvent(otherMaterial)).toMatchObject({
      classId: 'c1',
      materialId: 'm2',
      lemma: 'feel',
    });
    expect(wordLookups(await h.storage.queryMemoryEvents({}))).toHaveLength(4);
  });

  it('does not let a gated key block another key and keeps each own timestamp', async () => {
    const queryGate = deferred();
    let gated = true;
    const h = createRaceHarness('delayed-keys', {
      query: async (_filter, next) => {
        if (gated) {
          gated = false;
          await queryGate.promise;
        }
        return next();
      },
    });
    const feelPromise = h.recorder.recordLookup(recordInput());
    h.advance(1000);
    const studyPromise = h.recorder.recordLookup(
      recordInput({ lookup: lookupResult({ word: 'studies', surface: 'studies', lemma: 'study' }) }),
    );
    // The study key is not blocked by the feel key's gated query.
    expect(wordEvent(await studyPromise).createdAt).toBe(T0 + 1000);
    queryGate.release();
    expect(wordEvent(await feelPromise).createdAt).toBe(T0);
    const stored = wordLookups(await h.storage.queryMemoryEvents({}));
    expect(stored).toHaveLength(2);
    expect(stored.map((event) => event.createdAt).sort((a, b) => a - b)).toEqual([T0, T0 + 1000]);
  });

  it('judges the dedupe window from the stored event timestamp, not a late caller clock', async () => {
    const queryGate = deferred();
    let gated = true;
    const h = createRaceHarness('race-window', {
      query: async (_filter, next) => {
        if (gated) {
          gated = false;
          await queryGate.promise;
        }
        return next();
      },
    });
    const firstPromise = h.recorder.recordLookup(recordInput());
    h.advance(LOOKUP_DEDUPE_WINDOW_MS);
    const secondPromise = h.recorder.recordLookup(recordInput());
    queryGate.release();
    const [first, second] = await Promise.all([firstPromise, secondPromise]);
    expect(second).toBe(first);
    const firstEvent = wordEvent(first);
    expect(firstEvent.createdAt).toBe(T0);
    expect(wordLookups(await h.storage.queryMemoryEvents({}))).toHaveLength(1);
    // The in-flight entry is cleared: this call starts at T0 + window, outside
    // the window of the event stored at T0, so it must create a fresh event.
    const third = wordEvent(await h.recorder.recordLookup(recordInput()));
    expect(third.id).not.toBe(firstEvent.id);
    expect(third.createdAt).toBe(T0 + LOOKUP_DEDUPE_WINDOW_MS);
    expect(wordLookups(await h.storage.queryMemoryEvents({}))).toHaveLength(2);
  });

  it('lands a star that arrives during an in-flight lookup on the same event', async () => {
    const appendGate = deferred();
    let gated = true;
    const h = createRaceHarness('star-race', {
      append: async (_event, next) => {
        if (gated) {
          gated = false;
          await appendGate.promise;
        }
        await next();
      },
    });
    const lookupPromise = h.recorder.recordLookup(recordInput());
    const starPromise = h.recorder.setFlaggedAsTricky({
      classId: 'c1',
      materialId: 'm1',
      lookup: lookupResult(),
      flagged: true,
    });
    appendGate.release();
    const [recorded, starred] = await Promise.all([lookupPromise, starPromise]);
    const recordedEvent = wordEvent(recorded);
    const starredEvent = wordEvent(starred);
    expect(recordedEvent.flaggedAsTricky).toBe(false);
    expect(starredEvent.id).toBe(recordedEvent.id);
    expect(starredEvent.flaggedAsTricky).toBe(true);
    const stored = wordLookups(await h.storage.queryMemoryEvents({}));
    expect(stored).toHaveLength(1);
    expect(stored[0]?.flaggedAsTricky).toBe(true);
  });

  it('propagates a failed write to coalesced callers, lets a waiting star proceed, and recovers', async () => {
    let failures = 2;
    const h = createRaceHarness('reject', {
      append: async (_event, next) => {
        if (failures > 0) {
          failures -= 1;
          throw new Error('append failed');
        }
        await next();
      },
    });
    const results = await Promise.allSettled([
      h.recorder.recordLookup(recordInput()),
      h.recorder.recordLookup(recordInput()),
    ]);
    expect(results.map((result) => result.status)).toEqual(['rejected', 'rejected']);
    for (const result of results) {
      if (result.status === 'rejected') {
        expect(result.reason).toBeInstanceOf(Error);
        expect((result.reason as Error).message).toBe('append failed');
      }
    }
    expect(wordLookups(await h.storage.queryMemoryEvents({}))).toHaveLength(0);
    // The failed in-flight entry was released; the next lookup runs again and
    // rejects once more while the star waiting on it still lands its own write.
    const lookupPromise = h.recorder.recordLookup(recordInput());
    const starPromise = h.recorder.setFlaggedAsTricky({
      classId: 'c1',
      materialId: 'm1',
      lookup: lookupResult(),
      flagged: true,
    });
    const [lookupSettled, starSettled] = await Promise.allSettled([lookupPromise, starPromise]);
    expect(lookupSettled.status).toBe('rejected');
    if (starSettled.status !== 'fulfilled') {
      throw new Error(`expected the star to succeed, got ${starSettled.status}`);
    }
    const starred = wordEvent(starSettled.value);
    expect(starred).toMatchObject({ flaggedAsTricky: true, createdAt: T0 });
    const stored = wordLookups(await h.storage.queryMemoryEvents({}));
    expect(stored).toHaveLength(1);
    expect(stored.map((event) => event.flaggedAsTricky)).toEqual([true]);
    // Recovery: the next lookup merges into the starred event instead of failing.
    const recovered = wordEvent(await h.recorder.recordLookup(recordInput()));
    expect(recovered.id).toBe(starred.id);
    expect(recovered.flaggedAsTricky).toBe(true);
    expect(wordLookups(await h.storage.queryMemoryEvents({}))).toHaveLength(1);
  });
});
