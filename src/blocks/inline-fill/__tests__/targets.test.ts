import { describe, expect, it } from 'vitest';
import { createBlockRegistry } from '../../../core/registry';
import type { BlockStepContext } from '../../../core/registry';
import { inlineFillPlugin } from '../index';
import {
  findParagraphIdForBlank,
  getInlineFillStepTargets,
  getVisibleFillBlanks,
} from '../targets';
import {
  makeBlank,
  makeInlineFillBlock,
  makeParagraph,
  makeResults,
} from './fixtures';

const ALL_CTX: BlockStepContext = { onlyDifficult: false, questionResults: {} };

describe('findParagraphIdForBlank', () => {
  it('finds the paragraph that owns the gap number', () => {
    const block = makeInlineFillBlock();
    expect(findParagraphIdForBlank(block, '36')).toBe('p1');
    expect(findParagraphIdForBlank(block, '37')).toBe('p1');
    expect(findParagraphIdForBlank(block, '38')).toBe('p2');
  });

  it('tolerates whitespace inside the placeholder and trims the number', () => {
    const block = makeInlineFillBlock({
      paragraphs: [makeParagraph('p9', 'A {{ 39 }} gap and {{40}} gap.')],
      blanks: [makeBlank({ id: 'b9', number: '39' }), makeBlank({ id: 'b10', number: '40' })],
    });
    expect(findParagraphIdForBlank(block, '39')).toBe('p9');
    expect(findParagraphIdForBlank(block, '40')).toBe('p9');
  });

  it('returns undefined for an orphan blank whose number never appears', () => {
    const block = makeInlineFillBlock();
    expect(findParagraphIdForBlank(block, '99')).toBeUndefined();
  });

  it('returns undefined when the block has no paragraphs', () => {
    const block = makeInlineFillBlock({ paragraphs: [] });
    expect(findParagraphIdForBlank(block, '36')).toBeUndefined();
  });

  it('returns the first hosting paragraph when a number appears more than once', () => {
    const block = makeInlineFillBlock({
      paragraphs: [
        makeParagraph('p-first', 'One {{36}} here.'),
        makeParagraph('p-second', 'Two {{36}} there.'),
      ],
    });
    expect(findParagraphIdForBlank(block, '36')).toBe('p-first');
  });
});

describe('getVisibleFillBlanks', () => {
  it('returns every blank in block order when onlyDifficult is false', () => {
    const block = makeInlineFillBlock();
    expect(getVisibleFillBlanks(block, ALL_CTX).map((blank) => blank.id)).toEqual([
      'b1',
      'b2',
      'b3',
    ]);
  });

  it('keeps critical and warning blanks but hides mastered and unrated ones', () => {
    const block = makeInlineFillBlock();
    const ctx: BlockStepContext = {
      onlyDifficult: true,
      questionResults: makeResults([
        ['b1', 'critical'],
        ['b2', 'warning'],
        ['b3', 'mastered'],
      ]),
    };
    expect(getVisibleFillBlanks(block, ctx).map((blank) => blank.id)).toEqual(['b1', 'b2']);
  });

  it('hides every blank when onlyDifficult is on and nothing has been rated', () => {
    const block = makeInlineFillBlock();
    expect(getVisibleFillBlanks(block, { onlyDifficult: true, questionResults: {} })).toEqual(
      [],
    );
  });

  it('ignores results for ids that are not blanks in the block', () => {
    const block = makeInlineFillBlock();
    const ctx: BlockStepContext = {
      onlyDifficult: true,
      questionResults: makeResults([
        ['b1', 'critical'],
        ['ghost', 'critical'],
      ]),
    };
    expect(getVisibleFillBlanks(block, ctx).map((blank) => blank.id)).toEqual(['b1']);
  });

  it('returns an empty list for a block with no blanks', () => {
    const block = makeInlineFillBlock({ blanks: [] });
    expect(getVisibleFillBlanks(block, ALL_CTX)).toEqual([]);
  });
});

