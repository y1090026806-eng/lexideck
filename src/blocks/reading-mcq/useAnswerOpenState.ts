import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SpotlightSnapshot } from '../../core/registry/step-types';

export interface AnswerOpenState {
  /** Whether the answer/analysis panel of `questionId` is currently open. */
  isOpen: (questionId: string) => boolean;
  /** Manual open/collapse toggle for one question card. */
  toggle: (questionId: string) => void;
}

/**
 * Answer-panel open state shared by all cards.
 *
 * - The card that owns `spotlight.activeQuestionId` while `phase === 'answer'`
 *   opens automatically.
 * - Manual toggles override the automatic state and are respected: collapsing
 *   the active card during the answer beat keeps it closed (the sync effect is
 *   keyed only on the auto target id, never on a toggle).
 * - When the spotlight leaves the answer beat the auto-opened card closes
 *   again; cards the teacher opened by hand stay open until toggled.
 */
export function useAnswerOpenState(spotlight: SpotlightSnapshot): AnswerOpenState {
  const autoAnswerId = spotlight.phase === 'answer' ? spotlight.activeQuestionId : null;
  const [manual, setManual] = useState<Record<string, boolean>>({});
  const previousAutoRef = useRef<string | null>(autoAnswerId);

  useEffect(() => {
    const previousAuto = previousAutoRef.current;
    if (previousAuto === autoAnswerId) {
      return;
    }
    previousAutoRef.current = autoAnswerId;
    setManual((previous) => {
      const next = { ...previous };
      // Drop only the overrides attached to the auto target that just left or
      // arrived; teacher-opened cards keep their manual state.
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
      return override !== undefined ? override : autoAnswerId === questionId;
    },
    [manual, autoAnswerId],
  );

  const toggle = useCallback(
    (questionId: string): void => {
      setManual((previous) => {
        const override = previous[questionId];
        const currentlyOpen = override !== undefined ? override : autoAnswerId === questionId;
        return { ...previous, [questionId]: !currentlyOpen };
      });
    },
    [autoAnswerId],
  );

  return useMemo(() => ({ isOpen, toggle }), [isOpen, toggle]);
}
