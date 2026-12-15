import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  allMasteredResults,
  printProps,
  questionResults,
  readingBlock,
  teachProps,
} from './fixtures';
import { corePlugin, idsWithin, stepContext } from './helpers';

afterEach(cleanup);

const plugin = corePlugin('reading_mcq');
const ALL_IDS = ['q-1', 'q-2', 'q-3', 'q-4'];
const DIFFICULT_IDS = ['q-1', 'q-2'];
const QUESTION_CARDS = 'article[data-testid^="reading-question-"]';

describe('reading_mcq filter consistency', () => {
  it('getStepTargets follows isQuestionVisible for every question', () => {
    expect(
      plugin
        .getStepTargets(readingBlock, stepContext(false, questionResults))
        .map((target) => target.questionId),
    ).toEqual(ALL_IDS);

    const difficult = plugin.getStepTargets(readingBlock, stepContext(true, questionResults));
    expect(difficult.map((target) => target.questionId)).toEqual(DIFFICULT_IDS);
    expect(difficult.map((target) => target.paragraphId)).toEqual(['p-1', 'p-2']);
    expect(difficult[0]?.evidenceAnchorId).toBe('anchor-q1');

    expect(plugin.getStepTargets(readingBlock, stepContext(true, allMasteredResults))).toEqual([]);
  });

  it('TeachView renders exactly the questions returned by getStepTargets', () => {
    const TeachView = plugin.TeachView;
    const all = render(
      <TeachView {...teachProps(readingBlock, { onlyDifficult: false, questionResults })} />,
    );
    expect(idsWithin(all.container, QUESTION_CARDS, 'reading-question-')).toEqual(ALL_IDS);
    all.unmount();

    const filtered = render(
      <TeachView {...teachProps(readingBlock, { onlyDifficult: true, questionResults })} />,
    );
    expect(idsWithin(filtered.container, QUESTION_CARDS, 'reading-question-')).toEqual(
      DIFFICULT_IDS,
    );
    expect(screen.queryByTestId('reading-question-q-3')).toBeNull();
    expect(screen.queryByTestId('reading-question-q-4')).toBeNull();
    expect(screen.queryByTestId('reading-empty')).toBeNull();
    filtered.unmount();

    render(
      <TeachView
        {...teachProps(readingBlock, { onlyDifficult: true, questionResults: allMasteredResults })}
      />,
    );
    expect(screen.queryAllByTestId(/^reading-question-/)).toHaveLength(0);
    expect(screen.getByTestId('reading-empty')).toHaveAttribute(
      'data-empty-reason',
      'only-difficult',
    );
    expect(screen.getByTestId('reading-passage')).toBeInTheDocument();
  });

  it('PrintView prints exactly the visible questions and honours includeAnswers', () => {
    const PrintView = plugin.PrintView;
    const filtered = render(
      <PrintView
        {...printProps(readingBlock, {
          onlyDifficult: true,
          questionResults,
          includeAnswers: false,
        })}
      />,
    );
    expect(idsWithin(filtered.container, '[data-testid^="print-question-"]', 'print-question-')).toEqual(
      DIFFICULT_IDS,
    );
    expect(idsWithin(filtered.container, '[data-testid^="print-answer-"]', 'print-answer-')).toEqual(
      [],
    );
    expect(screen.queryByTestId('print-question-q-3')).toBeNull();

    filtered.rerender(
      <PrintView
        {...printProps(readingBlock, {
          onlyDifficult: true,
          questionResults,
          includeAnswers: true,
        })}
      />,
    );
    expect(idsWithin(filtered.container, '[data-testid^="print-answer-"]', 'print-answer-')).toEqual(
      DIFFICULT_IDS,
    );
    filtered.unmount();

    render(
      <PrintView
        {...printProps(readingBlock, {
          onlyDifficult: true,
          questionResults: allMasteredResults,
          includeAnswers: true,
        })}
      />,
    );
    expect(screen.queryAllByTestId(/^print-question-/)).toHaveLength(0);
    expect(screen.queryByTestId('print-passage')).toBeNull();
    expect(screen.getByTestId('reading-empty')).toHaveAttribute(
      'data-empty-reason',
      'only-difficult',
    );
  });
});
