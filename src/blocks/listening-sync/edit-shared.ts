import type { KnowledgeTag } from '../../core/schema';
import { KNOWLEDGE_TAG_LABELS } from '../shared/labels';
import type { ListeningQuestion, ListeningSegment, ListeningSyncBlock } from './types';

/**
 * Shared primitives for the pure edit helpers: defaults, input parsing and the
 * immutable update plumbing used by `edit-segment-helpers.ts` and
 * `edit-question-helpers.ts`. Components and tests import from
 * `./edit-helpers` (the public barrel), not from this module.
 */

/** Labels of the four options created for a new question. */
export const DEFAULT_OPTION_LABELS = ['A', 'B', 'C', 'D'] as const;

/** Default answer label of a newly created question. */
export const DEFAULT_ANSWER = 'A';

/** Default knowledge tag of a newly created question. */
export const DEFAULT_QUESTION_TAG: KnowledgeTag = 'listening_detail';

/** Every knowledge tag in schema order, for the tag `<select>`. */
export const KNOWLEDGE_TAG_OPTIONS: readonly KnowledgeTag[] = Object.keys(
  KNOWLEDGE_TAG_LABELS,
) as KnowledgeTag[];

/**
 * Parse an optional seconds text field. Blank, non-numeric or negative input
 * yields `undefined`, which callers translate into "remove the key" — the
 * schema treats `startSec` / `endSec` as optional numbers, never `NaN` or `-1`.
 */
export function parseOptionalSeconds(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed === '') return undefined;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0) return undefined;
  return value === 0 ? 0 : value;
}

/** Render an optional seconds value for its text input (`''` when unset). */
export function formatSecondsInput(value: number | undefined): string {
  return value === undefined ? '' : String(value);
}

/** Option labels offered by the answer select (option labels + current answer). */
export function answerChoices(question: ListeningQuestion): string[] {
  const labels = question.options.map((option) => option.label).filter((label) => label !== '');
  if (labels.includes(question.answer)) return labels;
  return [...labels, question.answer];
}

/**
 * Map every segment through `updater`, returning the original block when no
 * segment changed. This keeps no-op edits referentially stable so callers can
 * skip `onChange` or an extra render.
 */
export function updateAllSegments(
  block: ListeningSyncBlock,
  updater: (segment: ListeningSegment) => ListeningSegment,
): ListeningSyncBlock {
  let changed = false;
  const segments = block.segments.map((segment) => {
    const next = updater(segment);
    if (next !== segment) changed = true;
    return next;
  });
  return changed ? { ...block, segments } : block;
}

/** Apply `updater` to the segment with `segmentId`; other segments untouched. */
export function updateSegment(
  block: ListeningSyncBlock,
  segmentId: string,
  updater: (segment: ListeningSegment) => ListeningSegment,
): ListeningSyncBlock {
  return updateAllSegments(block, (segment) =>
    segment.id === segmentId ? updater(segment) : segment,
  );
}

/** Apply `updater` to the question with `questionId` wherever it lives. */
export function updateQuestion(
  block: ListeningSyncBlock,
  questionId: string,
  updater: (question: ListeningQuestion) => ListeningQuestion,
): ListeningSyncBlock {
  return updateAllSegments(block, (segment) => {
    let changed = false;
    const questions = segment.questions.map((question) => {
      if (question.id !== questionId) return question;
      const next = updater(question);
      if (next !== question) changed = true;
      return next;
    });
    return changed ? { ...segment, questions } : segment;
  });
}

/**
 * Smallest integer suffix greater than any existing `<prefix><integer>` id, so
 * `addSegment` / `addQuestion` continue a hand-written sequence instead of
 * colliding with it (`seg-1`, `seg-2` → `seg-3`).
 */
export function nextSuffix(ids: readonly string[], prefix: string): number {
  let max = 0;
  for (const id of ids) {
    if (!id.startsWith(prefix)) continue;
    const numeric = Number(id.slice(prefix.length));
    if (Number.isInteger(numeric) && numeric > max) max = numeric;
  }
  return max + 1;
}

/** Flatten every question in document order (segments → questions). */
export function allQuestions(block: ListeningSyncBlock): ListeningQuestion[] {
  return block.segments.flatMap((segment) => segment.questions);
}
