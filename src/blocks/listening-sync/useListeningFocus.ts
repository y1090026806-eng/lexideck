/**
 * Focus/evidence state for the listening teach view (Task 07.3).
 *
 * Tracks which segment the classroom is looking at and resolves the active
 * question's evidence quote into a character range inside that segment's
 * transcript. The quote is only located while the spotlight is on the
 * `evidence` or `answer` beat — touching the passage during a normal question
 * beat never leaks the answer (zero-spoiler rule).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SpotlightSnapshot } from '../../core/registry/step-types';
import type { AnchorRange } from '../../shared/spotlight';
import { findAnchorRange } from '../../shared/spotlight';
import { findQuestionById } from './steps';
import type { ListeningSegment, ListeningSyncBlock } from './types';

export type ListeningView = 'both' | 'blind' | 'passage';

export interface ListeningFocusState {
  /** Filtered segment list (empty when the block has no segments). */
  segments: readonly ListeningSegment[];
  view: ListeningView;
  setView: (view: ListeningView) => void;
  focusedSegment: ListeningSegment | null;
  focusedSegmentId: string | null;
  focusSegment: (segmentId: string) => void;
  /** Highlight range inside the focused segment's transcript, if any. */
  evidenceRange: AnchorRange | null;
  /** Active question id while its evidence is highlighted, else `null`. */
  evidenceQuestionId: string | null;
}

export function useListeningFocus(
  block: ListeningSyncBlock,
  spotlight: SpotlightSnapshot,
): ListeningFocusState {
  const segments = useMemo<readonly ListeningSegment[]>(
    () => (Array.isArray(block.segments) ? block.segments : []),
    [block.segments],
  );

  const activeQuestion = useMemo(
    () => (spotlight.activeQuestionId === null ? undefined : findQuestionById(block, spotlight.activeQuestionId)),
    [block, spotlight.activeQuestionId],
  );

  // Spotlight can point at any paragraph; only listening segments are valid targets.
  const highlightedSegmentId = useMemo(() => {
    const paragraphId = spotlight.activeParagraphId;
    if (paragraphId === null) {
      return null;
    }
    return segments.some((segment) => segment.id === paragraphId) ? paragraphId : null;
  }, [segments, spotlight.activeParagraphId]);

  const targetSegmentId = highlightedSegmentId ?? activeQuestion?.segment.id ?? null;
  const [focusedSegmentId, setFocusedSegmentId] = useState<string | null>(null);
  const [view, setView] = useState<ListeningView>('both');

  // Follow the spotlight: moving to another paragraph (question or evidence)
  // switches the focused segment.
  useEffect(() => {
    if (targetSegmentId !== null) {
      setFocusedSegmentId(targetSegmentId);
    }
  }, [targetSegmentId]);

  // Blind listening shows questions only; evidence or an answer beat needs the
  // transcript, so return to the side-by-side view instead of hiding the quote.
  useEffect(() => {
    if (spotlight.phase === 'evidence' || spotlight.phase === 'answer') {
      setView((current) => (current === 'blind' ? 'both' : current));
    }
  }, [spotlight.phase, spotlight.activeQuestionId]);

  const focusedSegment = useMemo<ListeningSegment | null>(() => {
    const byId = (id: string | null): ListeningSegment | undefined =>
      id === null ? undefined : segments.find((segment) => segment.id === id);
    return byId(focusedSegmentId) ?? byId(targetSegmentId) ?? segments[0] ?? null;
  }, [segments, focusedSegmentId, targetSegmentId]);

  const focusSegment = useCallback((segmentId: string): void => {
    setFocusedSegmentId(segmentId);
  }, []);

  const evidenceRange = useMemo<AnchorRange | null>(() => {
    if (spotlight.phase !== 'evidence' && spotlight.phase !== 'answer') {
      return null;
    }
    if (activeQuestion === undefined || focusedSegment === null) {
      return null;
    }
    if (activeQuestion.segment.id !== focusedSegment.id) {
      return null;
    }
    const quote = activeQuestion.question.evidenceQuote;
    if (typeof quote !== 'string' || quote.trim() === '') {
      return null;
    }
    return findAnchorRange(focusedSegment.transcriptEn, quote);
  }, [spotlight.phase, activeQuestion, focusedSegment]);

  return {
    segments,
    view,
    setView,
    focusedSegment,
    focusedSegmentId: focusedSegment?.id ?? null,
    focusSegment,
    evidenceRange,
    evidenceQuestionId: evidenceRange === null ? null : spotlight.activeQuestionId,
  };
}
