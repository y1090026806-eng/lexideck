import type { InlineFillBlock, InlineFillBlank, InlineFillParagraph } from './display';

/**
 * Immutable QuickEdit transforms. Every helper returns a brand-new block (or
 * the same reference when a no-op is requested), never mutates the input, and
 * preserves blank/paragraph ids and numbers unless they are the field edited.
 */

export function updateFillTitle(block: InlineFillBlock, title: string): InlineFillBlock {
  return { ...block, title };
}

export function updateFillSubtitle(block: InlineFillBlock, subtitle: string): InlineFillBlock {
  return { ...block, subtitle };
}

export function replaceParagraph(
  block: InlineFillBlock,
  paragraphId: string,
  updater: (paragraph: InlineFillParagraph) => InlineFillParagraph,
): InlineFillBlock {
  return {
    ...block,
    paragraphs: block.paragraphs.map((paragraph) =>
      paragraph.id === paragraphId ? updater(paragraph) : paragraph,
    ),
  };
}

/** Edit a paragraph's English text (`en`) or Chinese translation (`zh`). */
export function updateParagraphText(
  block: InlineFillBlock,
  paragraphId: string,
  field: 'en' | 'zh',
  value: string,
): InlineFillBlock {
  return replaceParagraph(block, paragraphId, (paragraph) =>
    field === 'en' ? { ...paragraph, en: value } : { ...paragraph, zh: value },
  );
}

export function replaceBlank(
  block: InlineFillBlock,
  blankId: string,
  updater: (blank: InlineFillBlank) => InlineFillBlank,
): InlineFillBlock {
  return {
    ...block,
    blanks: block.blanks.map((blank) => (blank.id === blankId ? updater(blank) : blank)),
  };
}

/** Edit a blank's hint. Clearing the field stores `''`; rendering treats it as absent. */
export function updateBlankHint(
  block: InlineFillBlock,
  blankId: string,
  hint: string,
): InlineFillBlock {
  return replaceBlank(block, blankId, (blank) => ({ ...blank, hint }));
}

export function updateBlankAnalysis(
  block: InlineFillBlock,
  blankId: string,
  analysis: string,
): InlineFillBlock {
  return replaceBlank(block, blankId, (blank) => ({ ...blank, analysis }));
}

/**
 * Edit one accepted answer in place; ids, numbers and sibling answers are kept.
 * A schema-valid blank with zero accepted answers is treated as one empty
 * primary slot, so typing into the first editor field materializes it.
 */
export function updateAcceptedAnswer(
  block: InlineFillBlock,
  blankId: string,
  answerIndex: number,
  value: string,
): InlineFillBlock {
  return replaceBlank(block, blankId, (blank) => {
    if (blank.acceptedAnswers.length === 0) {
      return answerIndex === 0 ? { ...blank, acceptedAnswers: [value] } : blank;
    }
    if (answerIndex < 0 || answerIndex >= blank.acceptedAnswers.length) return blank;
    const acceptedAnswers = blank.acceptedAnswers.map((answer, index) =>
      index === answerIndex ? value : answer,
    );
    return { ...blank, acceptedAnswers };
  });
}

/** Append a new empty accepted-answer slot (the editor keeps at least one). */
export function addAcceptedAnswer(block: InlineFillBlock, blankId: string): InlineFillBlock {
  return replaceBlank(block, blankId, (blank) => ({
    ...blank,
    acceptedAnswers:
      blank.acceptedAnswers.length === 0 ? [''] : [...blank.acceptedAnswers, ''],
  }));
}

/**
 * Remove an accepted answer. The primary answer can never be removed: removing
 * the last remaining entry (or an out-of-range index) is a no-op that returns
 * the original block.
 */
export function removeAcceptedAnswer(
  block: InlineFillBlock,
  blankId: string,
  answerIndex: number,
): InlineFillBlock {
  const current = block.blanks.find((blank) => blank.id === blankId);
  if (
    current === undefined ||
    current.acceptedAnswers.length <= 1 ||
    answerIndex < 0 ||
    answerIndex >= current.acceptedAnswers.length
  ) {
    return block;
  }
  return replaceBlank(block, blankId, (blank) => ({
    ...blank,
    acceptedAnswers: blank.acceptedAnswers.filter((_, index) => index !== answerIndex),
  }));
}
