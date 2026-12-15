import type { ReadingMcqBlock, ReadingQuestion } from './types';

/**
 * Pure immutable editing helpers for QuickEditView.
 *
 * Every helper returns a brand-new block object (or the original block when an
 * operation is a no-op) and never mutates its input. Ids, option labels,
 * evidence anchors, knowledge tags and anchor metadata are always preserved.
 */

/** Patch the English and/or Chinese text of one paragraph, keeping its anchors. */
export function patchParagraph(
  block: ReadingMcqBlock,
  paragraphId: string,
  patch: { en?: string; zh?: string },
): ReadingMcqBlock {
  return {
    ...block,
    paragraphs: block.paragraphs.map((paragraph) =>
      paragraph.id === paragraphId ? { ...paragraph, ...patch } : paragraph,
    ),
  };
}

/** Apply an immutable updater to one question; other questions keep identity. */
export function patchQuestion(
  block: ReadingMcqBlock,
  questionId: string,
  updater: (question: ReadingQuestion) => ReadingQuestion,
): ReadingMcqBlock {
  return {
    ...block,
    questions: block.questions.map((question) =>
      question.id === questionId ? updater(question) : question,
    ),
  };
}

/** Change one option's text; labels and option order stay untouched. */
export function patchOptionText(
  block: ReadingMcqBlock,
  questionId: string,
  label: string,
  text: string,
): ReadingMcqBlock {
  return patchQuestion(block, questionId, (question) => ({
    ...question,
    options: question.options.map((option) =>
      option.label === label ? { ...option, text } : option,
    ),
  }));
}

/** Change the correct answer label of one question. */
export function patchAnswer(block: ReadingMcqBlock, questionId: string, answer: string): ReadingMcqBlock {
  return patchQuestion(block, questionId, (question) => ({ ...question, answer }));
}

/** Patch `whyCorrect` and/or `takeaway` while preserving distractors. */
export function patchAnalysis(
  block: ReadingMcqBlock,
  questionId: string,
  patch: { whyCorrect?: string; takeaway?: string },
): ReadingMcqBlock {
  return patchQuestion(block, questionId, (question) => ({
    ...question,
    analysis: { ...question.analysis, ...patch },
  }));
}

/** Change the reason text of one distractor, keeping its label and position. */
export function patchDistractorReason(
  block: ReadingMcqBlock,
  questionId: string,
  label: string,
  reason: string,
): ReadingMcqBlock {
  return patchQuestion(block, questionId, (question) => ({
    ...question,
    analysis: {
      ...question.analysis,
      distractors: question.analysis.distractors.map((item) =>
        item.label === label ? { ...item, reason } : item,
      ),
    },
  }));
}

/**
 * Pick the label for a new distractor: the first option label not already used
 * by a distractor, else the first unused A–Z letter, else `null` (nothing left
 * to add, so the "add" button is disabled).
 */
export function nextDistractorLabel(question: ReadingQuestion): string | null {
  const used = new Set(question.analysis.distractors.map((item) => item.label));
  for (const option of question.options) {
    if (!used.has(option.label)) {
      return option.label;
    }
  }
  for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    if (!used.has(letter)) {
      return letter;
    }
  }
  return null;
}

/** Append an empty distractor with the next free label; no-op when none is free. */
export function addDistractor(block: ReadingMcqBlock, questionId: string): ReadingMcqBlock {
  const question = block.questions.find((item) => item.id === questionId);
  if (question === undefined) {
    return block;
  }
  const label = nextDistractorLabel(question);
  if (label === null) {
    return block;
  }
  return patchQuestion(block, questionId, (current) => ({
    ...current,
    analysis: {
      ...current.analysis,
      distractors: [...current.analysis.distractors, { label, reason: '' }],
    },
  }));
}

/** Remove the distractor with `label`; a missing label leaves the block unchanged. */
export function removeDistractor(
  block: ReadingMcqBlock,
  questionId: string,
  label: string,
): ReadingMcqBlock {
  return patchQuestion(block, questionId, (question) => ({
    ...question,
    analysis: {
      ...question.analysis,
      distractors: question.analysis.distractors.filter((item) => item.label !== label),
    },
  }));
}
