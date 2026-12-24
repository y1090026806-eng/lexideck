import { afterEach, describe, expect, it } from 'vitest';
import { BlockSchema } from '../../../schema';
import type { Material } from '../../../schema';
import {
  annotationEvent,
  createHarness,
  disposeHarnesses,
  materialFixture,
} from '../../../storage/__tests__/helpers';
import { planAnnotationRebase, rebaseAnnotationsForMaterialEdit, rebaseRange } from '../rebase';
import type { AnnotationEvent } from '../rebase';

const TEXT = 'The quick brown fox jumps over the lazy dog.';
//            0123456789...  "quick" = [4, 9), "fox" = [16, 19), "lazy" = [35, 39)

describe('rebaseRange', () => {
  it('keeps ranges before the edit and shifts ranges after it', () => {
    const next = TEXT.replace('brown', 'dark brown'); // +5 at index 10
    expect(rebaseRange(TEXT, next, 4, 9)).toEqual({ kind: 'keep' });
    expect(rebaseRange(TEXT, next, 35, 39)).toEqual({ kind: 'move', startOffset: 40, endOffset: 44 });
    expect(next.slice(40, 44)).toBe('lazy');
  });

  it('shifts left after a deletion and keeps identical text untouched', () => {
    const next = TEXT.replace('quick ', '');
    expect(rebaseRange(TEXT, next, 16, 19)).toEqual({ kind: 'move', startOffset: 10, endOffset: 13 });
    expect(next.slice(10, 13)).toBe('fox');
    expect(rebaseRange(TEXT, TEXT, 16, 19)).toEqual({ kind: 'keep' });
  });

  it('stretches a range when the edit is strictly inside the annotated words', () => {
    const next = TEXT.replace('quick brown fox', 'quick, brown fox');
    const outcome = rebaseRange(TEXT, next, 4, 19);
    expect(outcome).toEqual({ kind: 'move', startOffset: 4, endOffset: 20 });
    expect(next.slice(4, 20)).toBe('quick, brown fox');
  });

  it('follows the annotated quote when the edit overlaps it but the words survive once', () => {
    const next = 'A fox jumps over the lazy dog.';
    const outcome = rebaseRange(TEXT, next, 16, 19); // "fox"
    expect(outcome).toEqual({ kind: 'move', startOffset: 2, endOffset: 5 });
  });

  it('drops the range when the annotated words were rewritten', () => {
    const next = TEXT.replace('lazy', 'sleepy');
    expect(rebaseRange(TEXT, next, 35, 39)).toEqual({ kind: 'drop' });
  });
});

function readingMaterial(id: string, paragraphs: { id: string; en: string }[]): Material {
  return materialFixture(id, {
    blocks: [
      BlockSchema.parse({
        id: 'b1',
        title: '阅读',
        type: 'reading_mcq',
        paragraphs,
        questions: [],
      }),
    ],
  });
}

function mark(id: string, paragraphId: string, start: number, end: number): AnnotationEvent {
  return { ...annotationEvent(id, 'c-1', 'm-1', 1), blockId: 'b1', paragraphId, startOffset: start, endOffset: end };
}

describe('planAnnotationRebase', () => {
  it('moves, drops and deletes annotations of removed paragraphs, leaving unchanged ones alone', () => {
    const before = readingMaterial('m-1', [
      { id: 'p1', en: TEXT },
      { id: 'p2', en: 'Second paragraph.' },
      { id: 'p3', en: 'Unchanged paragraph.' },
    ]);
    const after = readingMaterial('m-1', [
      { id: 'p1', en: TEXT.replace('brown', 'dark brown').replace('lazy', 'sleepy') },
      { id: 'p3', en: 'Unchanged paragraph.' },
    ]);
    const plan = planAnnotationRebase(before, after, [
      mark('a-fox', 'p1', 16, 19),
      mark('a-lazy', 'p1', 35, 39),
      mark('a-p2', 'p2', 0, 6),
      mark('a-p3', 'p3', 0, 9),
    ]);
    expect(plan.updates.map((item) => [item.id, item.startOffset, item.endOffset])).toEqual([
      ['a-fox', 21, 24],
    ]);
    expect(plan.deletions.sort()).toEqual(['a-lazy', 'a-p2']);
  });
});

describe('rebaseAnnotationsForMaterialEdit', () => {
  afterEach(async () => {
    await disposeHarnesses();
  });

  it('persists the rebase for every class so marks stay on the same words', async () => {
    const h = createHarness('annotation-rebase');
    const before = readingMaterial('m-1', [{ id: 'p1', en: TEXT }]);
    const after = readingMaterial('m-1', [{ id: 'p1', en: `Look! ${TEXT}` }]);
    await h.adapter.appendMemoryEvent(mark('a-1', 'p1', 16, 19));
    await h.adapter.appendMemoryEvent({ ...mark('a-2', 'p1', 35, 39), classId: 'c-2' });

    await rebaseAnnotationsForMaterialEdit(h.adapter, before, after);

    const events = await h.adapter.queryMemoryEvents({ materialId: 'm-1', type: 'ANNOTATION' });
    const text = after.blocks[0] !== undefined && 'paragraphs' in after.blocks[0] ? after.blocks[0].paragraphs[0]?.en ?? '' : '';
    const quotes = events.map((event) =>
      event.type === 'ANNOTATION' ? text.slice(event.startOffset, event.endOffset) : '',
    );
    expect(quotes.sort()).toEqual(['fox', 'lazy']);
  });
});
