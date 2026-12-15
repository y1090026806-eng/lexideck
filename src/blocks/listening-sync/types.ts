import type { BlockOfType } from '../../core/registry/block-plugin';

/**
 * Narrowed types for the listening-sync block (`listening_sync`).
 *
 * `src/core/schema/material.ts` (`ListeningSyncBlockSchema`) stays the single
 * source of truth; these are pure aliases so views and step helpers never
 * re-declare the shape. `BlockOfType<'listening_sync'>` is exactly
 * `Extract<Block, { type: 'listening_sync' }>`.
 */
export type ListeningSyncBlock = BlockOfType<'listening_sync'>;

/** One audio segment: transcript plus the questions asked about it. */
export type ListeningSegment = ListeningSyncBlock['segments'][number];

/** One listening question: stem/options/answer/evidenceQuote/analysis. */
export type ListeningQuestion = ListeningSegment['questions'][number];

/** One answer option of a listening question. */
export type ListeningOption = ListeningQuestion['options'][number];

/**
 * A visible listening question paired with the segment that owns it. Produced
 * by `getVisibleListeningQuestions`; the same pairing is flattened into the
 * generic `StepTarget` list (`segment.id` becomes `paragraphId`).
 */
export interface ListeningVisibleQuestion {
  segment: ListeningSegment;
  question: ListeningQuestion;
}
