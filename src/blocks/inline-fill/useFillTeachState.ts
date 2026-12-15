import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  QuestionResultsMap,
  SpotlightSnapshot,
} from '../../core/registry/step-types';
import { indexBlanksByNumber } from './display';
import type { InlineFillBlank, InlineFillBlock } from './display';
import { gradeFillAnswers } from './grading';
import type { FillGradeSummary } from './grading';
import { getVisibleFillBlanks } from './targets';

export interface UseFillTeachStateOptions {
  block: InlineFillBlock;
  onlyDifficult: boolean;
  questionResults: QuestionResultsMap;
  spotlight: SpotlightSnapshot;
  onSpotlightJump: (questionId: string) => void;
}

export interface FillTeachState {
  visibleBlanks: InlineFillBlank[];
  visibleIds: ReadonlySet<string>;
  blankByNumber: ReadonlyMap<string, InlineFillBlank>;
  answers: Readonly<Record<string, string>>;
  graded: boolean;
  grade: FillGradeSummary;
  activeId: string | null;
  isExpanded: (blankId: string) => boolean;
  hasVisible: boolean;
  setAnswer: (blankId: string, value: string) => void;
  activate: (blankId: string) => void;
  toggleExpanded: (blankId: string) => void;
  gradeNow: () => void;
  reveal: () => void;
  reset: () => void;
}

/**
 * Classroom state for inline-fill: per-blank inputs, grading visibility,
 * spotlight-driven active card, and reveal/reset actions.
 *
 * Zero-spoiler: focusing/clicking an input only highlights its card and syncs
 * the spotlight. The analysis panel opens automatically only in the `answer`
 * phase, by an explicit per-card toggle, or after the block-level 显示答案
 * action. Moving away from the answer beat closes the auto-opened card; manual
 * opens stay until toggled or reset.
 *
 * State is local to the view (answers are never persisted); spotlight ownership
 * stays with the page and is only read from `spotlight` plus reported through
 * `onSpotlightJump`. Hidden blanks (filtered out by `onlyDifficult`) keep their
 * position in the passage as static placeholders but never receive input.
 */
export function useFillTeachState({
  block,
  onlyDifficult,
  questionResults,
  spotlight,
  onSpotlightJump,
}: UseFillTeachStateOptions): FillTeachState {
  const visibleBlanks = useMemo(
    () => getVisibleFillBlanks(block, { onlyDifficult, questionResults }),
    [block, onlyDifficult, questionResults],
  );
  const visibleIds = useMemo(
    () => new Set(visibleBlanks.map((blank) => blank.id)),
    [visibleBlanks],
  );
  const blankByNumber = useMemo(() => indexBlanksByNumber(block.blanks), [block.blanks]);

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [graded, setGraded] = useState(false);

  const spotlightActiveId = spotlight.activeQuestionId;
  const [localActiveId, setLocalActiveId] = useState<string | null>(spotlightActiveId);
  const [revealed, setRevealed] = useState(false);
  // Per-card explicit teacher overrides; `undefined` follows auto/reveal.
  const [manualOpen, setManualOpen] = useState<Record<string, boolean>>({});
  const lastJumpedRef = useRef<string | null>(null);
  const mountedRef = useRef(false);

  // Keep local active in sync with the page's spotlight; remember external
  // jumps so clicking the same blank does not spam the parent.
  useEffect(() => {
    setLocalActiveId(spotlightActiveId);
    if (
      mountedRef.current &&
      spotlightActiveId !== null &&
      spotlightActiveId !== lastJumpedRef.current
    ) {
      lastJumpedRef.current = spotlightActiveId;
    }
    mountedRef.current = true;
  }, [spotlightActiveId]);

  const candidateActiveId = localActiveId ?? spotlightActiveId;
  const activeId =
    candidateActiveId !== null && visibleIds.has(candidateActiveId)
      ? candidateActiveId
      : null;

  // The answer beat belongs to the spotlight's own active blank; a local click
  // that has not been mirrored by the parent yet must not open a panel.
  const spotlightVisibleId =
    spotlightActiveId !== null && visibleIds.has(spotlightActiveId) ? spotlightActiveId : null;
  const autoAnswerId = spotlight.phase === 'answer' ? spotlightVisibleId : null;
  const previousAutoRef = useRef<string | null>(autoAnswerId);

  // Entering/leaving the answer beat re-arms the automatic expansion; manual
  // overrides attached to the old or new auto target are dropped.
  useEffect(() => {
    const previous = previousAutoRef.current;
    if (previous === autoAnswerId) return;
    previousAutoRef.current = autoAnswerId;
    setManualOpen((prev) => {
      const next = { ...prev };
      if (previous !== null) delete next[previous];
      if (autoAnswerId !== null) delete next[autoAnswerId];
      return next;
    });
  }, [autoAnswerId]);

  const isExpanded = useCallback(
    (blankId: string): boolean => {
      const override = manualOpen[blankId];
      return override !== undefined ? override : autoAnswerId === blankId || revealed;
    },
    [manualOpen, autoAnswerId, revealed],
  );

  const setAnswer = useCallback((blankId: string, value: string) => {
    setAnswers((previous) => ({ ...previous, [blankId]: value }));
  }, []);

  const activate = useCallback(
    (blankId: string) => {
      setLocalActiveId(blankId);
      if (lastJumpedRef.current !== blankId) {
        lastJumpedRef.current = blankId;
        onSpotlightJump(blankId);
      }
    },
    [onSpotlightJump],
  );

  const toggleExpanded = useCallback(
    (blankId: string) => {
      setManualOpen((prev) => {
        const override = prev[blankId];
        const current = override !== undefined ? override : autoAnswerId === blankId || revealed;
        return { ...prev, [blankId]: !current };
      });
    },
    [autoAnswerId, revealed],
  );

  const gradeNow = useCallback(() => {
    setGraded(true);
  }, []);

  const reveal = useCallback(() => {
    setAnswers((previous) => {
      const next: Record<string, string> = { ...previous };
      for (const blank of visibleBlanks) {
        next[blank.id] = blank.acceptedAnswers[0] ?? '';
      }
      return next;
    });
    setGraded(true);
    setRevealed(true);
    setManualOpen({});
  }, [visibleBlanks]);

  const reset = useCallback(() => {
    setAnswers({});
    setGraded(false);
    setRevealed(false);
    setManualOpen({});
  }, []);

  const grade = useMemo(
    () => gradeFillAnswers(answers, visibleBlanks),
    [answers, visibleBlanks],
  );

  return {
    visibleBlanks,
    visibleIds,
    blankByNumber,
    answers,
    graded,
    grade,
    activeId,
    isExpanded,
    hasVisible: visibleBlanks.length > 0,
    setAnswer,
    activate,
    toggleExpanded,
    gradeNow,
    reveal,
    reset,
  };
}
