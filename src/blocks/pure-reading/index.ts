import type { BlockOfType, BlockPlugin, StepTarget } from '../../core/registry';
import {
  PureReadingPrintView,
  PureReadingQuickEditView,
  PureReadingTeachView,
} from './PureReadingViews';

export function getPureReadingStepTargets(
  block: BlockOfType<'pure_reading'>,
): StepTarget[] {
  return block.complexSentences.map((sentence, index) => ({
    questionId: sentence.id,
    questionNumber: String(index + 1),
  }));
}

export const pureReadingPlugin: BlockPlugin<'pure_reading'> = {
  type: 'pure_reading',
  displayName: '泛读精讲',
  description: '单栏专注阅读 + 长难句一键剥壳',
  getStepTargets: (block) => getPureReadingStepTargets(block),
  TeachView: PureReadingTeachView,
  QuickEditView: PureReadingQuickEditView,
  PrintView: PureReadingPrintView,
};

export default pureReadingPlugin;
