import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  QuestionResultsMap,
  StepPhase,
} from '../../../core/registry/step-types';
import {
  countCorrect,
  formatChoiceScore,
  getVisibleBlanks,
  indexBlanksByNumber,
  resultForSelection,
} from '../model';
import type {
  ChoiceBlank,
  ChoiceResultState,
  ChoiceSelections,
  InlineChoiceBlock,
} from '../types';

export interface ChoiceTeachState {
  visibleBlanks: ChoiceBlank[];
  visibleBlankIds: ReadonlySet<string>;
  blanksByNumber: ReadonlyMap<string, ChoiceBlank>;
  hasVisible: boolean;
  selections: ChoiceSelections;
  graded: boolean;
  hasScore: boolean;
  scoreText: string;
  correctCount: number;
  totalCount: number;
  activeId: string | null;
  isExpanded: (blankId: string) => boolean;
  resultFor: (blank: ChoiceBlank) => ChoiceResultState;
  activate: (blankId: string) => void;
  selectOption: (blankId: string, label: string) => void;
  toggleExpanded: (blankId: string) => void;
  gradeNow: () => void;
  reveal: () => void;
  reset: () => void;
}

export interface ChoiceTeachStateInput {
  block: InlineChoiceBlock;
  onlyDifficult: boolean;
  questionResults: QuestionResultsMap;
  activeQuestionId: string | null;
  phase: StepPhase;
  onSpotlightJump: (questionId: string, phase?: StepPhase) => void;
}

/**
 * Teach-view state for inline-choice.
 *
 * - Answers live in `selections`; `graded` is a single flag and the per-blank
 *   result (correct / wrong / ungraded) is derived from it, so after 批改 the
 *   colors and the `答对 x/y` score update live when a choice changes and an
 *   unanswered blank counts as wrong.
 * - Activation follows the spotlight: a click on a blank/card first marks the
 *   blank locally (so the card responds immediately, even when the parent has
 *   not moved the spotlight yet), then `onSpotlightJump(blankId)` asks the
 *   parent to move it. The spotlight id stays the source of truth: when it
 *   changes, the local hint is replaced, and when it is cleared the local hint
 *   is cleared too.
 * - Zero-spoiler: activating/focusing a blank only highlights its card. The
 *   answer panel opens automatically only in the `answer` phase, by an explicit
 *   per-card toggle, or after the block-level 显示答案 action. Moving away from
 *   the answer beat closes the auto-opened card; manual opens stay until
 *   toggled or reset. Focus is never moved away from the select, so options
 *   stay keyboard-operable.
 */
export function useChoiceTeachState(input: ChoiceTeachStateInput): ChoiceTeachState {
  const { block, onlyDifficult, questionResults, activeQuestionId, phase, onSpotlightJump } =
    input;

  const [selections, setSelections] = useState<ChoiceSelections>({});
  const [graded, setGraded] = useState(false);
  const [localActiveId, setLocalActiveId] = useState<string | null>(activeQuestionId);
  const [revealed, setRevealed] = useState(false);
  // Per-card explicit teacher overrides; `undefined` follows auto/reveal.
  const [manualOpen, setManualOpen] = useState<Record<string, boolean>>({});

  // A different block starts from a clean slate; same-id edits (QuickEdit)
  // keep the teacher's work.
  useEffect(() => {
    setSelections({});
    setGraded(false);
    setRevealed(false);
    setManualOpen({});
  }, [block.id]);

  // The spotlight is the source of truth: mirror its active question locally.
  useEffect(() => {
    setLocalActiveId(activeQuestionId);
  }, [activeQuestionId]);

  const visibleBlanks = useMemo(
    () => getVisibleBlanks(block, onlyDifficult, questionResults),
    [block, onlyDifficult, questionResults],
  );
  const visibleBlankIds = useMemo(
    () => new Set(visibleBlanks.map((blank) => blank.id)),
    [visibleBlanks],
  );
  const blanksByNumber = useMemo(() => indexBlanksByNumber(block), [block]);

  const localVisibleId =
    localActiveId !== null && visibleBlankIds.has(localActiveId) ? localActiveId : null;
  const spotlightVisibleId =
    activeQuestionId !== null && visibleBlankIds.has(activeQuestionId)
      ? activeQuestionId
      : null;
  const activeId = localVisibleId ?? spotlightVisibleId;

  // The answer beat belongs to the spotlight's own active blank; a local click
  // that has not been mirrored by the parent yet must not open a panel.
  const autoAnswerId = phase === 'answer' ? spotlightVisibleId : null;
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

  const activate = useCallback(
    (blankId: string) => {
      setLocalActiveId(blankId);
      onSpotlightJump(blankId);
    },
    [onSpotlightJump],
  );

  const selectOption = useCallback(
    (blankId: string, label: string) => {
      setSelections((prev) => {
        const next: ChoiceSelections = { ...prev };
        if (label === '') delete next[blankId];
        else next[blankId] = label;
        return next;
      });
      activate(blankId);
    },
    [activate],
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
    setSelections((prev) => {
      const next: ChoiceSelections = { ...prev };
      for (const blank of visibleBlanks) next[blank.id] = blank.answer;
      return next;
    });
    setGraded(true);
    setRevealed(true);
    setManualOpen({});
  }, [visibleBlanks]);

  const reset = useCallback(() => {
    setSelections({});
    setGraded(false);
    setLocalActiveId(null);
    setRevealed(false);
    setManualOpen({});
  }, []);

  const resultFor = useCallback(
    (blank: ChoiceBlank) => resultForSelection(blank, selections, graded),
    [selections, graded],
  );

  const hasVisible = visibleBlanks.length > 0;
  const correct = countCorrect(visibleBlanks, selections);

  return {
    visibleBlanks,
    visibleBlankIds,
    blanksByNumber,
    hasVisible,
    selections,
    graded,
    hasScore: graded && hasVisible,
    scoreText: formatChoiceScore(correct, visibleBlanks.length),
    correctCount: correct,
    totalCount: visibleBlanks.length,
    activeId,
    isExpanded,
    resultFor,
    activate,
    selectOption,
    toggleExpanded,
    gradeNow,
    reveal,
    reset,
  };
}
