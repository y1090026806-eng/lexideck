import type { BlockStepContext, StepTarget } from '../../core/registry/step-types';
import { findBlankParagraph, getVisibleBlanks } from './model';
import type { InlineChoiceBlock } from './types';

/**
 * One blank = one step target. Targets are filtered with the shared
 * `onlyDifficult` rule so step navigation, the Teach selects/cards and the
 * Print entries always describe the same visible question set.
 *
 * The paragraph anchor is resolved from the `{{blankNumber}}` token rather
 * than the blank's position, so a re-ordered paragraph still points at the
 * paragraph that actually renders the blank.
 */
export function getInlineChoiceStepTargets(
  block: InlineChoiceBlock,
  context: BlockStepContext,
): StepTarget[] {
  const targets: StepTarget[] = [];
  for (const blank of getVisibleBlanks(block, context.onlyDifficult, context.questionResults)) {
    const paragraph = findBlankParagraph(block, blank.number);
    const target: StepTarget = {
      questionId: blank.id,
      questionNumber: blank.number,
    };
    if (paragraph !== undefined) target.paragraphId = paragraph.id;
    targets.push(target);
  }
  return targets;
}
