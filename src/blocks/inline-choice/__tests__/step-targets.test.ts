import { describe, expect, it } from 'vitest';
import {
  InlineChoicePrintView,
  InlineChoiceQuickEditView,
  InlineChoiceTeachView,
  getInlineChoiceStepTargets,
  inlineChoicePlugin,
} from '../index';
import {
  P1_EN,
  P2_EN,
  blankAt,
  makeChoiceBlock,
  makeParagraph,
  makeResults,
} from './fixtures';

describe('inlineChoicePlugin', () => {
  it('declares the inline_choice plugin contract with all three views and step targets', () => {
    expect(inlineChoicePlugin.type).toBe('inline_choice');
    expect(inlineChoicePlugin.displayName.length).toBeGreaterThan(0);
    expect(inlineChoicePlugin.description?.length ?? 0).toBeGreaterThan(0);
    expect(inlineChoicePlugin.getStepTargets).toBe(getInlineChoiceStepTargets);
    expect(inlineChoicePlugin.TeachView).toBe(InlineChoiceTeachView);
    expect(inlineChoicePlugin.QuickEditView).toBe(InlineChoiceQuickEditView);
    expect(inlineChoicePlugin.PrintView).toBe(InlineChoicePrintView);
  });

  it('resolves each blank to its question id, number and containing paragraph', () => {
    const block = makeChoiceBlock();
    const targets = inlineChoicePlugin.getStepTargets(block, {
      onlyDifficult: false,
      questionResults: {},
    });

    expect(targets).toEqual([
      { questionId: 'b1', questionNumber: '21', paragraphId: 'p1' },
      { questionId: 'b2', questionNumber: '22', paragraphId: 'p1' },
      { questionId: 'b3', questionNumber: '23', paragraphId: 'p2' },
    ]);
    // Inline-choice blanks have no evidence anchors.
    for (const target of targets) {
      expect(target).not.toHaveProperty('evidenceAnchorId');
    }
  });

  it('follows the {{number}} token rather than the blank or paragraph array order', () => {
    const base = makeChoiceBlock();
    const block = makeChoiceBlock({
      paragraphs: [
        makeParagraph('p2', '{{23}} I was nervous, I finished the talk.'),
        makeParagraph('p1', P1_EN),
      ],
      blanks: [blankAt(base, 2), blankAt(base, 0), blankAt(base, 1)],
    });

    const targets = getInlineChoiceStepTargets(block, {
      onlyDifficult: false,
      questionResults: {},
    });

    // Target order follows the blanks list; paragraphId follows the token.
    expect(targets.map((target) => target.questionId)).toEqual(['b3', 'b1', 'b2']);
    expect(targets.map((target) => target.paragraphId)).toEqual(['p2', 'p1', 'p1']);
  });

  it('omits paragraphId for a blank whose token is absent from every paragraph', () => {
    const base = makeChoiceBlock();
    const block = makeChoiceBlock({
      paragraphs: [makeParagraph('p1', P1_EN), makeParagraph('p2', P2_EN)],
      blanks: [
        ...base.blanks,
        {
          id: 'b4',
          number: '99',
          options: [
            { label: 'A', text: 'alpha' },
            { label: 'B', text: 'beta' },
          ],
          answer: 'A',
          knowledgeTag: 'vocab_context',
          clue: '',
        },
      ],
    });

    const targets = getInlineChoiceStepTargets(block, {
      onlyDifficult: false,
      questionResults: {},
    });

    expect(targets).toHaveLength(4);
    const orphan = targets[3];
    expect(orphan).toEqual({ questionId: 'b4', questionNumber: '99' });
    expect(orphan?.paragraphId).toBeUndefined();
  });

  it('keeps only critical and warning blanks when onlyDifficult is on', () => {
    const block = makeChoiceBlock();
    const questionResults = makeResults([
      ['b1', 'critical'],
      ['b2', 'mastered'],
      ['b3', 'warning'],
    ]);

    const filtered = getInlineChoiceStepTargets(block, {
      onlyDifficult: true,
      questionResults,
    });
    expect(filtered.map((target) => target.questionId)).toEqual(['b1', 'b3']);
    expect(filtered.map((target) => target.paragraphId)).toEqual(['p1', 'p2']);

    // Unrated blanks count as not-difficult and disappear too.
    const unrated = getInlineChoiceStepTargets(block, {
      onlyDifficult: true,
      questionResults: makeResults([['b2', 'warning']]),
    });
    expect(unrated.map((target) => target.questionId)).toEqual(['b2']);

    // Everything mastered → no targets at all.
    const none = getInlineChoiceStepTargets(block, {
      onlyDifficult: true,
      questionResults: makeResults([
        ['b1', 'mastered'],
        ['b2', 'mastered'],
        ['b3', 'mastered'],
      ]),
    });
    expect(none).toEqual([]);
  });

  it('returns every blank when onlyDifficult is off, regardless of results', () => {
    const block = makeChoiceBlock();
    const questionResults = makeResults([
      ['b1', 'mastered'],
      ['b2', 'mastered'],
      ['b3', 'mastered'],
    ]);

    const targets = getInlineChoiceStepTargets(block, {
      onlyDifficult: false,
      questionResults,
    });
    expect(targets.map((target) => target.questionId)).toEqual(['b1', 'b2', 'b3']);
  });
});
