import type { KnowledgeTag } from '../../core/schema';
import {
  DEFAULT_ANSWER,
  DEFAULT_OPTION_LABELS,
  DEFAULT_QUESTION_TAG,
  allQuestions,
  nextSuffix,
  updateAllSegments,
  updateQuestion,
} from './edit-shared';
import type { ListeningQuestion, ListeningSyncBlock } from './types';

/**
 * Pure, immutable question edits for the QuickEdit form. Each helper returns
 * the input block untouched when the edit is a no-op and otherwise a new block
 * with only the affected question replaced.
 */

/**
 * Append a new multiple-choice question to a segment: A-D options, answer `A`,
 * tag `listening_detail`, and a numeric `number` continuing the block's
 * sequence (`1`, `2`, …; non-numeric section labels are ignored).
 */
export function addQuestion(block: ListeningSyncBlock, segmentId: string): ListeningSyncBlock {
  const questions = allQuestions(block);
  const usedIds = new Set(questions.map((question) => question.id));
  let suffix = nextSuffix(
    questions.map((question) => question.id),
    'q-',
  );
  while (usedIds.has(`q-${suffix}`)) suffix += 1;

  const usedNumbers = new Set(questions.map((question) => question.number));
  const numericNumbers = [...usedNumbers]
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value) && value > 0);
  let nextNumber = (numericNumbers.length === 0 ? questions.length : Math.max(...numericNumbers)) + 1;
  while (usedNumbers.has(String(nextNumber))) nextNumber += 1;

  const question: ListeningQuestion = {
    id: `q-${suffix}`,
    number: String(nextNumber),
    stem: '',
    options: DEFAULT_OPTION_LABELS.map((label) => ({ label, text: '' })),
    answer: DEFAULT_ANSWER,
    knowledgeTag: DEFAULT_QUESTION_TAG,
    analysis: '',
  };
  return updateAllSegments(block, (segment) =>
    segment.id === segmentId
      ? { ...segment, questions: [...segment.questions, question] }
      : segment,
  );
}

/** Remove one question wherever it lives; no-op when the id is unknown. */
export function removeQuestion(block: ListeningSyncBlock, questionId: string): ListeningSyncBlock {
  return updateAllSegments(block, (segment) => {
    const questions = segment.questions.filter((question) => question.id !== questionId);
    return questions.length === segment.questions.length ? segment : { ...segment, questions };
  });
}

export function patchQuestionNumber(
  block: ListeningSyncBlock,
  questionId: string,
  number: string,
): ListeningSyncBlock {
  return updateQuestion(block, questionId, (question) =>
    question.number === number ? question : { ...question, number },
  );
}

export function patchQuestionStem(
  block: ListeningSyncBlock,
  questionId: string,
  stem: string,
): ListeningSyncBlock {
  return updateQuestion(block, questionId, (question) =>
    question.stem === stem ? question : { ...question, stem },
  );
}

/** Update the text of the option at `optionIndex`; out-of-range is a no-op. */
export function patchOptionText(
  block: ListeningSyncBlock,
  questionId: string,
  optionIndex: number,
  text: string,
): ListeningSyncBlock {
  return updateQuestion(block, questionId, (question) => {
    const option = question.options[optionIndex];
    if (option === undefined || option.text === text) return question;
    return {
      ...question,
      options: question.options.map((item, index) =>
        index === optionIndex ? { ...item, text } : item,
      ),
    };
  });
}

export function patchAnswer(
  block: ListeningSyncBlock,
  questionId: string,
  answer: string,
): ListeningSyncBlock {
  return updateQuestion(block, questionId, (question) =>
    question.answer === answer ? question : { ...question, answer },
  );
}

/** Empty/whitespace evidence quote removes the optional key. */
export function patchEvidenceQuote(
  block: ListeningSyncBlock,
  questionId: string,
  raw: string,
): ListeningSyncBlock {
  return updateQuestion(block, questionId, (question) => {
    if (raw.trim() === '') {
      if (question.evidenceQuote === undefined) return question;
      const next: ListeningQuestion = { ...question };
      delete next.evidenceQuote;
      return next;
    }
    return question.evidenceQuote === raw ? question : { ...question, evidenceQuote: raw };
  });
}

export function patchQuestionTag(
  block: ListeningSyncBlock,
  questionId: string,
  knowledgeTag: KnowledgeTag,
): ListeningSyncBlock {
  return updateQuestion(block, questionId, (question) =>
    question.knowledgeTag === knowledgeTag ? question : { ...question, knowledgeTag },
  );
}

export function patchQuestionAnalysis(
  block: ListeningSyncBlock,
  questionId: string,
  analysis: string,
): ListeningSyncBlock {
  return updateQuestion(block, questionId, (question) =>
    question.analysis === analysis ? question : { ...question, analysis },
  );
}
