import type { BlockOfType, BlockPlugin, StepTarget } from '../../core/registry';
import { isQuestionVisible } from '../shared';
import { SentenceDrillTeachView } from './SentenceDrillTeachView';
import {
  SentenceDrillPrintView,
  SentenceDrillQuickEditView,
} from './SentenceDrillEditPrintView';
import type { BlockStepContext } from '../../core/registry';

export function getSentenceDrillStepTargets(
  block: BlockOfType<'sentence_drill'>,
  ctx: BlockStepContext,
): StepTarget[] {
  return block.items
    .filter((item) => isQuestionVisible(item.id, ctx.onlyDifficult, ctx.questionResults))
    .map((item) => ({ questionId: item.id, questionNumber: item.number }));
}

export const sentenceDrillPlugin: BlockPlugin<'sentence_drill'> = {
  type: 'sentence_drill',
  displayName: '单句精练',
  description: '单句翻译、改错、仿写与单选练习',
  getStepTargets: getSentenceDrillStepTargets,
  TeachView: SentenceDrillTeachView,
  QuickEditView: SentenceDrillQuickEditView,
  PrintView: SentenceDrillPrintView,
};

export default sentenceDrillPlugin;
