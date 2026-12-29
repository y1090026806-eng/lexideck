/**
 * Presenter "three-beat" stepper state machine for the spotlight (blueprint §6.2).
 *
 * Pure TypeScript (zero React) so block code, the keyboard hook and pages can
 * all drive the same immutable transitions.
 *
 * Beat order for a target WITH evidence: question → evidence → answer.
 * Beat order for a target WITHOUT evidence: question → answer.
 *
 * Every transition returns the original `state` reference when nothing changed,
 * which lets callers tell whether a key press was actually consumed.
 *
 * Contract types come from `src/core/registry/step-types` (single source of truth).
 */
import type { StepPhase, StepTarget, SpotlightSnapshot } from '../../core/registry/step-types';

export type { StepPhase, SpotlightSnapshot, StepTarget };

/** Full stepper state: the immutable spotlight projection plus the target list. */
export interface StepperState extends SpotlightSnapshot {
  targets: StepTarget[];
}

/** Empty and whitespace-only ids are normalised to `null` (treated as absent). */
function normalizeId(value: string | undefined): string | null {
  return value !== undefined && value.trim().length > 0 ? value : null;
}

export function targetHasEvidence(target: StepTarget | undefined): boolean {
  if (target === undefined) return false;
  return normalizeId(target.evidenceAnchorId) !== null || normalizeId(target.paragraphId) !== null;
}

function hasEvidence(target: StepTarget): boolean {
  return targetHasEvidence(target);
}

function sameTarget(a: StepTarget, b: StepTarget): boolean {
  return (
    a.questionId === b.questionId &&
    a.questionNumber === b.questionNumber &&
    a.evidenceAnchorId === b.evidenceAnchorId &&
    a.paragraphId === b.paragraphId
  );
}

