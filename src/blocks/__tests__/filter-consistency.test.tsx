import { describe, expect, it } from 'vitest';
import {
  MATERIAL_ID,
  allMasteredResults,
  choiceBlock,
  fillBlock,
  gapBlock,
  material,
  questionResults,
  readingBlock,
} from './fixtures';
import { corePlugin, stepContext } from './helpers';

const CORE_TYPES = ['reading_mcq', 'gap_matching', 'inline_choice', 'inline_fill'];
const DIFFICULT_CONTEXT = stepContext(true, questionResults);
const EMPTY_CONTEXT = stepContext(true, allMasteredResults);

describe('filter consistency across all four core blocks', () => {
  it('keeps exactly the critical/warning items when onlyDifficult is on', () => {
    expect(
      corePlugin('reading_mcq')
        .getStepTargets(readingBlock, DIFFICULT_CONTEXT)
        .map((target) => target.questionId),
    ).toEqual(['q-1', 'q-2']);
    expect(
      corePlugin('gap_matching')
        .getStepTargets(gapBlock, DIFFICULT_CONTEXT)
        .map((target) => target.questionId),
    ).toEqual(['gap-1', 'gap-2']);
    expect(
      corePlugin('inline_choice')
        .getStepTargets(choiceBlock, DIFFICULT_CONTEXT)
        .map((target) => target.questionId),
    ).toEqual(['choice-b1', 'choice-b2']);
    expect(
      corePlugin('inline_fill')
        .getStepTargets(fillBlock, DIFFICULT_CONTEXT)
        .map((target) => target.questionId),
    ).toEqual(['fill-b1', 'fill-b2']);
  });

  it('returns no targets for any block when onlyDifficult hides everything', () => {
    expect(corePlugin('reading_mcq').getStepTargets(readingBlock, EMPTY_CONTEXT)).toEqual([]);
    expect(corePlugin('gap_matching').getStepTargets(gapBlock, EMPTY_CONTEXT)).toEqual([]);
    expect(corePlugin('inline_choice').getStepTargets(choiceBlock, EMPTY_CONTEXT)).toEqual([]);
    expect(corePlugin('inline_fill').getStepTargets(fillBlock, EMPTY_CONTEXT)).toEqual([]);
  });

  it('ships a validated material fixture with one block per core type', () => {
    expect(material.id).toBe(MATERIAL_ID);
    expect(material.blocks.map((block) => block.type)).toEqual(CORE_TYPES);
    expect(questionResults['q-1']?.difficulty).toBe('critical');
    expect(questionResults['q-4']).toBeUndefined();
  });
});
