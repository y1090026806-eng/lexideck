import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { MemoryEventSchema } from '../../schema/memory';
import { SchemaMigrationError } from '../../schema/migrations';
import {
  T0,
  annotationEvent,
  asMemoryEvent,
  countRows,
  createHarness,
  disposeHarnesses,
  legacyRecord,
  questionResultEvent,
  savedSentenceEvent,
  wordLookupEvent,
} from './helpers';

afterEach(disposeHarnesses);

/**
 * Shared fixture set for filter tests (all in T0-relative ms):
 *   e-qr-early  QR   c-1 m-1  updatedAt=100
 *   e-w1        WL   c-1 m-1  createdAt=100  lemma=feel
 *   e-qr-late   QR   c-1 m-1  updatedAt=200
 *   e-w2        WL   c-1 m-1  createdAt=200  lemma=notice
 *   e-w3        WL   c-1 m-2  createdAt=220  lemma=feel
 *   e-w4        WL   c-2 m-1  createdAt=260  lemma=feel
 *   e-s1        SS   c-1 m-1  createdAt=300
 *   e-a1        AN   c-1 m-1  createdAt=400
 * Rows are inserted in shuffled order so sorting cannot be an insertion artefact.
 */
async function seedFilterFixture() {
  const h = createHarness('memory-filters');
  const { adapter } = h;
  const eventById: Record<string, import('../../schema/memory').MemoryEvent> = {
    'e-qr-early': questionResultEvent('e-qr-early', 'c-1', 'm-1', T0 + 100, {
      questionId: 'q-early',
      questionNumber: '21',
    }),
    'e-w1': wordLookupEvent('e-w1', 'c-1', 'm-1', T0 + 100, { lemma: 'feel' }),
    'e-qr-late': questionResultEvent('e-qr-late', 'c-1', 'm-1', T0 + 200, {
      questionId: 'q-late',
      questionNumber: '22',
    }),
    'e-w2': wordLookupEvent('e-w2', 'c-1', 'm-1', T0 + 200, { lemma: 'notice' }),
    'e-w3': wordLookupEvent('e-w3', 'c-1', 'm-2', T0 + 220, { lemma: 'feel' }),
    'e-w4': wordLookupEvent('e-w4', 'c-2', 'm-1', T0 + 260, { lemma: 'feel' }),
    'e-s1': savedSentenceEvent('e-s1', 'c-1', 'm-1', T0 + 300),
    'e-a1': annotationEvent('e-a1', 'c-1', 'm-1', T0 + 400),
  };
  const insertionOrder = [
    'e-a1',
    'e-w4',
    'e-w2',
    'e-s1',
    'e-qr-early',
    'e-w3',
    'e-w1',
    'e-qr-late',
  ];
  for (const id of insertionOrder) {
    const event = eventById[id];
    if (event === undefined) throw new Error(`missing fixture ${id}`);
    await adapter.appendMemoryEvent(event);
  }
  return h;
}

describe('appendMemoryEvent', () => {
  it('appends all four event types, stamps schemaVersion 1 and validates them', async () => {
    const h = createHarness('memory-append');
    const { adapter } = h;
    const events = [
      wordLookupEvent('e-word', 'c-1', 'm-1', T0 + 1),
      questionResultEvent('e-question', 'c-1', 'm-1', T0 + 2),
      savedSentenceEvent('e-sentence', 'c-1', 'm-1', T0 + 3),
      annotationEvent('e-annotation', 'c-1', 'm-1', T0 + 4),
    ];
    for (const event of events) {
      await adapter.appendMemoryEvent(event);
    }

    const stored = await adapter.queryMemoryEvents({});
    expect(stored).toHaveLength(4);
    expect(stored.map((event) => event.type)).toEqual([
      'WORD_LOOKUP',
      'QUESTION_RESULT',
      'SAVED_SENTENCE',
      'ANNOTATION',
    ]);
    for (const event of stored) {
      expect(event.schemaVersion).toBe(1);
      expect(MemoryEventSchema.parse(event)).toEqual(event);
    }
    expect(await countRows(h, 'memory_events')).toBe(4);
  });

  it('stamps schemaVersion 1 for input lacking it without mutating the input', async () => {
    const h = createHarness('memory-stamp');
    const legacy = legacyRecord(
      savedSentenceEvent('e-legacy', 'c-1', 'm-1', T0 + 5, {
        sentence: 'Legacy sentence stays intact.',
      }),
    );
    expect(legacy).not.toHaveProperty('schemaVersion');

    await h.adapter.appendMemoryEvent(asMemoryEvent(legacy));

    expect(legacy).not.toHaveProperty('schemaVersion');
    expect(legacy.sentence).toBe('Legacy sentence stays intact.');
    const stored = await h.adapter.queryMemoryEvents({});
    expect(stored).toHaveLength(1);
    expect(stored[0]?.schemaVersion).toBe(1);
    expect(stored[0]?.id).toBe('e-legacy');
  });

  it('rejects invalid events on append and writes nothing', async () => {
    const h = createHarness('memory-invalid-append');
    const { adapter } = h;

    await expect(
      adapter.appendMemoryEvent(
        asMemoryEvent({ ...annotationEvent('bad-style', 'c-1', 'm-1', T0), style: 'strike' }),
      ),
    ).rejects.toBeInstanceOf(ZodError);
    await expect(
      adapter.appendMemoryEvent(
        asMemoryEvent({
          ...questionResultEvent('bad-accuracy', 'c-1', 'm-1', T0),
          accuracyRate: 101,
        }),
      ),
    ).rejects.toBeInstanceOf(ZodError);
    await expect(
      adapter.appendMemoryEvent(
        asMemoryEvent({ ...wordLookupEvent('bad-word', 'c-1', 'm-1', T0), lemma: undefined }),
      ),
    ).rejects.toBeInstanceOf(ZodError);
    await expect(
      adapter.appendMemoryEvent(
        asMemoryEvent({ ...savedSentenceEvent('bad-type', 'c-1', 'm-1', T0), type: 'BOGUS' }),
      ),
    ).rejects.toBeInstanceOf(ZodError);
    await expect(
      adapter.appendMemoryEvent(
        asMemoryEvent({ ...wordLookupEvent('future', 'c-1', 'm-1', T0), schemaVersion: 2 }),
      ),
    ).rejects.toBeInstanceOf(SchemaMigrationError);

    expect(await countRows(h, 'memory_events')).toBe(0);
    expect(await adapter.queryMemoryEvents({})).toEqual([]);
  });
});

