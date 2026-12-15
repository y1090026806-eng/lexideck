import type { BlockStepContext, StepTarget } from '../../core/registry/step-types';
import { isQuestionVisible } from '../shared/filter';
import { parseGapParagraph } from '../shared/gap-tokens';
import type { InlineFillBlank, InlineFillBlock } from './display';

/**
 * Find the paragraph that hosts `{{number}}` for a blank. Returns `undefined`
 * for an orphan blank (a blank whose placeholder never appears in a paragraph);
 * such blanks still count as questions for step navigation and grading.
 */
export function findParagraphIdForBlank(
  block: InlineFillBlock,
  number: string,
): string | undefined {
  for (const paragraph of block.paragraphs) {
    if (parseGapParagraph(paragraph.en).gapNumbers.includes(number)) {
      return paragraph.id;
    }
  }
  return undefined;
}

/** Blanks that survive the `onlyDifficult` filter, in block order. */
export function getVisibleFillBlanks(
  block: InlineFillBlock,
  context: Pick<BlockStepContext, 'onlyDifficult' | 'questionResults'>,
): InlineFillBlank[] {
  return block.blanks.filter((blank) =>
    isQuestionVisible(blank.id, context.onlyDifficult, context.questionResults),
  );
}

/**
 * Step targets for the generic spotlight/stepper: one target per visible blank,
 * mapped from the blank's gap number to the paragraph that owns it.
 */
export function getInlineFillStepTargets(
  block: InlineFillBlock,
  context: BlockStepContext,
): StepTarget[] {
  return getVisibleFillBlanks(block, context).map((blank) => ({
    questionId: blank.id,
    questionNumber: blank.number,
    paragraphId: findParagraphIdForBlank(block, blank.number),
  }));
}