describe('getInlineFillStepTargets', () => {
  it('maps each empty blank to question id, number and hosting paragraph', () => {
    const block = makeInlineFillBlock();
    expect(getInlineFillStepTargets(block, ALL_CTX)).toEqual([
      { questionId: 'b1', questionNumber: '36', paragraphId: 'p1' },
      { questionId: 'b2', questionNumber: '37', paragraphId: 'p1' },
      { questionId: 'b3', questionNumber: '38', paragraphId: 'p2' },
    ]);
  });

  it('filters targets through the shared onlyDifficult rule', () => {
    const block = makeInlineFillBlock();
    const ctx: BlockStepContext = {
      onlyDifficult: true,
      questionResults: makeResults([
        ['b1', 'critical'],
        ['b2', 'warning'],
        ['b3', 'mastered'],
      ]),
    };
    expect(getInlineFillStepTargets(block, ctx)).toEqual([
      { questionId: 'b1', questionNumber: '36', paragraphId: 'p1' },
      { questionId: 'b2', questionNumber: '37', paragraphId: 'p1' },
    ]);
  });

  it('keeps an orphan blank as a target without a paragraphId', () => {
    const block = makeInlineFillBlock({
      blanks: [
        makeBlank({ id: 'b1', number: '36' }),
        makeBlank({ id: 'orphan', number: '99' }),
      ],
    });
    const targets = getInlineFillStepTargets(block, ALL_CTX);
    expect(targets).toHaveLength(2);
    expect(targets[0]).toEqual({ questionId: 'b1', questionNumber: '36', paragraphId: 'p1' });
    const orphan = targets[1];
    expect(orphan?.questionId).toBe('orphan');
    expect(orphan?.questionNumber).toBe('99');
    expect(orphan?.paragraphId).toBeUndefined();
  });

  it('maps a gap written with spaces to its paragraph', () => {
    const block = makeInlineFillBlock({
      paragraphs: [makeParagraph('p1', 'A {{ 36 }} gap.')],
      blanks: [makeBlank({ id: 'b1', number: '36' })],
    });
    expect(getInlineFillStepTargets(block, ALL_CTX)).toEqual([
      { questionId: 'b1', questionNumber: '36', paragraphId: 'p1' },
    ]);
  });

  it('returns no targets for a block without blanks', () => {
    const block = makeInlineFillBlock({ blanks: [], paragraphs: [] });
    expect(getInlineFillStepTargets(block, ALL_CTX)).toEqual([]);
    expect(
      getInlineFillStepTargets(block, { onlyDifficult: true, questionResults: {} }),
    ).toEqual([]);
  });
});

describe('inlineFillPlugin registration contract', () => {
  it('declares the inline_fill block type and its views', () => {
    expect(inlineFillPlugin.type).toBe('inline_fill');
    expect(inlineFillPlugin.displayName).toBe('语法填空');
    expect(typeof inlineFillPlugin.TeachView).toBe('function');
    expect(typeof inlineFillPlugin.QuickEditView).toBe('function');
    expect(typeof inlineFillPlugin.PrintView).toBe('function');
  });

  it('registers into a fresh block registry and serves filtered step targets', () => {
    const registry = createBlockRegistry();
    registry.register(inlineFillPlugin);
    expect(registry.has('inline_fill')).toBe(true);
    const registered = registry.get('inline_fill');
    expect(registered).toBeDefined();

    const block = makeInlineFillBlock();
    const ctx: BlockStepContext = {
      onlyDifficult: true,
      questionResults: makeResults([
        ['b1', 'critical'],
        ['b2', 'mastered'],
        ['b3', 'warning'],
      ]),
    };
    const expected = [
      { questionId: 'b1', questionNumber: '36', paragraphId: 'p1' },
      { questionId: 'b3', questionNumber: '38', paragraphId: 'p2' },
    ];
    expect(registered?.getStepTargets(block, ctx)).toEqual(expected);
    expect(inlineFillPlugin.getStepTargets(block, ctx)).toEqual(expected);
  });
});
