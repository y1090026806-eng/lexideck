import type {
  ChoiceOptionPatch,
  ChoiceParagraphPatch,
  InlineChoiceBlock,
} from '../types';

/**
 * Immutable QuickEdit helpers for inline-choice. Every helper returns a new
 * block and only replaces the touched field: ids, blank numbers, option labels
 * and every other paragraph/blank survive untouched.
 */

export function updateChoiceTitle(block: InlineChoiceBlock, title: string): InlineChoiceBlock {
  return { ...block, title };
}

export function updateChoiceSubtitle(
  block: InlineChoiceBlock,
  subtitle: string,
): InlineChoiceBlock {
  return { ...block, subtitle };
}

export function updateChoiceParagraph(
  block: InlineChoiceBlock,
  paragraphId: string,
  patch: ChoiceParagraphPatch,
): InlineChoiceBlock {
  return {
    ...block,
    paragraphs: block.paragraphs.map((paragraph) => {
      if (paragraph.id !== paragraphId) return paragraph;
      return {
        ...paragraph,
        ...(patch.en !== undefined ? { en: patch.en } : {}),
        ...(patch.zh !== undefined ? { zh: patch.zh } : {}),
      };
    }),
  };
}

export function updateChoiceOption(
  block: InlineChoiceBlock,
  blankId: string,
  label: string,
  patch: ChoiceOptionPatch,
): InlineChoiceBlock {
  return {
    ...block,
    blanks: block.blanks.map((blank) => {
      if (blank.id !== blankId) return blank;
      return {
        ...blank,
        options: blank.options.map((option) => {
          if (option.label !== label) return option;
          return {
            ...option,
            ...(patch.text !== undefined ? { text: patch.text } : {}),
            ...(patch.zh !== undefined ? { zh: patch.zh } : {}),
          };
        }),
      };
    }),
  };
}

export function updateChoiceAnswer(
  block: InlineChoiceBlock,
  blankId: string,
  answer: string,
): InlineChoiceBlock {
  return {
    ...block,
    blanks: block.blanks.map((blank) =>
      blank.id === blankId ? { ...blank, answer } : blank,
    ),
  };
}

export function updateChoiceClue(
  block: InlineChoiceBlock,
  blankId: string,
  clue: string,
): InlineChoiceBlock {
  return {
    ...block,
    blanks: block.blanks.map((blank) =>
      blank.id === blankId ? { ...blank, clue } : blank,
    ),
  };
}
