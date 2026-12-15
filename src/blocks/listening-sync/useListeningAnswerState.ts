/**
 * Answer/reveal state for the listening teach view (Task 07.3).
 *
 * The block listens to the shared spotlight snapshot:
 * - `phase === 'answer'` auto-opens the active question's answer panel;
 * - manual open/collapse overrides the automatic state per question;
 * - leaving the answer beat (or moving to another question) clears the manual
 *   override for the question that was auto-opened, so the next visit starts
 *   from the spotlight's default again;
 * - the block-level `显示答案` toggle reveals every answer at once and
 *   `收起答案`/`重置` hides them without touching the persisted difficulty
 *   ratings.
 *
 * Zero-spoiler rule: no state in this hook stores answer text. Everything is
 * keyed by question id, and `TeachView` only mounts the answer panel when
 * `isOpen(id)` is true.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SpotlightSnapshot, StepPhase } from '../../core/registry/step-types';

export interface ListeningAnswerState {
  /** Whether the answer panel for `questionId` (options + analysis + evidence) should render. */
  isOpen: (questionId: string) => boolean;
  /** Manual toggle for one question's answer panel (overrides spotlight/reveal defaults). */
  toggle: (questionId: string) => void;
  /** True while the block-level `显示答案` reveal is active. */
  revealAll: boolean;
  /** Toggles `显示答案` / `收起答案`; also clears per-question overrides. */
  toggleRevealAll: () => void;
  /** Clears revealed/manual state and lifts the spotlight out of the answer beat. */
  reset: () => void;
}

export function useListeningAnswerState(
  spotlight: SpotlightSnapshot,
  onSpotlightJump: (questionId: string, phase?: StepPhase) => void,
): ListeningAnswerState {
  const autoAnswerId = spotlight.phase === 'answer' ? spotlight.activeQuestionId : null;
  const [manual, setManual] = useState<Record<string, boolean>>({});
  const [revealAll, setRevealAll] = useState(false);
  // Set by `reset()` while an answer beat is active, so the answer panel hides
  // immediately even if the host does not re-render the spotlight snapshot.
  const [suppressedAnswerId, setSuppressedAnswerId] = useState<string | null>(null);
  const previousAutoRef = useRef<string | null>(autoAnswerId);

  useEffect(() => {
    const previousAuto = previousAutoRef.current;
    if (previousAuto === autoAnswerId) {
      return;
    }
    previousAutoRef.current = autoAnswerId;
    setSuppressedAnswerId(null);
    setManual((previous) => {
      const next = { ...previous };
      if (previousAuto !== null) {
        delete next[previousAuto];
      }
      if (autoAnswerId !== null) {
        delete next[autoAnswerId];
      }
      return next;
    });
  }, [autoAnswerId]);

  const isOpen = useCallback(
    (questionId: string): boolean => {
      const override = manual[questionId];
      if (override !== undefined) {
        return override;
      }
      if (revealAll) {
        return true;
      }
      if (suppressedAnswerId !== null && suppressedAnswerId === autoAnswerId) {
        return false;
      }
      return autoAnswerId === questionId;
    },
    [manual, revealAll, suppressedAnswerId, autoAnswerId],
  );

  const toggle = useCallback(
    (questionId: string): void => {
      setManual((previous) => {
        const override = previous[questionId];
        const currentlyOpen = override !== undefined
          ? override
          : revealAll || (suppressedAnswerId !== autoAnswerId && autoAnswerId === questionId);
        return { ...previous, [questionId]: !currentlyOpen };
      });
    },
    [revealAll, suppressedAnswerId, autoAnswerId],
  );

  const toggleRevealAll = useCallback((): void => {
    setRevealAll((previous) => !previous);
    setManual({});
    setSuppressedAnswerId(null);
  }, []);

  const reset = useCallback((): void => {
    setManual({});
    setRevealAll(false);
    if (spotlight.phase === 'answer' && spotlight.activeQuestionId !== null) {
      const answerId = spotlight.activeQuestionId;
      setSuppressedAnswerId(answerId);
      onSpotlightJump(answerId, 'question');
    }
  }, [spotlight.phase, spotlight.activeQuestionId, onSpotlightJump]);

  return { isOpen, toggle, revealAll, toggleRevealAll, reset };
}