describe('queryMemoryEvents filters (AND-combined)', () => {
  it('returns every event in chronological order when no filter is given', async () => {
    const { adapter } = await seedFilterFixture();
    const all = await adapter.queryMemoryEvents({});
    expect(all.map((event) => event.id)).toEqual([
      'e-qr-early',
      'e-w1',
      'e-qr-late',
      'e-w2',
      'e-w3',
      'e-w4',
      'e-s1',
      'e-a1',
    ]);
  });

  it('filters by classId, materialId, type and lemma individually', async () => {
    const { adapter } = await seedFilterFixture();

    expect(
      (await adapter.queryMemoryEvents({ classId: 'c-1' })).map((event) => event.id),
    ).toEqual(['e-qr-early', 'e-w1', 'e-qr-late', 'e-w2', 'e-w3', 'e-s1', 'e-a1']);

    expect(
      (await adapter.queryMemoryEvents({ materialId: 'm-1' })).map((event) => event.id),
    ).toEqual(['e-qr-early', 'e-w1', 'e-qr-late', 'e-w2', 'e-w4', 'e-s1', 'e-a1']);

    expect(
      (await adapter.queryMemoryEvents({ type: 'WORD_LOOKUP' })).map((event) => event.id),
    ).toEqual(['e-w1', 'e-w2', 'e-w3', 'e-w4']);

    expect(
      (await adapter.queryMemoryEvents({ type: 'SAVED_SENTENCE' })).map((event) => event.id),
    ).toEqual(['e-s1']);

    expect(
      (await adapter.queryMemoryEvents({ lemma: 'feel' })).map((event) => event.id),
    ).toEqual(['e-w1', 'e-w3', 'e-w4']);

    expect(
      (await adapter.queryMemoryEvents({ lemma: 'notice' })).map((event) => event.id),
    ).toEqual(['e-w2']);

    expect(await adapter.queryMemoryEvents({ lemma: 'absent' })).toEqual([]);
    expect(await adapter.queryMemoryEvents({ classId: 'c-unknown' })).toEqual([]);
  });

  it('AND-combines classId, materialId, type and lemma', async () => {
    const { adapter } = await seedFilterFixture();

    expect(
      (
        await adapter.queryMemoryEvents({
          classId: 'c-1',
          type: 'WORD_LOOKUP',
          lemma: 'feel',
        })
      ).map((event) => event.id),
    ).toEqual(['e-w1', 'e-w3']);

    expect(
      (
        await adapter.queryMemoryEvents({
          classId: 'c-1',
          materialId: 'm-1',
          type: 'WORD_LOOKUP',
          lemma: 'feel',
        })
      ).map((event) => event.id),
    ).toEqual(['e-w1']);

    expect(
      (
        await adapter.queryMemoryEvents({
          classId: 'c-1',
          materialId: 'm-1',
          type: 'WORD_LOOKUP',
          lemma: 'notice',
        })
      ).map((event) => event.id),
    ).toEqual(['e-w2']);

    // lemma only matches WORD_LOOKUP, even when other filters would match events.
    expect(
      await adapter.queryMemoryEvents({
        classId: 'c-1',
        materialId: 'm-1',
        type: 'ANNOTATION',
        lemma: 'feel',
      }),
    ).toEqual([]);

    expect(
      await adapter.queryMemoryEvents({
        classId: 'c-2',
        materialId: 'm-1',
        type: 'SAVED_SENTENCE',
        lemma: 'feel',
      }),
    ).toEqual([]);
  });
});
