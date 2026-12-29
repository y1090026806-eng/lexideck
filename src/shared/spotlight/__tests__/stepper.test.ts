import { describe, expect, it } from 'vitest';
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
} from '../stepper';
import type { SpotlightSnapshot, StepTarget, StepperState } from '../stepper';

const TARGETS: StepTarget[] = [
  { questionId: 'q1', questionNumber: '1', evidenceAnchorId: 'anchor-1', paragraphId: 'p-1' },
  { questionId: 'q2', questionNumber: '2', evidenceAnchorId: 'anchor-2', paragraphId: 'p-2' },
  { questionId: 'q3', questionNumber: '3' },
];

const IDLE_BASE = {
  activeIndex: -1,
  activeQuestionId: null,
  activeAnchorId: null,
  activeParagraphId: null,
  phase: 'idle',
} as const;

/** Walks from idle to the question beat of the target at `index`. */
function atQuestion(index: number, targets: readonly StepTarget[] = TARGETS): StepperState {
  let state = createInitialState(targets);
  for (let i = 0; i < 32 && (state.phase !== 'question' || state.activeIndex !== index); i += 1) state = stepNext(state);
  return state;
}

describe('createInitialState', () => {
  it('returns an idle state with empty defaults', () => {
    expect(createInitialState()).toEqual({ targets: [], ...IDLE_BASE, totalTargets: 0 });
  });

  it('copies the provided target list and reports totalTargets', () => {
    const targets: StepTarget[] = [{ questionId: 'q1', evidenceAnchorId: 'a1' }];
    const state = createInitialState(targets);
    expect(state).toMatchObject({ ...IDLE_BASE, totalTargets: 1 });
    expect(state.targets).toEqual(targets);
    expect(state.targets).not.toBe(targets);
  });
});

describe('stepNext', () => {
  it('stays idle and returns the same reference when there are no targets', () => {
    const empty = createInitialState();
    expect(stepNext(empty)).toBe(empty);
    expect(stepNext(empty, [])).toBe(empty);
    const cleared = stepNext(createInitialState(TARGETS), []);
    expect(cleared).toMatchObject({ ...IDLE_BASE, totalTargets: 0 });
    expect(cleared.targets).toEqual([]);
  });

  it('walks question → evidence → answer → next question', () => {
    const idle = createInitialState(TARGETS);
    const question = stepNext(idle);
    expect(question).toMatchObject({ phase: 'question', activeIndex: 0, activeQuestionId: 'q1', activeAnchorId: null, activeParagraphId: null, totalTargets: 3 });
    const evidence = stepNext(question);
    expect(evidence).toMatchObject({ phase: 'evidence', activeIndex: 0, activeQuestionId: 'q1', activeAnchorId: 'anchor-1', activeParagraphId: 'p-1' });
    const answer = stepNext(evidence);
    expect(answer).toMatchObject({ phase: 'answer', activeIndex: 0, activeQuestionId: 'q1', activeAnchorId: 'anchor-1', activeParagraphId: 'p-1' });
    const nextQuestion = stepNext(answer);
    expect(nextQuestion).toMatchObject({ phase: 'question', activeIndex: 1, activeQuestionId: 'q2', activeAnchorId: null, activeParagraphId: null });
  });

  it('skips evidence for a target without anchors and lands on answer', () => {
    const question = atQuestion(2);
    expect(question).toMatchObject({ phase: 'question', activeQuestionId: 'q3', activeIndex: 2 });
    const answer = stepNext(question);
    expect(answer).toMatchObject({ phase: 'answer', activeQuestionId: 'q3', activeIndex: 2, activeAnchorId: null, activeParagraphId: null });
    expect(stepNext(answer)).toBe(answer);
  });

  it('clamps at the last answer and keeps the original state reference', () => {
    const lastAnswer = stepNext(atQuestion(2));
    expect(lastAnswer).toMatchObject({ phase: 'answer', activeIndex: 2, activeQuestionId: 'q3' });
    expect(stepNext(lastAnswer)).toBe(lastAnswer);
    const freshCopy = TARGETS.map((target) => ({ ...target }));
    expect(stepNext(lastAnswer, freshCopy)).toBe(lastAnswer);
  });

  it('treats whitespace-only anchors as missing evidence', () => {
    const targets: StepTarget[] = [{ questionId: 'blank', evidenceAnchorId: '   ', paragraphId: '' }];
    expect(stepNext(stepNext(createInitialState(targets)))).toMatchObject({ phase: 'answer', activeAnchorId: null, activeParagraphId: null });
    const paragraphOnly: StepTarget[] = [{ questionId: 'p', evidenceAnchorId: '', paragraphId: 'p-only' }];
    expect(stepNext(stepNext(createInitialState(paragraphOnly)))).toMatchObject({ phase: 'evidence', activeAnchorId: null, activeParagraphId: 'p-only' });
  });
});

