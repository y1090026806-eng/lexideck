import type { BlockStepContext, QuestionResultsMap, StepTarget } from '../../core/registry/step-types';
import {
  SLICE_TIME_EPSILON,
  validateSliceBounds,
} from '../../shared/audio-player/slice-controller';
import { isQuestionVisible } from '../shared/filter';
import type {
  ListeningQuestion,
  ListeningSegment,
  ListeningSyncBlock,
  ListeningVisibleQuestion,
} from './types';

/**
 * The single visibility rule shared by `getStepTargets`, TeachView cards and
 * PrintView: every question is screened through `isQuestionVisible` from
 * `../shared/filter`, so clicker targets, on-screen cards and handouts always
 * agree on what "只看易错" (`onlyDifficult`) means.
 *
 * Listening has no evidence anchors: a question's evidence is the segment
 * (`paragraphId`) it belongs to plus its optional `evidenceQuote`, which
 * TeachView locates inside that segment's transcript. Targets therefore carry
 * `paragraphId` and NEVER `evidenceAnchorId`.
 */

/** Runtime-safe segment list: persisted/imported data may omit `segments`. */
function segmentsOf(block: ListeningSyncBlock): readonly ListeningSegment[] {
  return Array.isArray(block.segments) ? block.segments : [];
}

/** Runtime-safe question list: a segment may legitimately have no questions. */
function questionsOf(segment: ListeningSegment): readonly ListeningQuestion[] {
  return Array.isArray(segment.questions) ? segment.questions : [];
}

/**
 * Flatten every segment's questions in document order and keep only the ones
 * passing `isQuestionVisible(question.id, onlyDifficult, questionResults)`.
 *
 * Order is stable: segments in `block.segments` order, questions in
 * `segment.questions` order. Returns a fresh array; the block and results map
 * are never mutated. Empty/missing segments or questions yield `[]`.
 */
export function getVisibleListeningQuestions(
  block: ListeningSyncBlock,
  onlyDifficult: boolean,
  questionResults: QuestionResultsMap,
): ListeningVisibleQuestion[] {
  const visible: ListeningVisibleQuestion[] = [];
  for (const segment of segmentsOf(block)) {
    for (const question of questionsOf(segment)) {
      if (isQuestionVisible(question.id, onlyDifficult, questionResults)) {
        visible.push({ segment, question });
      }
    }
  }
  return visible;
}

/**
 * Build the generic stepper targets for the visible listening questions.
 *
 * Each target is exactly `{ questionId, questionNumber, paragraphId }`:
 * - `questionId` / `questionNumber` come from the question (`number` is kept
 *   verbatim, e.g. `"1"` or a section label like `"2-1"`);
 * - `paragraphId` is the owning segment's id, which the spotlight engine uses
 *   as the evidence location for the question → evidence → answer beats;
 * - `evidenceAnchorId` is never set because listening has no anchors.
 *
 * Order matches `getVisibleListeningQuestions`; safe for empty blocks.
 */
export function getListeningStepTargets(
  block: ListeningSyncBlock,
  ctx: BlockStepContext,
): StepTarget[] {
  return getVisibleListeningQuestions(block, ctx.onlyDifficult, ctx.questionResults).map(
    ({ segment, question }) => ({
      questionId: question.id,
      questionNumber: question.number,
      paragraphId: segment.id,
    }),
  );
}

/**
 * Ids of the segments that still own at least one visible question, in
 * document order and de-duplicated by segment id. TeachView uses this to skip
 * segment panels whose questions are all hidden by `onlyDifficult` (an empty
 * segment is not "visible"). When `onlyDifficult` is false every segment that
 * has at least one question is listed.
 */
export function getVisibleSegmentIds(
  block: ListeningSyncBlock,
  onlyDifficult: boolean,
  questionResults: QuestionResultsMap,
): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const { segment } of getVisibleListeningQuestions(block, onlyDifficult, questionResults)) {
    if (seen.has(segment.id)) continue;
    seen.add(segment.id);
    ids.push(segment.id);
  }
  return ids;
}

/**
 * Locate a question by id across all segments, ignoring the difficulty filter.
 * Useful for resolving an active spotlight target (which may be hidden after
 * toggling `onlyDifficult`) back to its segment and question metadata. Returns
 * `undefined` when no question matches; never throws on empty data.
 */
export function findQuestionById(
  block: ListeningSyncBlock,
  questionId: string,
): ListeningVisibleQuestion | undefined {
  for (const segment of segmentsOf(block)) {
    for (const question of questionsOf(segment)) {
      if (question.id === questionId) {
        return { segment, question };
      }
    }
  }
  return undefined;
}

/**
 * Locate a question only when it is currently visible under the shared
 * visibility rule. Returns `undefined` for hidden or unknown ids, so callers
 * can distinguish "hidden by onlyDifficult" from "exists in the block" by
 * comparing with `findQuestionById`.
 */
export function findVisibleQuestion(
  block: ListeningSyncBlock,
  questionId: string,
  onlyDifficult: boolean,
  questionResults: QuestionResultsMap,
): ListeningVisibleQuestion | undefined {
  if (!isQuestionVisible(questionId, onlyDifficult, questionResults)) {
    return undefined;
  }
  return findQuestionById(block, questionId);
}

/**
 * Find the calibrated segment covering `currentSec` using half-open intervals
 * `[startSec, endSec)` so touching segments hand off cleanly to the next
 * segment and silent gaps return `null`.
 */
export function findSegmentAtTime(
  segments: readonly ListeningSegment[],
  currentSec: number,
): ListeningSegment | null {
  if (!Number.isFinite(currentSec) || currentSec < 0) {
    return null;
  }
  for (const segment of segments) {
    const bounds = validateSliceBounds(segment.startSec, segment.endSec);
    if (!bounds.ok) {
      continue;
    }
    if (
      currentSec >= bounds.startSec - SLICE_TIME_EPSILON &&
      currentSec < bounds.endSec - SLICE_TIME_EPSILON
    ) {
      return segment;
    }
  }
  return null;
}
