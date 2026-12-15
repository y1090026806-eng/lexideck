import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import type { IStorageAdapter, QuestionResultEvent } from '../adapter';
import { SchemaMigrationError } from '../../schema/migrations';
import {
  T0,
  asQuestionResult,
  annotationEvent,
  countRows,
  createHarness,
  disposeHarnesses,
  legacyRecord,
  putRaw,
  questionResultEvent,
  readRaw,
  savedSentenceEvent,
  wordLookupEvent,
} from './helpers';

afterEach(disposeHarnesses);

function qr(
  id: string,
  updatedAt: number,
  overrides: Partial<QuestionResultEvent> = {},
): QuestionResultEvent {
  return questionResultEvent(id, 'c-1', 'm-1', updatedAt, overrides);
}

/** Narrows the query result to QUESTION_RESULT events for typed field assertions. */
async function questionResultsOf(
  adapter: IStorageAdapter,
): Promise<QuestionResultEvent[]> {
  const events = await adapter.queryMemoryEvents({ type: 'QUESTION_RESULT' });
  return events.filter(
    (event): event is QuestionResultEvent => event.type === 'QUESTION_RESULT',
  );
}

describe('upsertQuestionResult: insert and natural-key update', () => {
  it('inserts the first QUESTION_RESULT event', async () => {
    const h = createHarness('qr-first');
    const first = qr('qr-1', T0 + 100, { accuracyRate: 40 });

    await h.adapter.upsertQuestionResult(first);

    const stored = await questionResultsOf(h.adapter);
    expect(stored).toEqual([first]);
    expect(stored[0]?.schemaVersion).toBe(1);
    expect(await countRows(h, 'memory_events')).toBe(1);
    expect((await readRaw(h, 'memory_events', 'qr-1'))?.type).toBe(
      'QUESTION_RESULT',
    );
  });

  it('updates the existing event for the same natural key, preserving the first id', async () => {
    const h = createHarness('qr-update');
    const { adapter } = h;
    const first = qr('qr-first', T0 + 100, {
      questionNumber: '21',
      accuracyRate: 40,
      difficulty: 'critical',
      knowledgeTag: 'reading_detail',
    });
    const second = qr('qr-second', T0 + 300, {
      questionNumber: '21',
      accuracyRate: 85,
      difficulty: 'mastered',
      knowledgeTag: 'reading_inference',
    });

    await adapter.upsertQuestionResult(first);
    await adapter.upsertQuestionResult(second);

    const stored = await questionResultsOf(adapter);
    expect(stored).toHaveLength(1);
    expect(await countRows(h, 'memory_events')).toBe(1);
    // The natural key matched, so the first event's id survives and no qr-second row exists.
    expect(stored[0]?.id).toBe('qr-first');
    expect(stored[0]).toEqual({ ...second, id: 'qr-first' });
    expect(stored[0]).toMatchObject({
      classId: 'c-1',
      materialId: 'm-1',
      blockId: 'b1',
      questionId: 'q1',
      updatedAt: T0 + 300,
      accuracyRate: 85,
      difficulty: 'mastered',
      knowledgeTag: 'reading_inference',
    });
    expect(await readRaw(h, 'memory_events', 'qr-second')).toBeUndefined();
    expect((await readRaw(h, 'memory_events', 'qr-first'))?.updatedAt).toBe(T0 + 300);
  });

  it('treats each natural-key component as significant and never matches other event types', async () => {
    const h = createHarness('qr-natural-key');
    const { adapter } = h;
    // Non-QUESTION_RESULT rows share class/material(/block) and must never be matched.
    await adapter.appendMemoryEvent(
      wordLookupEvent('wl-1', 'c-1', 'm-1', T0, { blockId: 'b1' }),
    );
    await adapter.appendMemoryEvent(savedSentenceEvent('ss-1', 'c-1', 'm-1', T0));
    await adapter.appendMemoryEvent(annotationEvent('an-1', 'c-1', 'm-1', T0));

    await adapter.upsertQuestionResult(qr('k-base', T0 + 100));
    await adapter.upsertQuestionResult(qr('k-q2', T0 + 200, { questionId: 'q2' }));
    await adapter.upsertQuestionResult(qr('k-block2', T0 + 200, { blockId: 'b2' }));
    await adapter.upsertQuestionResult(
      questionResultEvent('k-mat2', 'c-1', 'm-2', T0 + 300),
    );
    await adapter.upsertQuestionResult(
      questionResultEvent('k-class2', 'c-2', 'm-1', T0 + 400),
    );

    // Same natural key as k-base (different incoming id): updates k-base in place.
    await adapter.upsertQuestionResult(
      qr('k-base-v2', T0 + 500, { accuracyRate: 90 }),
    );

    const qrs = await questionResultsOf(adapter);
    // 5 distinct natural keys -> 5 rows; k-base updated in place, sorted by updatedAt.
    expect(qrs.map((event) => event.id)).toEqual([
      'k-block2',
      'k-q2',
      'k-mat2',
      'k-class2',
      'k-base',
    ]);
    expect(qrs.find((event) => event.id === 'k-base')?.updatedAt).toBe(T0 + 500);
    expect(qrs.find((event) => event.id === 'k-base')?.accuracyRate).toBe(90);
    expect(await countRows(h, 'memory_events')).toBe(8);

    // Non-QR events and the natural-key lookups stay scoped to class/material.
    expect(
      (await adapter.queryMemoryEvents({ classId: 'c-2', type: 'QUESTION_RESULT' })).map(
        (event) => event.id,
      ),
    ).toEqual(['k-class2']);
    expect(
      (
        await adapter.queryMemoryEvents({
          classId: 'c-1',
          materialId: 'm-1',
          type: 'QUESTION_RESULT',
        })
      ).map((event) => event.id),
    ).toEqual(['k-block2', 'k-q2', 'k-base']);
    expect(
      (await adapter.queryMemoryEvents({ classId: 'c-1', type: 'WORD_LOOKUP' })).map(
        (event) => event.id,
      ),
    ).toEqual(['wl-1']);
    expect(
      (await adapter.queryMemoryEvents({ classId: 'c-1', type: 'SAVED_SENTENCE' })).map(
        (event) => event.id,
      ),
    ).toEqual(['ss-1']);
    expect(
      (await adapter.queryMemoryEvents({ classId: 'c-1', type: 'ANNOTATION' })).map(
        (event) => event.id,
      ),
    ).toEqual(['an-1']);
  });

  it('updates a legacy raw row (no schemaVersion) by natural key and preserves its id', async () => {
    const h = createHarness('qr-legacy-row');
    await putRaw(
      h,
      'memory_events',
      legacyRecord(qr('legacy-qr', T0 + 100, { accuracyRate: 30 })),
    );

    await h.adapter.upsertQuestionResult(qr('new-qr', T0 + 200, { accuracyRate: 75 }));

    const stored = await questionResultsOf(h.adapter);
    expect(stored).toHaveLength(1);
    expect(stored[0]?.id).toBe('legacy-qr');
    expect(stored[0]?.schemaVersion).toBe(1);
    expect(stored[0]?.accuracyRate).toBe(75);
    expect(stored[0]?.updatedAt).toBe(T0 + 200);
    expect(await countRows(h, 'memory_events')).toBe(1);
  });
});

