import type { BlockPlugin } from '../../core/registry/block-plugin';
import { InlineChoicePrintView } from './print/PrintView';
import { InlineChoiceQuickEditView } from './QuickEditView';
import { InlineChoiceTeachView } from './teach/TeachView';
import { getInlineChoiceStepTargets } from './step-targets';

/**
 * Inline-choice / 语境选词 plugin (`inline_choice`).
 *
 * Registered by `src/blocks/index.ts`; pages only see the generic
 * `BlockPlugin` contract. Teach/Edit/Print views and pure helpers are exported
 * by name for direct use in tests and integration wiring.
 */
export const inlineChoicePlugin: BlockPlugin<'inline_choice'> = {
  type: 'inline_choice',
  displayName: '语境选词',
  description: '内联选词：空格下拉选择、选项词义与线索解析',
  getStepTargets: getInlineChoiceStepTargets,
  supportsColumnView: (block) => block.blanks.length > 0,
  TeachView: InlineChoiceTeachView,
  QuickEditView: InlineChoiceQuickEditView,
  PrintView: InlineChoicePrintView,
};

export { InlineChoiceTeachView, InlineChoiceQuickEditView, InlineChoicePrintView };
// Short aliases kept for parity with the other Task 05 plugins' test imports.
export {
  InlineChoiceTeachView as TeachView,
  InlineChoiceQuickEditView as QuickEditView,
  InlineChoicePrintView as PrintView,
};
export { getInlineChoiceStepTargets };
export {
  EMPTY_PRINT_COPY,
  EMPTY_TEACH_COPY,
  countCorrect,
  findBlankParagraph,
  findOptionByLabel,
  formatChoiceOption,
  formatChoiceScore,
  getVisibleBlanks,
  indexBlanksByNumber,
  resultForSelection,
} from './model';
export {
  updateChoiceAnswer,
  updateChoiceClue,
  updateChoiceOption,
  updateChoiceParagraph,
  updateChoiceTitle,
} from './edit/edit-helpers';
export type {
  ChoiceBlank,
  ChoiceOption,
  ChoiceOptionPatch,
  ChoiceParagraph,
  ChoiceParagraphPatch,
  ChoiceResultState,
  ChoiceSelections,
  InlineChoiceBlock,
} from './types';