describe('stepPrev', () => {
  it('mirrors the three beats backwards down to idle', () => {
    const q2 = atQuestion(1);
    const answer = stepPrev(q2);
    expect(answer).toMatchObject({ phase: 'answer', activeIndex: 0, activeQuestionId: 'q1', activeAnchorId: 'anchor-1', activeParagraphId: 'p-1', totalTargets: 3 });
    const evidence = stepPrev(answer);
    expect(evidence).toMatchObject({ phase: 'evidence', activeIndex: 0, activeQuestionId: 'q1', activeAnchorId: 'anchor-1', activeParagraphId: 'p-1' });
    const question = stepPrev(evidence);
    expect(question).toMatchObject({ phase: 'question', activeIndex: 0, activeQuestionId: 'q1', activeAnchorId: null, activeParagraphId: null });
    const idle = stepPrev(question);
    expect(idle).toMatchObject({ ...IDLE_BASE, totalTargets: 3 });
    expect(stepPrev(idle)).toBe(idle);
  });

  it('goes from a question to the previous question answer', () => {
    const q3 = atQuestion(2);
    expect(stepPrev(q3)).toMatchObject({ phase: 'answer', activeIndex: 1, activeQuestionId: 'q2', activeAnchorId: 'anchor-2', activeParagraphId: 'p-2' });
  });

  it('goes answer → evidence when present, otherwise answer → question', () => {
    const q1Answer = stepNext(stepNext(stepNext(createInitialState(TARGETS))));
    expect(q1Answer).toMatchObject({ phase: 'answer', activeQuestionId: 'q1' });
    expect(stepPrev(q1Answer)).toMatchObject({ phase: 'evidence', activeQuestionId: 'q1', activeAnchorId: 'anchor-1' });
    const q3Answer = stepNext(atQuestion(2));
    expect(stepPrev(q3Answer)).toMatchObject({ phase: 'question', activeIndex: 2, activeQuestionId: 'q3', activeAnchorId: null, activeParagraphId: null });
    expect(stepPrev(stepPrev(q3Answer))).toMatchObject({ phase: 'answer', activeIndex: 1, activeQuestionId: 'q2' });
  });

  it('stays idle for empty and idle states', () => {
    const empty = createInitialState();
    expect(stepPrev(empty)).toBe(empty);
    expect(stepPrev(empty, [])).toBe(empty);
    const idle = createInitialState(TARGETS);
    expect(stepPrev(idle)).toBe(idle);
    expect(stepPrev(idle, [])).toMatchObject({ ...IDLE_BASE, totalTargets: 0 });
  });
});

