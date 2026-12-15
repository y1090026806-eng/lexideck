import { describe, expect, it } from 'vitest';
import {
  createInitialState,
  jumpToTarget,
  stepNext,
  toSpotlightSnapshot,
} from '../../../shared/spotlight';
import {
  ReadingPrintView,
  ReadingQuickEditView,
  ReadingTeachView,
  getReadingStepTargets,
  getVisibleQuestions,
  readingMcqPlugin,
} from '../index';
import { getReadingStepTargets as getTargetsFromModule, resolveEvidence } from '../steps';
import {
  allMasteredResults,
  blockWith,
  questionResults,
  readingBlock,
} from './fixtures';

const allResults = { onlyDifficult: false, questionResults: {} } as const;

describe('readingMcqPlugin metadata', () => {
  it('exposes the plugin contract and named views', () => {
    expect(readingMcqPlugin.type).toBe('reading_mcq');
    expect(readingMcqPlugin.displayName).toBe('阅读理解');
    expect(typeof readingMcqPlugin.getStepTargets).toBe('function');
    expect(readingMcqPlugin.TeachView).toBe(ReadingTeachView);
    expect(readingMcqPlugin.QuickEditView).toBe(ReadingQuickEditView);
    expect(readingMcqPlugin.PrintView).toBe(ReadingPrintView);
    expect(getReadingStepTargets).toBe(getTargetsFromModule);
    expect(typeof readingMcqPlugin.description).toBe('string');
  });
});

describe('getReadingStepTargets', () => {
  it('maps every question in order and resolves evidence anchors', () => {
    const targets = readingMcqPlugin.getStepTargets(readingBlock, allResults);
    expect(targets).toEqual([
      { questionId: 'q-1', questionNumber: '1', evidenceAnchorId: 'anchor-q1', paragraphId: 'p-1' },
      { questionId: 'q-2', questionNumber: '2', evidenceAnchorId: 'anchor-q2', paragraphId: 'p-2' },
      { questionId: 'q-3', questionNumber: '3', evidenceAnchorId: 'anchor-q3', paragraphId: 'p-3' },
      { questionId: 'q-4', questionNumber: '4' },
    ]);
  });

  it('falls back to an anchor whose questionId matches when evidenceAnchorId is stale', () => {
    const stale = blockWith({
      questions: readingBlock.questions.map((question) =>
        question.id === 'q-1' ? { ...question, evidenceAnchorId: 'ghost-anchor' } : question,
      ),
    });
    const targets = getReadingStepTargets(stale, allResults);
    expect(targets[0]).toEqual({
      questionId: 'q-1',
      questionNumber: '1',
      evidenceAnchorId: 'anchor-q1',
      paragraphId: 'p-1',
    });
  });

  it('omits evidence for a stale anchor that has no questionId fallback', () => {
    const stale = blockWith({
      questions: readingBlock.questions.map((question) =>
        question.id === 'q-2' ? { ...question, evidenceAnchorId: 'ghost-anchor' } : question,
      ),
    });
    const targets = getReadingStepTargets(stale, allResults);
    const q2 = targets.find((target) => target.questionId === 'q-2');
    expect(q2).toEqual({ questionId: 'q-2', questionNumber: '2' });
    expect(Object.prototype.hasOwnProperty.call(q2, 'evidenceAnchorId')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(q2, 'paragraphId')).toBe(false);
  });

  it('treats a whitespace-only evidenceAnchorId as absent and uses the fallback', () => {
    const blank = blockWith({
      questions: readingBlock.questions.map((question) =>
        question.id === 'q-1' ? { ...question, evidenceAnchorId: '   ' } : question,
      ),
    });
    expect(resolveEvidence(blank, blank.questions[0]!)).toEqual({
      evidenceAnchorId: 'anchor-q1',
      paragraphId: 'p-1',
    });
  });

  it('uses the first paragraph when two anchors share an id', () => {
    const duplicate = blockWith({
      paragraphs: readingBlock.paragraphs.map((paragraph) =>
        paragraph.id === 'p-2'
          ? {
              ...paragraph,
              anchors: [...paragraph.anchors, { id: 'anchor-q1', quote: 'water the plants' }],
            }
          : paragraph,
      ),
    });
    expect(resolveEvidence(duplicate, duplicate.questions[0]!)).toEqual({
      evidenceAnchorId: 'anchor-q1',
      paragraphId: 'p-1',
    });
  });
});

