import type { BlockStepContext, StepTarget } from '../../core/registry/step-types';
import { isQuestionVisible } from '../shared';
import { findGapParagraph } from './model';
import type { GapMatchingBlock } from './types';

/**
 * Spotlight / presenter step targets for a gap-matching block.
 *
 * Order follows `block.gaps`. Visibility is decided by the shared
 * `isQuestionVisible` rule so TeachView renders a select for exactly the gaps
 * listed here; hidden gaps fall back to a static numbered placeholder.
 */
export function getGapMatchingStepTargets(
  block: GapMatchingBlock,
  ctx: BlockStepContext,
): StepTarget[] {
  const targets: StepTarget[] = [];
  for (const gap of block.gaps) {
    if (!isQuestionVisible(gap.id, ctx.onlyDifficult, ctx.questionResults)) continue;
    const paragraph = findGapParagraph(block, gap.number);
    const target: StepTarget = { questionId: gap.id, questionNumber: gap.number };
    if (paragraph !== undefined) target.paragraphId = paragraph.id;
    targets.push(target);
  }
  return targets;
}
