import { afterEach, describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION } from '../../../schema/common';
import { MemoryEventSchema } from '../../../schema/memory';
import { LOOKUP_DEDUPE_WINDOW_MS, createLookupRecorder } from '../lookup-recorder';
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

describe('recordLookup', () => {
  it('persists a first lookup with all required fields', async () => {
    const h = createHarness('first');
    const event = wordEvent(await h.recorder.recordLookup(recordInput()));

    expect(MemoryEventSchema.safeParse(event).success).toBe(true);
    expect(event.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(event.type).toBe('WORD_LOOKUP');
    expect(event.id.length).toBeGreaterThan(0);
    expect(event.classId).toBe('c1');
    expect(event.materialId).toBe('m1');
    expect(event.blockId).toBe('b1');
    expect(event.word).toBe('felt');
    expect(event.lemma).toBe('feel');
    expect(event.flaggedAsTricky).toBe(false);
    expect(event.createdAt).toBe(T0);
    expect(event).not.toHaveProperty('contextMeaning');
    expect(event).not.toHaveProperty('sentence');
    const stored = wordLookups(await h.storage.queryMemoryEvents({ classId: 'c1', materialId: 'm1' }));
    expect(stored).toEqual([event]);
  });

  it('stores the clicked surface as word and falls back to lookup.word', async () => {
    const h = createHarness('surface');
    const surfaced = wordEvent(
      await h.recorder.recordLookup(
        recordInput({ lookup: lookupResult({ word: 'felt', surface: 'Felt!', lemma: 'feel' }) }),
      ),
    );
    expect(surfaced.word).toBe('Felt!');
    expect(surfaced.lemma).toBe('feel');

    const fallback = wordEvent(
      await h.recorder.recordLookup(
        recordInput({
          classId: 'c2',
          lookup: lookupResult({ word: 'felt', surface: '', lemma: 'feel' }),
        }),
      ),
    );
    expect(fallback.word).toBe('felt');
  });

  it('stores optional contextMeaning and sentence and defaults blockId to empty', async () => {
    const h = createHarness('optional');
    const withOptional = wordEvent(
      await h.recorder.recordLookup(
        recordInput({
          lookup: lookupResult({ contextMeaning: '感觉；觉得' }),
          sentence: 'I felt happy.',
          blockId: 'b2',
        }),
      ),
    );
    expect(withOptional.contextMeaning).toBe('感觉；觉得');
    expect(withOptional.sentence).toBe('I felt happy.');
    expect(withOptional.blockId).toBe('b2');

    const noBlock = wordEvent(
      await h.recorder.recordLookup(recordInput({ materialId: 'm2', blockId: undefined })),
    );
    expect(noBlock.blockId).toBe('');
    expect(noBlock).not.toHaveProperty('contextMeaning');
    expect(noBlock).not.toHaveProperty('sentence');
  });

  it('creates separate events for different lemmas, materials and classes', async () => {
    const h = createHarness('keys');
    const first = wordEvent(await h.recorder.recordLookup(recordInput()));
    h.advance(1000);
    const otherLemma = wordEvent(
      await h.recorder.recordLookup(
        recordInput({ lookup: lookupResult({ word: 'studies', surface: 'studies', lemma: 'study' }) }),
      ),
    );
    h.advance(1000);
    const otherMaterial = wordEvent(
      await h.recorder.recordLookup(recordInput({ materialId: 'm2' })),
    );
    const otherClass = wordEvent(await h.recorder.recordLookup(recordInput({ classId: 'c2' })));

    const ids = [first.id, otherLemma.id, otherMaterial.id, otherClass.id];
    expect(new Set(ids).size).toBe(4);
    expect(wordLookups(await h.storage.queryMemoryEvents({}))).toHaveLength(4);
    expect(otherLemma.lemma).toBe('study');
    expect(otherMaterial.materialId).toBe('m2');
    expect(otherClass.classId).toBe('c2');
  });

  it('merges a repeat lookup inside the window, updating and preserving fields', async () => {
    const h = createHarness('merge');
    const first = wordEvent(
      await h.recorder.recordLookup(
        recordInput({
          lookup: lookupResult({ contextMeaning: '感觉' }),
          sentence: 'I felt happy.',
          blockId: 'b1',
        }),
      ),
    );
    h.advance(1000);
    const merged = wordEvent(
      await h.recorder.recordLookup(recordInput({ blockId: 'b2', flaggedAsTricky: true })),
    );

    expect(merged.id).toBe(first.id);
    expect(merged.createdAt).toBe(T0);
    expect(merged.blockId).toBe('b2');
    expect(merged.contextMeaning).toBe('感觉');
    expect(merged.sentence).toBe('I felt happy.');
    expect(merged.flaggedAsTricky).toBe(true);
    expect(merged.word).toBe('felt');
    const stored = wordLookups(await h.storage.queryMemoryEvents({ classId: 'c1', materialId: 'm1' }));
    expect(stored).toEqual([merged]);
  });

  it('still merges 1 ms before the window boundary and starts a new event at the boundary', async () => {
    const before = createHarness('before');
    const first = wordEvent(await before.recorder.recordLookup(recordInput()));
    before.advance(LOOKUP_DEDUPE_WINDOW_MS - 1);
    const second = wordEvent(await before.recorder.recordLookup(recordInput()));
    expect(second.id).toBe(first.id);
    expect(second.createdAt).toBe(T0);
    expect(wordLookups(await before.storage.queryMemoryEvents({}))).toHaveLength(1);

    const at = createHarness('boundary');
    const original = wordEvent(await at.recorder.recordLookup(recordInput()));
    at.advance(LOOKUP_DEDUPE_WINDOW_MS);
    const fresh = wordEvent(await at.recorder.recordLookup(recordInput()));
    expect(fresh.id).not.toBe(original.id);
    expect(fresh.createdAt).toBe(T0 + LOOKUP_DEDUPE_WINDOW_MS);
    expect(wordLookups(await at.storage.queryMemoryEvents({}))).toHaveLength(2);
  });

  it('keeps an existing tricky flag through repeat lookups', async () => {
    const h = createHarness('keep-star');
    const first = wordEvent(
      await h.recorder.recordLookup(recordInput({ flaggedAsTricky: true })),
    );
    expect(first.flaggedAsTricky).toBe(true);
    h.advance(1000);
    const merged = wordEvent(
      await h.recorder.recordLookup(recordInput({ flaggedAsTricky: false })),
    );
    expect(merged.id).toBe(first.id);
    expect(merged.flaggedAsTricky).toBe(true);
    const stored = wordLookups(await h.storage.queryMemoryEvents({}));
    expect(stored).toHaveLength(1);
    expect(stored).toEqual([merged]);
  });

  it('dedupes across recorder instances through shared storage', async () => {
    const h = createHarness('shared');
    const first = wordEvent(await h.recorder.recordLookup(recordInput()));
    const other = createLookupRecorder({ storage: h.storage, now: () => T0 + 1000 });
    const second = wordEvent(await other.recordLookup(recordInput()));
    expect(second.id).toBe(first.id);
    expect(second.createdAt).toBe(T0);
    expect(wordLookups(await h.storage.queryMemoryEvents({}))).toHaveLength(1);
  });

  it('records an honest-fallback miss so unknown words can still be counted', async () => {
    const h = createHarness('miss');
    const event = wordEvent(
      await h.recorder.recordLookup(
        recordInput({
          lookup: lookupResult({
            found: false,
            source: 'none',
            word: 'xyzzy',
            surface: 'xyzzy',
            lemma: 'xyzzy',
          }),
        }),
      ),
    );
    expect(MemoryEventSchema.safeParse(event).success).toBe(true);
    expect(event.word).toBe('xyzzy');
    expect(event.lemma).toBe('xyzzy');
    expect(event.flaggedAsTricky).toBe(false);
    expect(event).not.toHaveProperty('found');
    expect(wordLookups(await h.storage.queryMemoryEvents({}))).toEqual([event]);
  });

  it('defaults its clock to Date.now', async () => {
    const h = createHarness('clock');
    const recorder = createLookupRecorder({ storage: h.storage });
    const before = Date.now();
    const event = wordEvent(await recorder.recordLookup(recordInput()));
    const after = Date.now();
    expect(event.createdAt).toBeGreaterThanOrEqual(before);
    expect(event.createdAt).toBeLessThanOrEqual(after);
  });
});