describe('onlyDifficult filtering', () => {
  it('keeps only critical and warning questions, matching the shared visibility rule', () => {
    const ctx = { onlyDifficult: true, questionResults };
    const visible = getVisibleQuestions(readingBlock, true, questionResults);
    expect(visible.map((question) => question.id)).toEqual(['q-1', 'q-2']);

    const targets = readingMcqPlugin.getStepTargets(readingBlock, ctx);
    expect(targets.map((target) => target.questionId)).toEqual(['q-1', 'q-2']);
    expect(targets).toEqual([
      { questionId: 'q-1', questionNumber: '1', evidenceAnchorId: 'anchor-q1', paragraphId: 'p-1' },
      { questionId: 'q-2', questionNumber: '2', evidenceAnchorId: 'anchor-q2', paragraphId: 'p-2' },
    ]);
  });

  it('returns no targets when the filter hides every question', () => {
    const ctx = { onlyDifficult: true, questionResults: allMasteredResults };
    expect(getVisibleQuestions(readingBlock, true, allMasteredResults)).toEqual([]);
    expect(readingMcqPlugin.getStepTargets(readingBlock, ctx)).toEqual([]);
  });

  it('returns every question when onlyDifficult is off, even without results', () => {
    expect(getVisibleQuestions(readingBlock, false, {}).map((question) => question.id)).toEqual([
      'q-1',
      'q-2',
      'q-3',
      'q-4',
    ]);
  });
});

describe('integration with the presenter stepper', () => {
  it('walks question → evidence → answer for a target with evidence', () => {
    const targets = readingMcqPlugin.getStepTargets(readingBlock, allResults);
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
      activeAnchorId: 'anchor-q1',
      activeParagraphId: 'p-1',
    });

    state = stepNext(state, targets);
    expect(toSpotlightSnapshot(state)).toMatchObject({
      activeQuestionId: 'q-1',
      phase: 'answer',
      activeAnchorId: 'anchor-q1',
      activeParagraphId: 'p-1',
    });

    state = stepNext(state, targets);
    expect(toSpotlightSnapshot(state)).toMatchObject({
      activeQuestionId: 'q-2',
      phase: 'question',
      activeAnchorId: null,
    });
  });

  it('skips the evidence beat for a question without evidence', () => {
    const targets = readingMcqPlugin.getStepTargets(readingBlock, allResults);
    let state = jumpToTarget(createInitialState(targets), targets, 'q-4', 'question');
    state = stepNext(state, targets);
    const snap = toSpotlightSnapshot(state);
    expect(snap).toMatchObject({ activeQuestionId: 'q-4', phase: 'answer' });
    expect(snap.activeAnchorId).toBeNull();
    expect(snap.activeParagraphId).toBeNull();
  });

  it('locates evidence for fallback-anchored and by-id questions', () => {
    const targets = readingMcqPlugin.getStepTargets(readingBlock, allResults);
    const q1 = toSpotlightSnapshot(
      jumpToTarget(createInitialState(targets), targets, 'q-1', 'evidence'),
    );
    expect(q1).toMatchObject({
      activeQuestionId: 'q-1',
      phase: 'evidence',
      activeAnchorId: 'anchor-q1',
      activeParagraphId: 'p-1',
    });

    const q3 = toSpotlightSnapshot(
      jumpToTarget(createInitialState(targets), targets, 'q-3', 'evidence'),
    );
    expect(q3).toMatchObject({
      activeQuestionId: 'q-3',
      phase: 'evidence',
      activeAnchorId: 'anchor-q3',
      activeParagraphId: 'p-3',
    });
  });

  it('degrades locate-evidence to the answer beat when the question has no evidence', () => {
    const targets = readingMcqPlugin.getStepTargets(readingBlock, allResults);
    const snapped = toSpotlightSnapshot(
      jumpToTarget(createInitialState(targets), targets, 'q-4', 'evidence'),
    );
    expect(snapped).toMatchObject({
      activeQuestionId: 'q-4',
      phase: 'answer',
      activeAnchorId: null,
      activeParagraphId: null,
    });
  });
});
