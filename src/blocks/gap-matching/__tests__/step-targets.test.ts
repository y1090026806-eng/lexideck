import { describe, expect, it } from 'vitest';
import { gapMatchingPlugin } from '..';
import { getGapMatchingStepTargets } from '../step-targets';
import { makeGapBlock } from './fixtures';

describe('gap-matching plugin contract', () => {
  it('registers the gap_matching type with all three views and the target resolver', () => {
    expect(gapMatchingPlugin.type).toBe('gap_matching');
    expect(gapMatchingPlugin.displayName.length).toBeGreaterThan(0);
    expect(gapMatchingPlugin.getStepTargets).toBe(getGapMatchingStepTargets);
    expect(typeof gapMatchingPlugin.TeachView).toBe('function');
    expect(typeof gapMatchingPlugin.QuickEditView).toBe('function');
    expect(typeof gapMatchingPlugin.PrintView).toBe('function');
  });
});

describe('getGapMatchingStepTargets', () => {
  it('maps every gap to {questionId, questionNumber, paragraphId} in gap order', () => {
    const targets = getGapMatchingStepTargets(makeGapBlock(), {
      onlyDifficult: false,
      questionResults: {},
    });
    expect(targets).toEqual([
      { questionId: 'gap-1', questionNumber: '36', paragraphId: 'p1' },
      { questionId: 'gap-2', questionNumber: '37', paragraphId: 'p2' },
    ]);
  });

  it('finds the paragraph by parsing gap numbers rather than by gap position', () => {
    const block = makeGapBlock({
      paragraphs: [
        { id: 'second', en: 'The second paragraph has {{37}} only.', anchors: [] },
        { id: 'first', en: 'The first paragraph has {{36}} only.', anchors: [] },
      ],
    });
    const targets = getGapMatchingStepTargets(block, {
      onlyDifficult: false,
      questionResults: {},
    });
    expect(targets).toEqual([
      { questionId: 'gap-1', questionNumber: '36', paragraphId: 'first' },
      { questionId: 'gap-2', questionNumber: '37', paragraphId: 'second' },
    ]);
  });

  it('leaves paragraphId undefined for a gap whose number has no placeholder', () => {
    const block = makeGapBlock({
      paragraphs: [{ id: 'p1', en: 'Only {{36}} is placed here.', anchors: [] }],
    });
    const targets = getGapMatchingStepTargets(block, {
      onlyDifficult: false,
      questionResults: {},
    });
    expect(targets).toEqual([
      { questionId: 'gap-1', questionNumber: '36', paragraphId: 'p1' },
      { questionId: 'gap-2', questionNumber: '37' },
    ]);
    expect('paragraphId' in (targets[1] ?? {})).toBe(false);
  });

  it('keeps only critical / warning gaps in onlyDifficult mode', () => {
    const block = makeGapBlock();
    const targets = getGapMatchingStepTargets(block, {
      onlyDifficult: true,
      questionResults: {
        'gap-1': { difficulty: 'critical' },
        'gap-2': { difficulty: 'mastered' },
      },
    });
    expect(targets).toEqual([
      { questionId: 'gap-1', questionNumber: '36', paragraphId: 'p1' },
    ]);

    const warningTargets = getGapMatchingStepTargets(block, {
      onlyDifficult: true,
      questionResults: {
        'gap-1': { difficulty: 'mastered' },
        'gap-2': { difficulty: 'warning', accuracyRate: 42 },
      },
    });
    expect(warningTargets).toEqual([
      { questionId: 'gap-2', questionNumber: '37', paragraphId: 'p2' },
    ]);
  });

  it('returns no targets when onlyDifficult is on and nothing is rated', () => {
    const targets = getGapMatchingStepTargets(makeGapBlock(), {
      onlyDifficult: true,
      questionResults: {},
    });
    expect(targets).toEqual([]);
  });

  it('returns all gaps when onlyDifficult is off regardless of ratings', () => {
    const targets = getGapMatchingStepTargets(makeGapBlock(), {
      onlyDifficult: false,
      questionResults: { 'gap-1': { difficulty: 'mastered' } },
    });
    expect(targets.map((target) => target.questionId)).toEqual(['gap-1', 'gap-2']);
  });
});
