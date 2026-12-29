/**
 * React binding for the presenter clicker / spotlight stepper.
 *
 * Wires the pure `stepper.ts` state machine to `window` keyboard shortcuts and
 * reconciles the state whenever the caller supplies a new target list (e.g.
 * toggling "only difficult questions").
 *
 * Keyboard contract (blueprint §6.2):
 * - PageDown / ArrowRight → next beat, PageUp / ArrowLeft → previous beat,
 *   Escape → clear the spotlight.
 * - Never intercept while typing (input / textarea / select / contenteditable,
 *   including their descendants) or while Ctrl / Meta / Alt is held.
 * - `preventDefault()` is only called when the key actually changed state.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearSpotlight,
  createInitialState,
  jumpToTarget,
  reconcileTargets,
  stepNext,
  stepNextQuestion,
  stepPrev,
  stepPrevQuestion,
  targetHasEvidence,
  toSpotlightSnapshot,
  toggleTargetAnswer,
  toggleTargetEvidence,
} from './stepper';
import type { SpotlightSnapshot, StepPhase, StepTarget, StepperState } from './stepper';

export interface UsePresenterStepperOptions {
  /** Current step targets, e.g. `BlockPlugin.getStepTargets(...)` output. */
  targets: readonly StepTarget[];
  /** When false the window keydown listener is detached. Defaults to true. */
  enabled?: boolean;
  /**
   * `'beat'` keeps the original question → evidence → answer cycle;
   * `'question'` jumps directly between questions on prev/next and keys.
   */
  navigationMode?: 'beat' | 'question';
}

export interface PresenterStepperApi {
  state: StepperState;
  /** Spotlight projection derived from `state` (no target list). */
  snapshot: SpotlightSnapshot;
  /** Alias of `snapshot` for consumers that name the projection `spotlight`. */
  spotlight: SpotlightSnapshot;
  /** Effective target list currently backing `state`. */
  targets: StepTarget[];
  /** Whether the active target (or first target while idle) carries evidence. */
  activeHasEvidence: boolean;
  /** Advance one step according to `navigationMode`. */
  next: () => boolean;
  prev: () => boolean;
  nextQuestion: () => boolean;
  prevQuestion: () => boolean;
  toggleEvidence: () => boolean;
  toggleAnswer: () => boolean;
  clear: () => boolean;
  jumpTo: (questionId: string, phase?: StepPhase) => boolean;
  jumpToTarget: (questionId: string, phase?: StepPhase) => boolean;
  clearSpotlight: () => boolean;
  stepNext: () => boolean;
  stepPrev: () => boolean;
}

export type UsePresenterStepperResult = PresenterStepperApi;

// `[contenteditable]` without a false value covers `contenteditable=""`,
// `contenteditable="true"` and `contenteditable="plaintext-only"`.
const EDITABLE_SELECTOR = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

/** True when the event originates from (or inside) an editable control. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest(EDITABLE_SELECTOR) !== null) return true;
  return target instanceof HTMLElement && target.isContentEditable === true;
}

/**
 * Stable key used to decide whether `targets` really changed. Fresh arrays with
 * identical content keep the same key, so a parent re-render can never trigger
 * a reconcile loop.
 */
function targetsKey(targets: readonly StepTarget[]): string {
  return JSON.stringify(
    targets.map((target) => [
      target.questionId,
      target.questionNumber ?? null,
      target.evidenceAnchorId ?? null,
      target.paragraphId ?? null,
    ]),
  );
}

export function usePresenterStepper({
  targets,
  enabled = true,
  navigationMode = 'beat',
}: UsePresenterStepperOptions): PresenterStepperApi {
  const [state, setState] = useState<StepperState>(() => createInitialState(targets));
  const stateRef = useRef<StepperState>(state);
  const targetsRef = useRef<readonly StepTarget[]>(targets);
  targetsRef.current = targets;

  // `stateRef` is updated eagerly so several actions inside one batch (or one
  // `act`) compose even before React re-renders.
  const commit = useCallback((nextState: StepperState): boolean => {
    if (nextState === stateRef.current) return false;
    stateRef.current = nextState;
    setState(nextState);
    return true;
  }, []);

  const nextQuestion = useCallback(
    (): boolean => commit(stepNextQuestion(stateRef.current, targetsRef.current)),
    [commit],
  );
  const prevQuestion = useCallback(
    (): boolean => commit(stepPrevQuestion(stateRef.current, targetsRef.current)),
    [commit],
  );
  const toggleEvidence = useCallback(
    (): boolean => commit(toggleTargetEvidence(stateRef.current, targetsRef.current)),
    [commit],
  );
  const toggleAnswer = useCallback(
    (): boolean => commit(toggleTargetAnswer(stateRef.current, targetsRef.current)),
    [commit],
  );
  const next = useCallback(
    (): boolean =>
      navigationMode === 'question'
        ? nextQuestion()
        : commit(stepNext(stateRef.current, targetsRef.current)),
    [commit, navigationMode, nextQuestion],
  );
  const prev = useCallback(
    (): boolean =>
      navigationMode === 'question'
        ? prevQuestion()
        : commit(stepPrev(stateRef.current, targetsRef.current)),
    [commit, navigationMode, prevQuestion],
  );
  const clear = useCallback((): boolean => commit(clearSpotlight(stateRef.current, targetsRef.current)), [commit]);
  const jumpTo = useCallback(
    (questionId: string, phase: StepPhase = 'question'): boolean =>
      commit(jumpToTarget(stateRef.current, targetsRef.current, questionId, phase)),
    [commit],
  );

  const key = targetsKey(targets);

  // Reconcile when the target list content changes. The effect only depends on
  // the stable content key, so an initially equal (or freshly copied) list is a
  // no-op and never causes an infinite setState loop.
  useEffect(() => {
    commit(reconcileTargets(stateRef.current, targetsRef.current));
  }, [key, commit]);

  useEffect(() => {
    if (!enabled) return undefined;
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;

      const { key: pressed } = event;
      if (pressed === 'PageDown' || pressed === 'ArrowRight') {
        if (next()) event.preventDefault();
        return;
      }
      if (pressed === 'PageUp' || pressed === 'ArrowLeft') {
        if (prev()) event.preventDefault();
        return;
      }
      if (pressed === 'Escape' && stateRef.current.phase !== 'idle') {
        if (clear()) event.preventDefault();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, next, prev, clear]);

  const snapshot = useMemo(() => toSpotlightSnapshot(state), [state]);
  const activeHasEvidence = useMemo(() => {
    if (state.phase === 'idle') return targetHasEvidence(state.targets[0]);
    const target = state.activeIndex >= 0 ? state.targets[state.activeIndex] : undefined;
    return targetHasEvidence(target);
  }, [state]);

  return useMemo<PresenterStepperApi>(
    () => ({
      state,
      snapshot,
      spotlight: snapshot,
      targets: state.targets,
      activeHasEvidence,
      next,
      prev,
      nextQuestion,
      prevQuestion,
      toggleEvidence,
      toggleAnswer,
      clear,
      jumpTo,
      jumpToTarget: jumpTo,
      clearSpotlight: clear,
      stepNext: next,
      stepPrev: prev,
    }),
    [
      state,
      snapshot,
      activeHasEvidence,
      next,
      prev,
      nextQuestion,
      prevQuestion,
      toggleEvidence,
      toggleAnswer,
      clear,
      jumpTo,
    ],
  );
}
