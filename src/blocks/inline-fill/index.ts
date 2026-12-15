import type { BlockPlugin } from '../../core/registry/block-plugin';
import { PrintView } from './PrintView';
import { QuickEditView } from './QuickEditView';
import { TeachView } from './TeachView';
import { getInlineFillStepTargets } from './targets';

/**
 * Inline-fill (语法填空) block plugin.
 *
 * One blank = one step target. Targets are filtered through the shared
 * `onlyDifficult` rule so step navigation, Teach cards/inputs and Print entries
 * always describe the same visible question set.
 */
export const inlineFillPlugin: BlockPlugin<'inline_fill'> = {
  type: 'inline_fill',
  displayName: '语法填空',
  description: '内联输入 + 自动批改',
  getStepTargets: (block, context) => getInlineFillStepTargets(block, context),
  TeachView,
  QuickEditView,
  PrintView,
};

export default inlineFillPlugin;

export { TeachView, QuickEditView, PrintView };
export {
  formatHint,
  indexBlanksById,
  indexBlanksByNumber,
} from './display';
export type { InlineFillBlank, InlineFillBlock, InlineFillParagraph } from './display';
export {
  formatFillScore,
  gradeFillAnswers,
  isFillAnswerCorrect,
  normalizeFillAnswer,
} from './grading';
export type { FillBlankLike, FillGradeSummary } from './grading';
export {
  findParagraphIdForBlank,
  getInlineFillStepTargets,
  getVisibleFillBlanks,
} from './targets';
export {
  addAcceptedAnswer,
  removeAcceptedAnswer,
  replaceBlank,
  replaceParagraph,
  updateAcceptedAnswer,
  updateBlankAnalysis,
  updateBlankHint,
  updateFillSubtitle,
  updateFillTitle,
  updateParagraphText,
} from './edit-utils';