function sameTargets(a: readonly StepTarget[], b: readonly StepTarget[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  return a.every((target, index) => {
    const other = b[index];
    return other !== undefined && sameTarget(target, other);
  });
}

function equivalent(a: StepperState, b: StepperState): boolean {
  return (
    a.phase === b.phase &&
    a.activeIndex === b.activeIndex &&
    a.activeQuestionId === b.activeQuestionId &&
    a.activeAnchorId === b.activeAnchorId &&
    a.activeParagraphId === b.activeParagraphId &&
    a.totalTargets === b.totalTargets &&
    sameTargets(a.targets, b.targets)
  );
}

function buildState(targets: StepTarget[], index: number, phase: StepPhase): StepperState {
  const target = index >= 0 && index < targets.length ? targets[index] : undefined;
  if (phase === 'idle' || target === undefined) {
    return {
      targets,
      activeIndex: -1,
      activeQuestionId: null,
      activeAnchorId: null,
      activeParagraphId: null,
      phase: 'idle',
      totalTargets: targets.length,
    };
  }
  const showEvidence = phase === 'evidence' || phase === 'answer';
  return {
    targets,
    activeIndex: index,
    activeQuestionId: target.questionId,
    activeAnchorId: showEvidence ? normalizeId(target.evidenceAnchorId) : null,
    activeParagraphId: showEvidence ? normalizeId(target.paragraphId) : null,
    phase,
    totalTargets: targets.length,
  };
}

/**
 * Builds the next state, keeping `state` untouched when the content is
 * equivalent. The target list is copied only when it actually changes, so
 * callers can safely pass a freshly-created array on every render.
 */
function settle(state: StepperState, targets: readonly StepTarget[], index: number, phase: StepPhase): StepperState {
  const list = targets === state.targets ? state.targets : targets.slice();
  const next = buildState(list, index, phase);
  return equivalent(state, next) ? state : next;
}

interface ActiveLocation {
  index: number;
  target: StepTarget;
}

/** Finds the active target by question id first, then by the previous index. */
function locateActive(state: StepperState, targets: readonly StepTarget[]): ActiveLocation | null {
  if (state.activeQuestionId !== null) {
    const byId = targets.findIndex((target) => target.questionId === state.activeQuestionId);
    const target = byId >= 0 ? targets[byId] : undefined;
    if (target !== undefined) return { index: byId, target };
  }
  const fallback = state.activeIndex >= 0 && state.activeIndex < targets.length ? targets[state.activeIndex] : undefined;
  if (fallback !== undefined) return { index: state.activeIndex, target: fallback };
  return null;
}

/** Builds the initial idle state for a target list (copies the array). */
export function createInitialState(targets: readonly StepTarget[] = []): StepperState {
  return buildState(targets.slice(), -1, 'idle');
}

/**
 * Advances one beat: question → evidence → answer → next question's question.
 * Evidence is skipped for targets without anchors; the last answer is clamped
 * and returns the original state reference.
 */
export function stepNext(state: StepperState, targets: readonly StepTarget[] = state.targets): StepperState {
  if (targets.length === 0) return settle(state, targets, -1, 'idle');
  if (state.phase === 'idle') return settle(state, targets, 0, 'question');

  const current = locateActive(state, targets);
  if (current === null) return settle(state, targets, -1, 'idle');

  const { index, target } = current;
  if (state.phase === 'question') {
    return settle(state, targets, index, hasEvidence(target) ? 'evidence' : 'answer');
  }
  if (state.phase === 'evidence') return settle(state, targets, index, 'answer');

  const nextIndex = index + 1;
  if (nextIndex >= targets.length) return state;
  return settle(state, targets, nextIndex, 'question');
}

/**
 * Moves one beat backwards, mirroring `stepNext`:
 * answer → evidence (when present) → question → previous question's answer.
 */
export function stepPrev(state: StepperState, targets: readonly StepTarget[] = state.targets): StepperState {
  if (targets.length === 0 || state.phase === 'idle') return settle(state, targets, -1, 'idle');

  const current = locateActive(state, targets);
  if (current === null) return settle(state, targets, -1, 'idle');

  const { index, target } = current;
  if (state.phase === 'answer') {
    return settle(state, targets, index, hasEvidence(target) ? 'evidence' : 'question');
  }
  if (state.phase === 'evidence') return settle(state, targets, index, 'question');
  if (index === 0) return settle(state, targets, -1, 'idle');
  return settle(state, targets, index - 1, 'answer');
}

/**
 * Jumps to a target by question id. Missing ids do not throw: the state is
 * reconciled against the supplied targets instead. Requesting `evidence` for a
 * target without evidence degrades to `answer`; `phase: 'idle'` clears.
 */
export function jumpToTarget(
  state: StepperState,
  targets: readonly StepTarget[],
  questionId: string,
  phase: StepPhase = 'question',
): StepperState {
  if (phase === 'idle') return settle(state, targets, -1, 'idle');
  const index = targets.findIndex((target) => target.questionId === questionId);
  const target = index >= 0 ? targets[index] : undefined;
  if (target === undefined) return reconcileTargets(state, targets);
  if (phase === 'question') return settle(state, targets, index, 'question');
  if (phase === 'evidence') return settle(state, targets, index, hasEvidence(target) ? 'evidence' : 'answer');
  return settle(state, targets, index, 'answer');
}

/**
 * Reconciles the active question with a replaced target list (e.g. toggling
 * "only difficult questions"). The active question is preserved by id wherever
 * it moves; if it disappears the state falls back to idle. An `evidence` beat
 * whose target no longer carries evidence degrades to `answer`.
 */
export function reconcileTargets(state: StepperState, nextTargets: readonly StepTarget[]): StepperState {
  if (state.phase === 'idle' || state.activeQuestionId === null) {
    return settle(state, nextTargets, -1, 'idle');
  }
  const index = nextTargets.findIndex((target) => target.questionId === state.activeQuestionId);
  const target = index >= 0 ? nextTargets[index] : undefined;
  if (target === undefined) return settle(state, nextTargets, -1, 'idle');

  if (state.phase === 'evidence' && !hasEvidence(target)) {
    return settle(state, nextTargets, index, 'answer');
  }
  return settle(state, nextTargets, index, state.phase);
}

/** Clears the spotlight, keeping the target list (or replacing it when given). */
export function clearSpotlight(state: StepperState, targets: readonly StepTarget[] = state.targets): StepperState {
  return settle(state, targets, -1, 'idle');
}

/**
 * Jumps directly to the next question's `question` focus phase (no evidence/answer
 * detour). Idle enters question 0; the last question is clamped and returns `state`.
 */
export function stepNextQuestion(state: StepperState, targets: readonly StepTarget[] = state.targets): StepperState {
  if (targets.length === 0) return settle(state, targets, -1, 'idle');
  if (state.phase === 'idle') return settle(state, targets, 0, 'question');
  const current = locateActive(state, targets);
  if (current === null) return settle(state, targets, -1, 'idle');
  const nextIndex = current.index + 1;
  if (nextIndex >= targets.length) return state;
  return settle(state, targets, nextIndex, 'question');
}

/**
 * Jumps directly to the previous question's `question` focus phase. Idle stays
 * idle; the first question is clamped and returns `state`.
 */
export function stepPrevQuestion(state: StepperState, targets: readonly StepTarget[] = state.targets): StepperState {
  if (targets.length === 0 || state.phase === 'idle') return settle(state, targets, -1, 'idle');
  const current = locateActive(state, targets);
  if (current === null) return settle(state, targets, -1, 'idle');
  if (current.index <= 0) return state;
  return settle(state, targets, current.index - 1, 'question');
}

/**
 * Toggles the evidence spotlight for the active target (or target 0 when idle).
 * Targets without an evidence anchor/paragraph return `state` unchanged.
 */
export function toggleTargetEvidence(state: StepperState, targets: readonly StepTarget[] = state.targets): StepperState {
  if (targets.length === 0) return settle(state, targets, -1, 'idle');
  if (state.phase === 'idle') {
    const first = targets[0];
    return targetHasEvidence(first) ? settle(state, targets, 0, 'evidence') : state;
  }
  const current = locateActive(state, targets);
  if (current === null) return settle(state, targets, -1, 'idle');
  if (!targetHasEvidence(current.target)) return state;
  return settle(state, targets, current.index, state.phase === 'evidence' ? 'question' : 'evidence');
}

/**
 * Toggles the answer reveal phase for the active target (or target 0 when idle).
 */
export function toggleTargetAnswer(state: StepperState, targets: readonly StepTarget[] = state.targets): StepperState {
  if (targets.length === 0) return settle(state, targets, -1, 'idle');
  if (state.phase === 'idle') return settle(state, targets, 0, 'answer');
  const current = locateActive(state, targets);
  if (current === null) return settle(state, targets, -1, 'idle');
  return settle(state, targets, current.index, state.phase === 'answer' ? 'question' : 'answer');
}

/**
 * Pure projection to the public `SpotlightSnapshot`: never exposes the target
 * list, hides anchors outside evidence/answer, and normalises empty ids.
 */
export function toSpotlightSnapshot(state: StepperState): SpotlightSnapshot {
  if (state.phase === 'idle') {
    return {
      activeIndex: -1,
      activeQuestionId: null,
      activeAnchorId: null,
      activeParagraphId: null,
      phase: 'idle',
      totalTargets: state.totalTargets,
    };
  }
  const target = state.activeIndex >= 0 ? state.targets[state.activeIndex] : undefined;
  const showEvidence = state.phase === 'evidence' || state.phase === 'answer';
  // The target is authoritative for anchors; the state fields are only a
  // defensive fallback for a hand-built state without a matching target.
  const anchorSource = target !== undefined ? target.evidenceAnchorId : (state.activeAnchorId ?? undefined);
  const paragraphSource = target !== undefined ? target.paragraphId : (state.activeParagraphId ?? undefined);
  return {
    activeIndex: state.activeIndex,
    activeQuestionId: target?.questionId ?? state.activeQuestionId,
    activeAnchorId: showEvidence ? normalizeId(anchorSource) : null,
    activeParagraphId: showEvidence ? normalizeId(paragraphSource) : null,
    phase: state.phase,
    totalTargets: state.totalTargets,
  };
}