describe('jumpToTarget', () => {
  const idle = createInitialState(TARGETS);

  it('jumps to a question in question phase by default', () => {
    const state = jumpToTarget(idle, TARGETS, 'q2');
    expect(state).toMatchObject({ phase: 'question', activeIndex: 1, activeQuestionId: 'q2', activeAnchorId: null, activeParagraphId: null, totalTargets: 3 });
    expect(jumpToTarget(state, TARGETS, 'q2', 'question')).toBe(state);
  });

  it('honours evidence, answer and idle phases', () => {
    expect(jumpToTarget(idle, TARGETS, 'q1', 'evidence')).toMatchObject({ phase: 'evidence', activeIndex: 0, activeQuestionId: 'q1', activeAnchorId: 'anchor-1', activeParagraphId: 'p-1' });
    expect(jumpToTarget(idle, TARGETS, 'q2', 'answer')).toMatchObject({ phase: 'answer', activeIndex: 1, activeQuestionId: 'q2', activeAnchorId: 'anchor-2', activeParagraphId: 'p-2' });
    const active = jumpToTarget(idle, TARGETS, 'q2', 'answer');
    expect(jumpToTarget(active, TARGETS, 'q1', 'idle')).toMatchObject({ ...IDLE_BASE, totalTargets: 3 });
    expect(jumpToTarget(active, TARGETS, 'missing', 'idle')).toMatchObject({ ...IDLE_BASE, totalTargets: 3 });
  });

  it('falls back to answer when evidence is requested but unavailable', () => {
    expect(jumpToTarget(idle, TARGETS, 'q3', 'evidence')).toMatchObject({ phase: 'answer', activeIndex: 2, activeQuestionId: 'q3', activeAnchorId: null, activeParagraphId: null });
    expect(jumpToTarget(idle, TARGETS, 'q3', 'answer')).toMatchObject({ phase: 'answer', activeIndex: 2, activeQuestionId: 'q3', activeAnchorId: null, activeParagraphId: null });
  });

  it('reconciles safely when the requested id is missing', () => {
    const q2Question = jumpToTarget(idle, TARGETS, 'q2');
    expect(jumpToTarget(q2Question, TARGETS, 'missing')).toBe(q2Question);
    const q1Question = jumpToTarget(idle, TARGETS, 'q1');
    const remaining: StepTarget[] = [
      { questionId: 'q2', questionNumber: '2', evidenceAnchorId: 'anchor-2', paragraphId: 'p-2' },
      { questionId: 'q3', questionNumber: '3' },
    ];
    const fallback = jumpToTarget(q1Question, remaining, 'missing');
    expect(fallback).toMatchObject({ ...IDLE_BASE, totalTargets: 2 });
    expect(fallback.targets).toEqual(remaining);
  });

  it('handles jumps against an empty target list', () => {
    const empty = createInitialState();
    expect(jumpToTarget(empty, [], 'q1')).toBe(empty);
    const active = jumpToTarget(idle, TARGETS, 'q1', 'answer');
    expect(jumpToTarget(active, [], 'q1')).toMatchObject({ ...IDLE_BASE, totalTargets: 0 });
  });
});

describe('reconcileTargets', () => {
  it('keeps the active question by id when the list is reordered', () => {
    const q2Answer = jumpToTarget(createInitialState(TARGETS), TARGETS, 'q2', 'answer');
    const reordered: StepTarget[] = [
      { questionId: 'q3', questionNumber: '3' },
      { questionId: 'q1', questionNumber: '1', evidenceAnchorId: 'anchor-1', paragraphId: 'p-1' },
      { questionId: 'q2', questionNumber: '2', evidenceAnchorId: 'anchor-2', paragraphId: 'p-2' },
    ];
    const state = reconcileTargets(q2Answer, reordered);
    expect(state).toMatchObject({ phase: 'answer', activeIndex: 2, activeQuestionId: 'q2', activeAnchorId: 'anchor-2', activeParagraphId: 'p-2', totalTargets: 3 });
    expect(state.targets).toEqual(reordered);
    expect(reconcileTargets(state, reordered)).toBe(state);
    expect(reconcileTargets(state, reordered.map((target) => ({ ...target })))).toBe(state);
  });

  it('falls back to idle when the active question disappears', () => {
    const onlyQ1: StepTarget[] = [{ questionId: 'q1', questionNumber: '1', evidenceAnchorId: 'anchor-1', paragraphId: 'p-1' }];
    const evidence = jumpToTarget(createInitialState(TARGETS), TARGETS, 'q2', 'evidence');
    expect(reconcileTargets(evidence, onlyQ1)).toMatchObject({ ...IDLE_BASE, totalTargets: 1 });
    const answer = jumpToTarget(createInitialState(TARGETS), TARGETS, 'q2', 'answer');
    const removed = reconcileTargets(answer, onlyQ1);
    expect(removed).toMatchObject({ ...IDLE_BASE, totalTargets: 1 });
    expect(removed.targets).toEqual(onlyQ1);
  });

  it('keeps question/answer phases but downgrades evidence without anchors', () => {
    const q1Question = jumpToTarget(createInitialState(TARGETS), TARGETS, 'q1', 'question');
    const noEvidenceQ1: StepTarget[] = [{ questionId: 'q1', questionNumber: '1' }];
    expect(reconcileTargets(q1Question, noEvidenceQ1)).toMatchObject({ phase: 'question', activeIndex: 0, activeAnchorId: null, activeParagraphId: null });
    const q1Evidence = jumpToTarget(q1Question, TARGETS, 'q1', 'evidence');
    expect(reconcileTargets(q1Evidence, noEvidenceQ1)).toMatchObject({ phase: 'answer', activeIndex: 0, activeQuestionId: 'q1', activeAnchorId: null, activeParagraphId: null, totalTargets: 1 });
    const q1Answer = jumpToTarget(q1Question, TARGETS, 'q1', 'answer');
    expect(reconcileTargets(q1Answer, noEvidenceQ1)).toMatchObject({ phase: 'answer', activeIndex: 0, activeAnchorId: null, activeParagraphId: null });
  });

  it('follows the new anchors when the active evidence target changes', () => {
    const q1Evidence = jumpToTarget(createInitialState(TARGETS), TARGETS, 'q1', 'evidence');
    const moved: StepTarget[] = [{ questionId: 'q1', questionNumber: '1', evidenceAnchorId: 'anchor-new', paragraphId: 'p-new' }];
    expect(reconcileTargets(q1Evidence, moved)).toMatchObject({ phase: 'evidence', activeIndex: 0, activeQuestionId: 'q1', activeAnchorId: 'anchor-new', activeParagraphId: 'p-new', totalTargets: 1 });
  });

  it('updates targets while idle and is a no-op for equal content', () => {
    const idle = createInitialState(TARGETS);
    const next: StepTarget[] = [{ questionId: 'q9', questionNumber: '9' }];
    const updated = reconcileTargets(idle, next);
    expect(updated).toMatchObject({ ...IDLE_BASE, totalTargets: 1 });
    expect(updated.targets).toEqual(next);
    expect(reconcileTargets(idle, TARGETS)).toBe(idle);
    const empty = createInitialState();
    expect(reconcileTargets(empty, [])).toBe(empty);
  });
});

