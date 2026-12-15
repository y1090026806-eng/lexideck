/**
 * Listening-sync evidence helpers: active-question lookup, immutability
 * guarantees, and the spotlight stepper integration where `paragraphId` (the
 * owning segment) is the evidence-beat location and no anchor is ever used.
 */
import { describe, expect, it } from 'vitest';
import { createInitialState, jumpToTarget, stepNext, toSpotlightSnapshot } from '../../../shared/spotlight';
import {
  findQuestionById,
  findVisibleQuestion,
  getListeningStepTargets,
  getVisibleListeningQuestions,
} from '../steps';
import {
  difficultTargets,
  emptySegmentsBlock,
  listeningBlock,
  listeningResults,
} from './steps-fixtures';

const allVisible = { onlyDifficult: false, questionResults: {} } as const;
const difficultCtx = { onlyDifficult: true, questionResults: listeningResults };

describe('findQuestionById / findVisibleQuestion', () => {
  it('locates a question in any segment regardless of the difficulty filter', () => {
    expect(findQuestionById(listeningBlock, 'q-3')).toMatchObject({
      segment: { id: 'seg-2' },
      question: { id: 'q-3', number: '3' },
    });
    expect(findQuestionById(listeningBlock, 'q-1')?.segment.id).toBe('seg-1');
    expect(findQuestionById(listeningBlock, 'q-missing')).toBeUndefined();
    expect(findQuestionById(emptySegmentsBlock, 'q-1')).toBeUndefined();
  });

  it('returns a question only when it is visible under the shared rule', () => {
    expect(findVisibleQuestion(listeningBlock, 'q-3', true, listeningResults)).toBeUndefined();
    const q3 = findVisibleQuestion(listeningBlock, 'q-3', false, {});
    expect(q3?.segment.id).toBe('seg-2');
    expect(q3?.question.id).toBe('q-3');
    expect(findVisibleQuestion(listeningBlock, 'q-1', true, listeningResults)?.question.number).toBe(
      '1',
    );
    expect(findVisibleQuestion(listeningBlock, 'q-4', true, listeningResults)).toBeUndefined();
    expect(
      findVisibleQuestion(listeningBlock, 'q-4', true, { 'q-4': { difficulty: 'warning' } })?.question.id,
    ).toBe('q-4');
    expect(findVisibleQuestion(listeningBlock, 'q-1', false, {})?.question.id).toBe('q-1');
    expect(findVisibleQuestion(listeningBlock, 'q-missing', false, {})).toBeUndefined();
  });
});

describe('determinism and immutability', () => {
  it('returns stable fresh arrays without mutating the block or the results map', () => {
    const blockSnapshot = JSON.parse(JSON.stringify(listeningBlock)) as unknown;
    const resultsSnapshot = JSON.parse(JSON.stringify(listeningResults)) as unknown;

    const first = getListeningStepTargets(listeningBlock, difficultCtx);
    const second = getListeningStepTargets(listeningBlock, difficultCtx);
    expect(second).toEqual(first);
    expect(second).not.toBe(first);
    expect(first).toEqual(difficultTargets);

    const visibleA = getVisibleListeningQuestions(listeningBlock, false, listeningResults);
    const visibleB = getVisibleListeningQuestions(listeningBlock, false, listeningResults);
    expect(visibleA).not.toBe(visibleB);
    expect(visibleA.map((item) => item.question.id)).toEqual(
      visibleB.map((item) => item.question.id),
    );

    first.push({ questionId: 'q-injected' });
    first[0]!.questionNumber = 'tampered';
    first[0]!.paragraphId = 'seg-ghost';
    expect(getListeningStepTargets(listeningBlock, difficultCtx)).toEqual(difficultTargets);

    expect(JSON.parse(JSON.stringify(listeningBlock))).toEqual(blockSnapshot);
    expect(JSON.parse(JSON.stringify(listeningResults))).toEqual(resultsSnapshot);
  });
});

describe('integration with the presenter stepper', () => {
  it('uses paragraphId as the evidence location so the beat runs question → evidence → answer', () => {
    const targets = getListeningStepTargets(listeningBlock, allVisible);
    let state = createInitialState(targets);

    state = stepNext(state, targets);
    expect(toSpotlightSnapshot(state)).toMatchObject({
      activeQuestionId: 'q-1',
      phase: 'question',
      activeAnchorId: null,
      activeParagraphId: null,
    });
    state = stepNext(state, targets);
    expect(toSpotlightSnapshot(state)).toMatchObject({
      activeQuestionId: 'q-1',
      phase: 'evidence',
      activeAnchorId: null,
      activeParagraphId: 'seg-1',
    });
    state = stepNext(state, targets);
    expect(toSpotlightSnapshot(state)).toMatchObject({
      activeQuestionId: 'q-1',
      phase: 'answer',
      activeAnchorId: null,
      activeParagraphId: 'seg-1',
    });
    state = stepNext(state, targets);
    expect(toSpotlightSnapshot(state)).toMatchObject({
      activeQuestionId: 'q-2',
      phase: 'question',
      activeAnchorId: null,
      activeParagraphId: null,
    });
  });

  it('jumps the evidence beat to the owning segment of a later question', () => {
    const targets = getListeningStepTargets(listeningBlock, difficultCtx);
    const snapshot = toSpotlightSnapshot(
      jumpToTarget(createInitialState(targets), targets, 'q-5', 'evidence'),
    );
    expect(snapshot).toMatchObject({
      activeQuestionId: 'q-5',
      phase: 'evidence',
      activeAnchorId: null,
      activeParagraphId: 'seg-3',
      totalTargets: 3,
    });
  });
});
