import { afterEach, describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION } from '../../../schema/common';
import { MemoryEventSchema } from '../../../schema/memory';
import { createLookupRecorder } from '../lookup-recorder';
import {
  T0,
  createRecorderHarness as createHarness,
  disposeRecorderHarnesses,
  savedSentences,
  sentenceEvent,
} from './helpers';

afterEach(async () => {
  await disposeRecorderHarnesses();
});

describe('saveSentence', () => {
  it('persists a saved sentence with optional fields and copies themeTags', async () => {
    const h = createHarness('sentence');
    const tags = ['倒装', '强调句'];
    const event = sentenceEvent(
      await h.recorder.saveSentence({
        classId: 'c1',
        materialId: 'm1',
        sentence: '  Not until the speech ended did he relax.  ',
        zh: '直到演讲结束他才放松。',
        grammarNote: 'Not until 置于句首触发部分倒装。',
        themeTags: tags,
      }),
    );

    expect(MemoryEventSchema.safeParse(event).success).toBe(true);
    expect(event.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(event.type).toBe('SAVED_SENTENCE');
    expect(event.id.length).toBeGreaterThan(0);
    expect(event.classId).toBe('c1');
    expect(event.materialId).toBe('m1');
    expect(event.sentence).toBe('Not until the speech ended did he relax.');
    expect(event.zh).toBe('直到演讲结束他才放松。');
    expect(event.grammarNote).toBe('Not until 置于句首触发部分倒装。');
    expect(event.themeTags).toEqual(['倒装', '强调句']);
    expect(event.createdAt).toBe(T0);
    tags.push('mutated');
    expect(event.themeTags).toEqual(['倒装', '强调句']);
    const stored = savedSentences(
      await h.storage.queryMemoryEvents({ classId: 'c1', materialId: 'm1', type: 'SAVED_SENTENCE' }),
    );
    expect(stored).toEqual([event]);
  });

  it('omits optional fields and defaults themeTags to an empty array', async () => {
    const h = createHarness('sentence-min');
    const event = sentenceEvent(
      await h.recorder.saveSentence({
        classId: 'c1',
        materialId: 'm1',
        sentence: 'Practice makes perfect.',
      }),
    );
    expect(event).not.toHaveProperty('zh');
    expect(event).not.toHaveProperty('grammarNote');
    expect(event.themeTags).toEqual([]);
    expect(event.sentence).toBe('Practice makes perfect.');
  });

  it('returns the existing event for an identical sentence without duplicating it', async () => {
    const h = createHarness('sentence-dup');
    const first = sentenceEvent(
      await h.recorder.saveSentence({
        classId: 'c1',
        materialId: 'm1',
        sentence: 'Practice makes perfect.',
        zh: '熟能生巧。',
      }),
    );
    h.advance(1000);
    const second = sentenceEvent(
      await h.recorder.saveSentence({
        classId: 'c1',
        materialId: 'm1',
        sentence: 'Practice makes perfect.',
        zh: '新的释义',
        grammarNote: 'note',
        themeTags: ['x'],
      }),
    );
    expect(second).toEqual(first);
    expect(second.id).toBe(first.id);
    expect(second.createdAt).toBe(T0);
    expect(second.zh).toBe('熟能生巧。');
    const stored = savedSentences(
      await h.storage.queryMemoryEvents({ classId: 'c1', materialId: 'm1', type: 'SAVED_SENTENCE' }),
    );
    expect(stored).toEqual([first]);
  });

  it('dedupes sentences after collapsing internal whitespace', async () => {
    const h = createHarness('sentence-ws');
    const first = sentenceEvent(
      await h.recorder.saveSentence({ classId: 'c1', materialId: 'm1', sentence: 'A  B   C.' }),
    );
    h.advance(1000);
    const second = sentenceEvent(
      await h.recorder.saveSentence({ classId: 'c1', materialId: 'm1', sentence: '  A B C.  ' }),
    );
    expect(second.id).toBe(first.id);
    expect(second.sentence).toBe('A  B   C.');
    expect(savedSentences(await h.storage.queryMemoryEvents({ type: 'SAVED_SENTENCE' }))).toHaveLength(1);
  });

  it('keeps different sentences and different class/material scopes as separate events', async () => {
    const h = createHarness('sentence-scope');
    const a = sentenceEvent(
      await h.recorder.saveSentence({ classId: 'c1', materialId: 'm1', sentence: 'Sentence A.' }),
    );
    h.advance(1000);
    const b = sentenceEvent(
      await h.recorder.saveSentence({ classId: 'c1', materialId: 'm1', sentence: 'Sentence B.' }),
    );
    const otherMaterial = sentenceEvent(
      await h.recorder.saveSentence({ classId: 'c1', materialId: 'm2', sentence: 'Sentence A.' }),
    );
    const otherClass = sentenceEvent(
      await h.recorder.saveSentence({ classId: 'c2', materialId: 'm1', sentence: 'Sentence A.' }),
    );
    expect(new Set([a.id, b.id, otherMaterial.id, otherClass.id]).size).toBe(4);
    expect(savedSentences(await h.storage.queryMemoryEvents({ type: 'SAVED_SENTENCE' }))).toHaveLength(4);
  });

  it('rejects empty or whitespace-only sentences', async () => {
    const h = createHarness('sentence-empty');
    await expect(
      h.recorder.saveSentence({ classId: 'c1', materialId: 'm1', sentence: '' }),
    ).rejects.toThrow('saveSentence: sentence must not be empty');
    await expect(
      h.recorder.saveSentence({ classId: 'c1', materialId: 'm1', sentence: '   ' }),
    ).rejects.toThrow('saveSentence: sentence must not be empty');
    expect(await h.storage.queryMemoryEvents({})).toHaveLength(0);
  });

  it('dedupes saved sentences across recorder instances', async () => {
    const h = createHarness('sentence-shared');
    const first = sentenceEvent(
      await h.recorder.saveSentence({ classId: 'c1', materialId: 'm1', sentence: 'Shared sentence.' }),
    );
    const other = createLookupRecorder({ storage: h.storage, now: () => T0 + 1000 });
    const second = sentenceEvent(
      await other.saveSentence({ classId: 'c1', materialId: 'm1', sentence: 'Shared sentence.' }),
    );
    expect(second).toEqual(first);
    expect(savedSentences(await h.storage.queryMemoryEvents({ type: 'SAVED_SENTENCE' }))).toHaveLength(1);
  });
});
