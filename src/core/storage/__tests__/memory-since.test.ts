import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  T0,
  annotationEvent,
  createHarness,
  disposeHarnesses,
  questionResultEvent,
  savedSentenceEvent,
  wordLookupEvent,
} from './helpers';

afterEach(disposeHarnesses);

/**
 * `since` boundary fixture (T0-relative ms):
 *   c-1 m-1: WL 100, QR 100 (updatedAt), WL 200, QR 200 (updatedAt), SS 300, AN 400
 *   c-1 m-2: WL 220 (lemma feel)      c-2 m-1: WL 260 (lemma feel)
 */
async function seedSinceFixture() {
  const h = createHarness('memory-since');
  const { adapter } = h;
  await adapter.appendMemoryEvent(
    annotationEvent('e-a1', 'c-1', 'm-1', T0 + 400),
  );
  await adapter.appendMemoryEvent(
    wordLookupEvent('e-w2', 'c-1', 'm-1', T0 + 200, { lemma: 'notice' }),
  );
  await adapter.appendMemoryEvent(
    questionResultEvent('e-qr-early', 'c-1', 'm-1', T0 + 100, {
      questionId: 'q-early',
      questionNumber: '21',
    }),
  );
  await adapter.appendMemoryEvent(
    wordLookupEvent('e-w4', 'c-2', 'm-1', T0 + 260, { lemma: 'feel' }),
  );
  await adapter.appendMemoryEvent(
    savedSentenceEvent('e-s1', 'c-1', 'm-1', T0 + 300),
  );
  await adapter.appendMemoryEvent(
    wordLookupEvent('e-w1', 'c-1', 'm-1', T0 + 100, { lemma: 'feel' }),
  );
  await adapter.appendMemoryEvent(
    questionResultEvent('e-qr-late', 'c-1', 'm-1', T0 + 200, {
      questionId: 'q-late',
      questionNumber: '22',
    }),
  );
  await adapter.appendMemoryEvent(
    wordLookupEvent('e-w3', 'c-1', 'm-2', T0 + 220, { lemma: 'feel' }),
  );
  return h;
}

describe('queryMemoryEvents `since` boundary', () => {
  it('is inclusive and uses updatedAt for QUESTION_RESULT', async () => {
    const { adapter } = await seedSinceFixture();
    const since200 = await adapter.queryMemoryEvents({ since: T0 + 200 });

    // Boundary events at exactly T0+200 are included; e-qr-early (updatedAt 100) and
    // e-w1 (createdAt 100) are excluded. A `since` implementation that read
    // createdAt for QUESTION_RESULT would leak e-qr-early into this result.
    expect(since200.map((event) => event.id)).toEqual([
      'e-qr-late',
      'e-w2',
      'e-w3',
      'e-w4',
      'e-s1',
      'e-a1',
    ]);

    // Only QUESTION_RESULT: e-qr-late (updatedAt === since) survives, e-qr-early does not.
    expect(
      (
        await adapter.queryMemoryEvents({
          type: 'QUESTION_RESULT',
          since: T0 + 200,
        })
      ).map((event) => event.id),
    ).toEqual(['e-qr-late']);

    // One millisecond past the boundary drops BOTH QR events.
    expect(
      await adapter.queryMemoryEvents({ type: 'QUESTION_RESULT', since: T0 + 201 }),
    ).toEqual([]);

    // e-qr-early must still come back when no `since` is supplied.
    expect(
      (await adapter.queryMemoryEvents({ type: 'QUESTION_RESULT' })).map(
        (event) => event.id,
      ),
    ).toEqual(['e-qr-early', 'e-qr-late']);
  });

  it('is inclusive for createdAt-based events and combines with other filters', async () => {
    const { adapter } = await seedSinceFixture();

    // e-s1 createdAt === T0+300 is included; e-w4 (260) is excluded.
    expect(
      (await adapter.queryMemoryEvents({ since: T0 + 300 })).map((event) => event.id),
    ).toEqual(['e-s1', 'e-a1']);

    // e-w2 createdAt === T0+200 (inclusive) while e-w1 (100) is excluded.
    expect(
      (await adapter.queryMemoryEvents({ since: T0 + 200, type: 'WORD_LOOKUP' })).map(
        (event) => event.id,
      ),
    ).toEqual(['e-w2', 'e-w3', 'e-w4']);

    // materialId + since: e-w4 (260) is in m-1; e-w3 (220) is in m-2.
    expect(
      (
        await adapter.queryMemoryEvents({
          materialId: 'm-1',
          since: T0 + 200,
        })
      ).map((event) => event.id),
    ).toEqual(['e-qr-late', 'e-w2', 'e-w4', 'e-s1', 'e-a1']);

    // classId + lemma + since: e-w3 (220) survives; e-w1 (100) does not; e-w4 is c-2.
    expect(
      (
        await adapter.queryMemoryEvents({
          classId: 'c-1',
          lemma: 'feel',
          since: T0 + 200,
        })
      ).map((event) => event.id),
    ).toEqual(['e-w3']);

    // A since beyond every event yields nothing.
    expect(await adapter.queryMemoryEvents({ since: T0 + 10_000 })).toEqual([]);
  });
});
