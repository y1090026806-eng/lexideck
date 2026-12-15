import type { BlockStepContext, QuestionResultsMap, StepTarget } from '../../core/registry/step-types';
import { isQuestionVisible } from '../shared/filter';
import type { ReadingAnchor, ReadingMcqBlock, ReadingParagraph, ReadingQuestion } from './types';

/** Evidence location for one question, resolved against the paragraph anchors. */
export interface ResolvedEvidence {
  evidenceAnchorId?: string;
  paragraphId?: string;
}

function anchorsOf(paragraph: ReadingParagraph): readonly ReadingAnchor[] {
  return Array.isArray(paragraph.anchors) ? paragraph.anchors : [];
}

/**
 * Resolve the evidence for a question:
 * 1. `question.evidenceAnchorId` matched against every paragraph anchor id;
 * 2. fallback: the first anchor whose `questionId` points at this question.
 *
 * An unresolved `evidenceAnchorId` is never returned (a stale id would dim the
 * whole passage during the evidence beat); when neither rule matches, the
 * question simply has no evidence and the clicker skips the evidence beat.
 */
export function resolveEvidence(block: ReadingMcqBlock, question: ReadingQuestion): ResolvedEvidence {
  const paragraphs = Array.isArray(block.paragraphs) ? block.paragraphs : [];
  const wantedAnchorId =
    typeof question.evidenceAnchorId === 'string' ? question.evidenceAnchorId.trim() : '';

  if (wantedAnchorId !== '') {
    for (const paragraph of paragraphs) {
      if (anchorsOf(paragraph).some((anchor) => anchor.id === wantedAnchorId)) {
        return { evidenceAnchorId: wantedAnchorId, paragraphId: paragraph.id };
      }
    }
  }

  for (const paragraph of paragraphs) {
    const fallback = anchorsOf(paragraph).find((anchor) => anchor.questionId === question.id);
    if (fallback !== undefined) {
      return { evidenceAnchorId: fallback.id, paragraphId: paragraph.id };
    }
  }

  return {};
}

/**
 * The single visibility rule shared with TeachView / PrintView. Every consumer
 * goes through `isQuestionVisible` so clicker targets, cards and handouts agree.
 */
export function getVisibleQuestions(
  block: ReadingMcqBlock,
  onlyDifficult: boolean,
  questionResults: QuestionResultsMap,
): ReadingQuestion[] {
  return block.questions.filter((question) =>
    isQuestionVisible(question.id, onlyDifficult, questionResults),
  );
}

/** Build the generic stepper targets for the filtered reading questions. */
export function getReadingStepTargets(block: ReadingMcqBlock, ctx: BlockStepContext): StepTarget[] {
  return getVisibleQuestions(block, ctx.onlyDifficult, ctx.questionResults).map((question) => {
    const evidence = resolveEvidence(block, question);
    const target: StepTarget = { questionId: question.id, questionNumber: question.number };
    if (evidence.evidenceAnchorId !== undefined) {
      target.evidenceAnchorId = evidence.evidenceAnchorId;
    }
    if (evidence.paragraphId !== undefined) {
      target.paragraphId = evidence.paragraphId;
    }
    return target;
  });
}
