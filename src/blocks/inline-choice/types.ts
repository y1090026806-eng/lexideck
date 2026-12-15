import type { BlockOfType } from '../../core/registry/block-plugin';

/** Inline-choice (语境选词) block: paragraphs carry `{{blankNumber}}` tokens. */
export type InlineChoiceBlock = BlockOfType<'inline_choice'>;

export type ChoiceParagraph = InlineChoiceBlock['paragraphs'][number];
export type ChoiceBlank = InlineChoiceBlock['blanks'][number];
export type ChoiceOption = ChoiceBlank['options'][number];

/** Teacher's current selection per blank id. */
export type ChoiceSelections = Record<string, string>;

/** Grading state of a blank in the Teach view. */
export type ChoiceResultState = 'ungraded' | 'correct' | 'wrong';

/** Patch accepted by the QuickEdit paragraph helper. */
export interface ChoiceParagraphPatch {
  en?: string;
  zh?: string;
}

/** Patch accepted by the QuickEdit option helper. */
export interface ChoiceOptionPatch {
  text?: string;
  zh?: string;
}
