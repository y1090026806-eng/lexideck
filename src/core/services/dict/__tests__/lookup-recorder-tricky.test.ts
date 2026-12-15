import { afterEach, describe, expect, it } from 'vitest';
import { MemoryEventSchema } from '../../../schema/memory';
import { LOOKUP_DEDUPE_WINDOW_MS } from '../lookup-recorder';
import {
  T0,
  createRecorderHarness as createHarness,
  disposeRecorderHarnesses,
  input as recordInput,
  lookup as lookupResult,
  wordEvent,
  wordLookups,
} from './helpers';

afterEach(async () => {
  await disposeRecorderHarnesses();
});

describe('setFlaggedAsTricky', () => {
  it('stars the recent lookup for the same lemma in place', async () => {
    const h = createHarness('star');
    const first = wordEvent(
      await h.recorder.recordLookup(
        recordInput({ sentence: 'I felt happy.', lookup: lookupResult({ contextMeaning: '感觉' }) }),
      ),
    );
    h.advance(1000);
    const starred = wordEvent(
      await h.recorder.setFlaggedAsTricky({
        classId: 'c1',
        materialId: 'm1',
        blockId: 'b9',
        lookup: lookupResult(),
        flagged: true,
      }),
    );
    expect(starred.id).toBe(first.id);
    expect(starred.createdAt).toBe(T0);
    expect(starred.flaggedAsTricky).toBe(true);
    expect(starred.blockId).toBe('b9');
    expect(starred.contextMeaning).toBe('感觉');
    expect(starred.sentence).toBe('I felt happy.');
    expect(wordLookups(await h.storage.queryMemoryEvents({}))).toEqual([starred]);
  });

  it('creates an event when the lemma has no recent lookup, defaulting blockId to empty', async () => {
    const h = createHarness('star-new');
    const event = wordEvent(
      await h.recorder.setFlaggedAsTricky({
        classId: 'c1',
        materialId: 'm1',
        lookup: lookupResult({ contextMeaning: '感觉' }),
        sentence: 'I felt happy.',
        flagged: true,
      }),
    );
    expect(MemoryEventSchema.safeParse(event).success).toBe(true);
    expect(event.id.length).toBeGreaterThan(0);
    expect(event.flaggedAsTricky).toBe(true);
    expect(event.createdAt).toBe(T0);
    expect(event.blockId).toBe('');
    expect(event.word).toBe('felt');
    expect(event.lemma).toBe('feel');
    expect(event.contextMeaning).toBe('感觉');
    expect(event.sentence).toBe('I felt happy.');
    expect(wordLookups(await h.storage.queryMemoryEvents({}))).toEqual([event]);
  });

  it('creates a new event when the same-lemma event is outside the window', async () => {
    const h = createHarness('star-old');
    const first = wordEvent(await h.recorder.recordLookup(recordInput()));
    h.advance(LOOKUP_DEDUPE_WINDOW_MS);
    const starred = wordEvent(
      await h.recorder.setFlaggedAsTricky({
        classId: 'c1',
        materialId: 'm1',
        lookup: lookupResult(),
        flagged: true,
      }),
    );
    expect(starred.id).not.toBe(first.id);
    expect(starred.createdAt).toBe(T0 + LOOKUP_DEDUPE_WINDOW_MS);
    expect(starred.flaggedAsTricky).toBe(true);
    const stored = wordLookups(await h.storage.queryMemoryEvents({}));
    expect(stored).toHaveLength(2);
    expect(stored.find((event) => event.id === first.id)?.flaggedAsTricky).toBe(false);
  });

  it("never hijacks another word's recent lookup", async () => {
    const h = createHarness('hijack');
    const feel = wordEvent(await h.recorder.recordLookup(recordInput()));
    h.advance(1000);
    const study = wordEvent(
      await h.recorder.setFlaggedAsTricky({
        classId: 'c1',
        materialId: 'm1',
        lookup: lookupResult({ word: 'studies', surface: 'studies', lemma: 'study' }),
        flagged: true,
      }),
    );
    expect(study.id).not.toBe(feel.id);
    expect(study.lemma).toBe('study');
    expect(study.flaggedAsTricky).toBe(true);
    const stored = wordLookups(await h.storage.queryMemoryEvents({}));
    expect(stored).toHaveLength(2);
    expect(stored.find((event) => event.id === feel.id)?.flaggedAsTricky).toBe(false);
  });

  it('can un-star a recent lookup', async () => {
    const h = createHarness('unstar');
    const starred = wordEvent(
      await h.recorder.recordLookup(recordInput({ flaggedAsTricky: true })),
    );
    h.advance(1000);
    const unstarred = wordEvent(
      await h.recorder.setFlaggedAsTricky({
        classId: 'c1',
        materialId: 'm1',
        lookup: lookupResult(),
        flagged: false,
      }),
    );
    expect(unstarred.id).toBe(starred.id);
    expect(unstarred.flaggedAsTricky).toBe(false);
    expect(wordLookups(await h.storage.queryMemoryEvents({}))).toEqual([unstarred]);
  });

  it('is idempotent when starring an already starred lookup', async () => {
    const h = createHarness('idem');
    const starred = wordEvent(
      await h.recorder.recordLookup(recordInput({ flaggedAsTricky: true })),
    );
    h.advance(1000);
    const again = wordEvent(
      await h.recorder.setFlaggedAsTricky({
        classId: 'c1',
        materialId: 'm1',
        lookup: lookupResult(),
        flagged: true,
      }),
    );
    expect(again.id).toBe(starred.id);
    expect(again.flaggedAsTricky).toBe(true);
    expect(again.createdAt).toBe(T0);
    expect(wordLookups(await h.storage.queryMemoryEvents({}))).toEqual([again]);
  });

  it('keeps the stored blockId, contextMeaning and sentence when the star input omits them', async () => {
    const h = createHarness('star-keep');
    const first = wordEvent(
      await h.recorder.recordLookup(
        recordInput({
          blockId: 'b1',
          lookup: lookupResult({ contextMeaning: '感觉' }),
          sentence: 'I felt happy.',
        }),
      ),
    );
    h.advance(1000);
    const starred = wordEvent(
      await h.recorder.setFlaggedAsTricky({
        classId: 'c1',
        materialId: 'm1',
        lookup: lookupResult(),
        flagged: true,
      }),
    );
    expect(starred.id).toBe(first.id);
    expect(starred.blockId).toBe('b1');
    expect(starred.contextMeaning).toBe('感觉');
    expect(starred.sentence).toBe('I felt happy.');
  });
});
