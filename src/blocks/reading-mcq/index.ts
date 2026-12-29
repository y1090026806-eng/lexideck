import type { BlockPlugin } from '../../core/registry/block-plugin';
import { ReadingPrintView } from './PrintView';
import { ReadingQuickEditView } from './QuickEditView';
import { ReadingTeachView } from './TeachView';
import { getReadingStepTargets, getVisibleQuestions, resolveEvidence } from './steps';

/**
 * Reading-comprehension multiple-choice plugin (`reading_mcq`).
 *
 * Registered by `src/blocks/index.ts`; pages only see the generic
 * `BlockPlugin` contract. Teach/Edit/Print views are also exported by name for
 * direct use in integration tests.
 */
export const readingMcqPlugin: BlockPlugin<'reading_mcq'> = {
  type: 'reading_mcq',
  displayName: '阅读理解',
  description: '阅读理解选择题：原文依据定位、错题评级与三栏解析',
  getStepTargets: getReadingStepTargets,
  supportsColumnView: (block) => block.questions.length > 0,
  TeachView: ReadingTeachView,
  QuickEditView: ReadingQuickEditView,
  PrintView: ReadingPrintView,
};

export { ReadingTeachView, ReadingQuickEditView, ReadingPrintView };
export { getReadingStepTargets, getVisibleQuestions, resolveEvidence };
export type { ResolvedEvidence } from './steps';
export type {
  ReadingAnchor,
  ReadingAnalysis,
  ReadingDistractor,
  ReadingMcqBlock,
  ReadingOption,
  ReadingParagraph,
  ReadingQuestion,
} from './types';