describe('upsertQuestionResult: rejection and immutability', () => {
  it('rejects non-QUESTION_RESULT events without writing or changing stored state', async () => {
    const h = createHarness('qr-wrong-type');
    const { adapter } = h;
    const existing = qr('qr-existing', T0 + 100, { accuracyRate: 40 });
    await adapter.upsertQuestionResult(existing);
    const before = await questionResultsOf(adapter);

    const wrongLookup = asQuestionResult(
      wordLookupEvent('wrong-lookup', 'c-1', 'm-1', T0 + 999, { blockId: 'b1' }),
    );
    const wrongAnnotation = asQuestionResult(
      annotationEvent('wrong-annotation', 'c-1', 'm-1', T0 + 999),
    );

    await expect(adapter.upsertQuestionResult(wrongLookup)).rejects.toBeInstanceOf(
      TypeError,
    );
    await expect(adapter.upsertQuestionResult(wrongLookup)).rejects.toThrow(
      /upsertQuestionResult requires a QUESTION_RESULT event.*WORD_LOOKUP/,
    );
    await expect(adapter.upsertQuestionResult(wrongAnnotation)).rejects.toThrow(
      /QUESTION_RESULT/,
    );

    // Nothing was inserted and the existing QUESTION_RESULT is untouched.
    expect(await questionResultsOf(adapter)).toEqual(before);
    expect(await countRows(h, 'memory_events')).toBe(1);
  });

  it('rejects schema-invalid and future-version QUESTION_RESULT payloads', async () => {
    const h = createHarness('qr-invalid');
    const { adapter } = h;

    await expect(
      adapter.upsertQuestionResult(
        asQuestionResult({
          ...qr('bad-accuracy', T0 + 100),
          accuracyRate: 150,
        }),
      ),
    ).rejects.toBeInstanceOf(ZodError);
    await expect(
      adapter.upsertQuestionResult(
        asQuestionResult({ ...qr('bad-tag', T0 + 100), knowledgeTag: 'bogus_tag' }),
      ),
    ).rejects.toBeInstanceOf(ZodError);
    await expect(
      adapter.upsertQuestionResult({ ...qr('future', T0 + 100), schemaVersion: 2 }),
    ).rejects.toBeInstanceOf(SchemaMigrationError);

    expect(await countRows(h, 'memory_events')).toBe(0);
  });

  it('does not mutate either input object, even when schemaVersion is missing', async () => {
    const h = createHarness('qr-immutable');
    const { adapter } = h;
    const first = qr('qr-a', T0 + 100, { accuracyRate: 40 });
    const secondRaw = qr('qr-b', T0 + 200, { accuracyRate: 70 });
    const second = { ...secondRaw };
    delete (second as { schemaVersion?: number }).schemaVersion;
    const firstSnapshot = { ...first };
    const secondSnapshot = { ...second };

    await adapter.upsertQuestionResult(first);
    await adapter.upsertQuestionResult(asQuestionResult(second));

    // Neither object was mutated: ids, timestamps and the missing schemaVersion stay as given.
    expect(first).toEqual(firstSnapshot);
    expect(second).toEqual(secondSnapshot);
    expect(first.id).toBe('qr-a');
    expect(second.id).toBe('qr-b');
    expect(second).not.toHaveProperty('schemaVersion');

    // The persisted row still carries the migrated schemaVersion and the preserved id.
    const stored = await questionResultsOf(h.adapter);
    expect(stored).toHaveLength(1);
    expect(stored[0]?.id).toBe('qr-a');
    expect(stored[0]?.schemaVersion).toBe(1);
    expect(stored[0]?.updatedAt).toBe(T0 + 200);
  });

  it('refuses to downgrade a future-version natural-key row and leaves it untouched', async () => {
    const h = createHarness('qr-future-existing');
    const { adapter } = h;
    const future = { ...qr('future-qr', T0 + 100, { accuracyRate: 30 }), schemaVersion: 2 };
    await putRaw(h, 'memory_events', future);

    await expect(
      adapter.upsertQuestionResult(qr('new-qr', T0 + 200, { accuracyRate: 80 })),
    ).rejects.toBeInstanceOf(SchemaMigrationError);

    expect(await countRows(h, 'memory_events')).toBe(1);
    expect(await readRaw(h, 'memory_events', 'future-qr')).toEqual(future);
  });
});
