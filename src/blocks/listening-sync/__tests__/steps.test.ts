import { describe, expect, it } from 'vitest';
import { isQuestionVisible } from '../../shared/filter';
import listeningSyncDefault, {
  PrintView,
  QuickEditView,
  TeachView,
  getListeningStepTargets,
  getVisibleListeningQuestions,
  getVisibleSegmentIds,
  listeningSyncPlugin,
} from '../index';
import type { ListeningSyncBlock } from '../types';
import {
  allMasteredResults,
  allTargets,
  difficultTargets,
  emptyQuestionsBlock,
  emptySegmentsBlock,
  listeningBlock,
  listeningResults,
} from './steps-fixtures';

const allVisible = { onlyDifficult: false, questionResults: {} } as const;
const difficultCtx = { onlyDifficult: true, questionResults: listeningResults };

describe('listeningSyncPlugin contract', () => {
  it('exposes metadata and all three named renderers', () => {
    expect(listeningSyncPlugin.type).toBe('listening_sync');
    expect(listeningSyncPlugin.displayName).toBe('听力分段精讲');
    expect(listeningSyncPlugin.description?.length ?? 0).toBeGreaterThan(0);
    expect(typeof listeningSyncPlugin.getStepTargets).toBe('function');
    expect(listeningSyncPlugin.TeachView).toBe(TeachView);
    expect(listeningSyncPlugin.QuickEditView).toBe(QuickEditView);
    expect(listeningSyncPlugin.PrintView).toBe(PrintView);
    for (const view of [TeachView, QuickEditView, PrintView]) expect(typeof view).toBe('function');
    expect(listeningSyncDefault).toBe(listeningSyncPlugin);
  });

  it('delegates getStepTargets to the shared listening step helper', () => {
    expect(listeningSyncPlugin.getStepTargets(listeningBlock, allVisible)).toEqual(
      getListeningStepTargets(listeningBlock, allVisible),
    );
    expect(listeningSyncPlugin.getStepTargets(listeningBlock, difficultCtx)).toEqual(difficultTargets);
    expect(listeningSyncPlugin.getStepTargets(listeningBlock, difficultCtx)).toEqual(
      getListeningStepTargets(listeningBlock, difficultCtx),
    );
  });
});

describe('getVisibleListeningQuestions', () => {
  it('flattens every segment in order and pairs each question with its owning segment', () => {
    const visible = getVisibleListeningQuestions(listeningBlock, false, {});
    expect(visible.map((item) => item.question.id)).toEqual(['q-1', 'q-2', 'q-3', 'q-4', 'q-5']);
    expect(visible.map((item) => item.segment.id)).toEqual([
      'seg-1',
      'seg-1',
      'seg-2',
      'seg-2',
      'seg-3',
    ]);
    expect(visible.map((item) => item.question.number)).toEqual(['1', '2', '3', '4', '5']);
    expect(visible[0]?.question.stem).toBe('What does the speaker say in question 1?');
    expect(visible[0]?.segment.label).toBe('Text 1');
  });

  it('keeps only critical/warning when onlyDifficult is on, matching isQuestionVisible', () => {
    const visible = getVisibleListeningQuestions(listeningBlock, true, listeningResults);
    expect(visible.map((item) => item.question.id)).toEqual(['q-1', 'q-2', 'q-5']);
    for (const segment of listeningBlock.segments) {
      for (const question of segment.questions) {
        const shown = visible.some((item) => item.question.id === question.id);
        expect(shown).toBe(isQuestionVisible(question.id, true, listeningResults));
      }
    }
  });

  it('keeps unrated and mastered questions when onlyDifficult is off, even with a results map', () => {
    const visible = getVisibleListeningQuestions(listeningBlock, false, listeningResults);
    expect(visible.map((item) => item.question.id)).toEqual(['q-1', 'q-2', 'q-3', 'q-4', 'q-5']);
  });

  it('treats questions missing from the results map as unrated (hidden only when filtering)', () => {
    expect(getVisibleListeningQuestions(listeningBlock, true, {})).toEqual([]);
    const onlyQ4 = { 'q-4': { difficulty: 'warning' as const, accuracyRate: 60 } };
    expect(getVisibleListeningQuestions(listeningBlock, true, onlyQ4).map((v) => v.question.id)).toEqual([
      'q-4',
    ]);
    expect(getVisibleListeningQuestions(listeningBlock, false, {}).map((v) => v.question.id)).toEqual([
      'q-1',
      'q-2',
      'q-3',
      'q-4',
      'q-5',
    ]);
  });

  it('returns [] for empty segments and for segments without questions', () => {
    expect(getVisibleListeningQuestions(emptySegmentsBlock, false, {})).toEqual([]);
    expect(getVisibleListeningQuestions(emptySegmentsBlock, true, listeningResults)).toEqual([]);
    expect(getVisibleListeningQuestions(emptyQuestionsBlock, false, {})).toEqual([]);
    expect(getVisibleListeningQuestions(emptyQuestionsBlock, true, listeningResults)).toEqual([]);
  });

  it('returns [] when persisted data has non-array segments or question lists', () => {
    const firstSegment = listeningBlock.segments[0]!;
    const noSegments = { ...listeningBlock, segments: null } as unknown as ListeningSyncBlock;
    const noQuestions = {
      ...listeningBlock,
      segments: [{ ...firstSegment, questions: null }],
    } as unknown as ListeningSyncBlock;
    for (const block of [noSegments, noQuestions]) {
      expect(getVisibleListeningQuestions(block, false, {})).toEqual([]);
      expect(getListeningStepTargets(block, allVisible)).toEqual([]);
      expect(getVisibleSegmentIds(block, false, {})).toEqual([]);
    }
  });
});

