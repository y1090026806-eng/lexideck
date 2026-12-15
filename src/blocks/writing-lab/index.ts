import type { BlockOfType, BlockPlugin, StepTarget } from '../../core/registry';
import {
  WritingLabPrintView,
  WritingLabQuickEditView,
  WritingLabTeachView,
} from './WritingLabViews';

export function getWritingLabStepTargets(
  block: BlockOfType<'writing_lab'>,
): StepTarget[] {
  if (block.scaffoldingSteps.length > 0) {
    return block.scaffoldingSteps.map((_, index) => ({
      questionId: `${block.id}-step-${index}`,
      questionNumber: String(index + 1),
    }));
  }
  const sampleTargets: StepTarget[] = [];
  if (block.sampleBasic !== undefined && block.sampleBasic.trim() !== '') {
    sampleTargets.push({ questionId: `${block.id}-basic`, questionNumber: '基础' });
  }
  if (block.sampleAdvanced !== undefined && block.sampleAdvanced.trim() !== '') {
    sampleTargets.push({ questionId: `${block.id}-advanced`, questionNumber: '升格' });
  }
  if (sampleTargets.length > 0) return sampleTargets;
  return [{ questionId: block.id, questionNumber: '1' }];
}

export const writingLabPlugin: BlockPlugin<'writing_lab'> = {
  type: 'writing_lab',
  displayName: '写作讲评',
  description: '双档范文对照 + 读以致写语料召回',
  getStepTargets: getWritingLabStepTargets,
  TeachView: WritingLabTeachView,
  QuickEditView: WritingLabQuickEditView,
  PrintView: WritingLabPrintView,
};

export default writingLabPlugin;