describe('clearSpotlight', () => {
  it('returns an idle state with the same targets from any active phase', () => {
    const idle = createInitialState(TARGETS);
    const answer = jumpToTarget(idle, TARGETS, 'q2', 'answer');
    const cleared = clearSpotlight(answer);
    expect(cleared).toMatchObject({ ...IDLE_BASE, totalTargets: 3 });
    expect(cleared.targets).toEqual(TARGETS);
    expect(clearSpotlight(idle)).toBe(idle);
    expect(clearSpotlight(idle, [])).toMatchObject({ ...IDLE_BASE, totalTargets: 0 });
  });
});

describe('toSpotlightSnapshot', () => {
  it('projects idle and question phases with null anchors and no target list', () => {
    const idle = createInitialState(TARGETS);
    expect(toSpotlightSnapshot(idle)).toEqual({ ...IDLE_BASE, totalTargets: 3 });
    expect('targets' in toSpotlightSnapshot(idle)).toBe(false);
    const question = jumpToTarget(idle, TARGETS, 'q1');
    expect(toSpotlightSnapshot(question)).toEqual({ activeIndex: 0, activeQuestionId: 'q1', activeAnchorId: null, activeParagraphId: null, phase: 'question', totalTargets: 3 });
  });

  it('projects evidence/answer anchors and normalises empty ids', () => {
    const idle = createInitialState(TARGETS);
    expect(toSpotlightSnapshot(jumpToTarget(idle, TARGETS, 'q1', 'evidence'))).toEqual({ activeIndex: 0, activeQuestionId: 'q1', activeAnchorId: 'anchor-1', activeParagraphId: 'p-1', phase: 'evidence', totalTargets: 3 });
    expect(toSpotlightSnapshot(jumpToTarget(idle, TARGETS, 'q2', 'answer'))).toMatchObject({ phase: 'answer', activeAnchorId: 'anchor-2', activeParagraphId: 'p-2' });
    const targets: StepTarget[] = [
      { questionId: 'blank', evidenceAnchorId: '', paragraphId: '  ' },
      { questionId: 'mixed', evidenceAnchorId: 'anchor-mixed', paragraphId: '' },
    ];
    const mixedIdle = createInitialState(targets);
    expect(toSpotlightSnapshot(jumpToTarget(mixedIdle, targets, 'blank', 'evidence'))).toMatchObject({ phase: 'answer', activeAnchorId: null, activeParagraphId: null });
    expect(toSpotlightSnapshot(jumpToTarget(mixedIdle, targets, 'mixed', 'evidence'))).toMatchObject({ phase: 'evidence', activeAnchorId: 'anchor-mixed', activeParagraphId: null });
  });

  it('hides stale anchors on a question state without mutating the input', () => {
    const question = jumpToTarget(createInitialState(TARGETS), TARGETS, 'q1');
    const stale: StepperState = { ...question, activeAnchorId: 'stale-anchor', activeParagraphId: 'stale-paragraph' };
    const snapshot: SpotlightSnapshot = toSpotlightSnapshot(stale);
    expect(snapshot).toMatchObject({ phase: 'question', activeQuestionId: 'q1', activeAnchorId: null, activeParagraphId: null, totalTargets: 3 });
    expect(snapshot).not.toHaveProperty('targets');
    expect(stale.activeAnchorId).toBe('stale-anchor');
  });

  it('reads anchors from the target, not stale state fields, on evidence and answer', () => {
    const evidence = jumpToTarget(createInitialState(TARGETS), TARGETS, 'q1', 'evidence');
    const stale: StepperState = { ...evidence, activeAnchorId: 'stale-anchor', activeParagraphId: 'stale-paragraph' };
    expect(toSpotlightSnapshot(stale)).toMatchObject({ phase: 'evidence', activeAnchorId: 'anchor-1', activeParagraphId: 'p-1' });
  });
});