describe('getListeningStepTargets', () => {
  it('maps every visible question to questionId/questionNumber/paragraphId in segment order', () => {
    expect(getListeningStepTargets(listeningBlock, allVisible)).toEqual(allTargets);
    expect(getListeningStepTargets(listeningBlock, allVisible).map((t) => t.questionId)).toEqual([
      'q-1',
      'q-2',
      'q-3',
      'q-4',
      'q-5',
    ]);
  });

  it('never sets evidenceAnchorId, even though questions carry evidenceQuote', () => {
    expect(listeningBlock.segments[0]?.questions[0]?.evidenceQuote).toBeTruthy();
    const targets = getListeningStepTargets(listeningBlock, allVisible);
    expect(targets).toHaveLength(5);
    for (const target of targets) {
      expect(Object.prototype.hasOwnProperty.call(target, 'evidenceAnchorId')).toBe(false);
      expect(Object.keys(target).sort()).toEqual(['paragraphId', 'questionId', 'questionNumber']);
    }
  });

  it('sets paragraphId to the owning segment id for every visible question', () => {
    const segmentIds = new Set(listeningBlock.segments.map((segment) => segment.id));
    const visible = getVisibleListeningQuestions(listeningBlock, false, listeningResults);
    const targets = getListeningStepTargets(listeningBlock, allVisible);
    expect(targets).toHaveLength(visible.length);
    targets.forEach((target, index) => {
      expect(target.paragraphId).toBe(visible[index]?.segment.id);
      expect(segmentIds.has(target.paragraphId ?? '')).toBe(true);
    });
  });

  it('filters targets with the same rule (onlyDifficult on/off, empty results, all mastered)', () => {
    expect(getListeningStepTargets(listeningBlock, difficultCtx)).toEqual(difficultTargets);
    expect(
      getListeningStepTargets(listeningBlock, {
        onlyDifficult: true,
        questionResults: allMasteredResults,
      }),
    ).toEqual([]);
    expect(
      getListeningStepTargets(listeningBlock, { onlyDifficult: true, questionResults: {} }),
    ).toEqual([]);
    expect(
      getListeningStepTargets(listeningBlock, {
        onlyDifficult: false,
        questionResults: allMasteredResults,
      }),
    ).toEqual(allTargets);
  });

  it('preserves questionNumber verbatim, including non-numeric labels', () => {
    const relabeled: ListeningSyncBlock = {
      ...listeningBlock,
      segments: listeningBlock.segments.map((segment) =>
        segment.id === 'seg-3'
          ? { ...segment, questions: segment.questions.map((q) => ({ ...q, number: '2-1' })) }
          : segment,
      ),
    };
    expect(getListeningStepTargets(relabeled, allVisible)[4]).toEqual({
      questionId: 'q-5',
      questionNumber: '2-1',
      paragraphId: 'seg-3',
    });
  });

  it('returns [] for empty segments and for segments with no questions', () => {
    expect(getListeningStepTargets(emptySegmentsBlock, allVisible)).toEqual([]);
    expect(getListeningStepTargets(emptyQuestionsBlock, difficultCtx)).toEqual([]);
  });
});

describe('getVisibleSegmentIds', () => {
  it('lists segments with at least one visible question, in order', () => {
    expect(getVisibleSegmentIds(listeningBlock, false, {})).toEqual(['seg-1', 'seg-2', 'seg-3']);
    expect(getVisibleSegmentIds(listeningBlock, true, listeningResults)).toEqual(['seg-1', 'seg-3']);
    expect(getVisibleSegmentIds(listeningBlock, true, {})).toEqual([]);
  });

  it('skips empty segments and de-duplicates repeated segment ids', () => {
    expect(getVisibleSegmentIds(emptyQuestionsBlock, false, {})).toEqual([]);
    const first = listeningBlock.segments[0]!;
    const duplicated: ListeningSyncBlock = {
      ...listeningBlock,
      segments: [first, { ...first, label: 'Text 1 (bis)' }],
    };
    expect(getVisibleSegmentIds(duplicated, false, {})).toEqual(['seg-1']);
  });
});