describe('immutability', () => {
  it('never mutates the input state or frozen target list', () => {
    const frozenTargets: readonly StepTarget[] = Object.freeze(TARGETS.map((target) => Object.freeze({ ...target })));
    const idle = createInitialState(frozenTargets);
    const question = stepNext(idle);
    const evidence = stepNext(question);
    expect(question.targets).not.toBe(frozenTargets);
    expect(question.targets).toEqual(TARGETS);
    expect(idle).toMatchObject({ ...IDLE_BASE, totalTargets: 3 });
    expect(question).toMatchObject({ phase: 'question', activeAnchorId: null, activeParagraphId: null });
    expect(evidence).toMatchObject({ phase: 'evidence', activeAnchorId: 'anchor-1', activeParagraphId: 'p-1' });
    expect(frozenTargets).toHaveLength(3);
  });
});

describe('direct question navigation and toggles', () => {
  it('jumps directly between questions without evidence/answer detours and clamps at both ends', () => {
    const idle = createInitialState(TARGETS);
    expect(stepPrevQuestion(idle)).toBe(idle);

    const q1 = stepNextQuestion(idle);
    expect(q1).toMatchObject({ phase: 'question', activeIndex: 0, activeQuestionId: 'q1' });
    expect(stepPrevQuestion(q1)).toBe(q1);

    const q2 = stepNextQuestion(q1);
    expect(q2).toMatchObject({ phase: 'question', activeIndex: 1, activeQuestionId: 'q2' });

    const q3 = stepNextQuestion(q2);
    expect(q3).toMatchObject({ phase: 'question', activeIndex: 2, activeQuestionId: 'q3' });
    expect(stepNextQuestion(q3)).toBe(q3);

    expect(stepPrevQuestion(q3)).toMatchObject({ phase: 'question', activeIndex: 1, activeQuestionId: 'q2' });
    expect(stepNextQuestion(toggleTargetAnswer(q1))).toMatchObject({
      phase: 'question',
      activeIndex: 1,
      activeQuestionId: 'q2',
    });
  });

  it('toggles evidence and answer on the active target and guards missing evidence', () => {
    const idle = createInitialState(TARGETS);
    expect(targetHasEvidence(TARGETS[0])).toBe(true);
    expect(targetHasEvidence(TARGETS[2])).toBe(false);

    const ev1 = toggleTargetEvidence(idle);
    expect(ev1).toMatchObject({ phase: 'evidence', activeIndex: 0, activeQuestionId: 'q1' });
    expect(toggleTargetEvidence(ev1)).toMatchObject({ phase: 'question', activeIndex: 0, activeQuestionId: 'q1' });

    const ans1 = toggleTargetAnswer(idle);
    expect(ans1).toMatchObject({ phase: 'answer', activeIndex: 0, activeQuestionId: 'q1' });
    expect(toggleTargetAnswer(ans1)).toMatchObject({ phase: 'question', activeIndex: 0, activeQuestionId: 'q1' });

    const q3 = jumpToTarget(idle, TARGETS, 'q3', 'question');
    expect(toggleTargetEvidence(q3)).toBe(q3);
    expect(toggleTargetAnswer(q3)).toMatchObject({ phase: 'answer', activeIndex: 2, activeQuestionId: 'q3' });
  });
});
