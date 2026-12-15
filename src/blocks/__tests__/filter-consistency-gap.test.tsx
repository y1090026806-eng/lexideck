import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { allMasteredResults, gapBlock, printProps, questionResults, teachProps } from './fixtures';
import { corePlugin, idsWithin, stepContext } from './helpers';

afterEach(cleanup);

const plugin = corePlugin('gap_matching');
const ALL_IDS = ['gap-1', 'gap-2', 'gap-3', 'gap-4'];
const DIFFICULT_IDS = ['gap-1', 'gap-2'];
const SELECTS = 'select[data-testid^="gap-select-"]';
const CARDS = 'section[data-testid^="gap-card-"]';
const PRINT_BLANKS = 'span[data-testid^="gap-print-blank-"]';

describe('gap_matching filter consistency', () => {
  it('getStepTargets follows isQuestionVisible and maps each gap to its paragraph', () => {
    expect(
      plugin
        .getStepTargets(gapBlock, stepContext(false, questionResults))
        .map((target) => target.questionId),
    ).toEqual(ALL_IDS);
    expect(
      plugin
        .getStepTargets(gapBlock, stepContext(false, questionResults))
        .map((target) => target.paragraphId),
    ).toEqual(['p1', 'p2', 'p2', 'p2']);

    const difficult = plugin.getStepTargets(gapBlock, stepContext(true, questionResults));
    expect(difficult.map((target) => target.questionId)).toEqual(DIFFICULT_IDS);
    expect(difficult.map((target) => target.paragraphId)).toEqual(['p1', 'p2']);
    expect(difficult[0]?.questionNumber).toBe('36');

    expect(plugin.getStepTargets(gapBlock, stepContext(true, allMasteredResults))).toEqual([]);
  });

  it('TeachView renders exactly the gaps returned by getStepTargets', () => {
    const TeachView = plugin.TeachView;
    const all = render(
      <TeachView {...teachProps(gapBlock, { onlyDifficult: false, questionResults })} />,
    );
    expect(idsWithin(all.container, SELECTS, 'gap-select-')).toEqual(ALL_IDS);
    expect(idsWithin(all.container, CARDS, 'gap-card-')).toEqual(ALL_IDS);
    all.unmount();

    const filtered = render(
      <TeachView {...teachProps(gapBlock, { onlyDifficult: true, questionResults })} />,
    );
    expect(idsWithin(filtered.container, SELECTS, 'gap-select-')).toEqual(DIFFICULT_IDS);
    expect(idsWithin(filtered.container, CARDS, 'gap-card-')).toEqual(DIFFICULT_IDS);
    expect(screen.getByTestId('gap-placeholder-38')).toBeInTheDocument();
    expect(screen.getByTestId('gap-placeholder-39')).toBeInTheDocument();
    expect(screen.queryByTestId('gap-placeholder-36')).toBeNull();
    expect(screen.queryByTestId('gap-placeholder-37')).toBeNull();
    expect(screen.queryByTestId('gap-blank-gap-3')).toBeNull();
    expect(screen.queryByTestId('gap-empty')).toBeNull();
    filtered.unmount();

    render(
      <TeachView
        {...teachProps(gapBlock, { onlyDifficult: true, questionResults: allMasteredResults })}
      />,
    );
    expect(screen.queryAllByTestId(/^gap-select-/)).toHaveLength(0);
    expect(screen.queryAllByTestId(/^gap-card-/)).toHaveLength(0);
    expect(screen.getByTestId('gap-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('gap-analysis-list')).toBeNull();
    expect(screen.queryByTestId('gap-option-A')).toBeNull();
    expect(screen.getByTestId('gap-placeholder-36')).toBeInTheDocument();
    expect(screen.getByTestId('gap-placeholder-39')).toBeInTheDocument();
  });

  it('PrintView prints exactly the visible gaps and honours includeAnswers', () => {
    const PrintView = plugin.PrintView;
    const filtered = render(
      <PrintView
        {...printProps(gapBlock, { onlyDifficult: true, questionResults, includeAnswers: false })}
      />,
    );
    expect(idsWithin(filtered.container, PRINT_BLANKS, 'gap-print-blank-')).toEqual(DIFFICULT_IDS);
    expect(
      idsWithin(filtered.container, '[data-testid^="gap-print-answer-"]', 'gap-print-answer-'),
    ).toEqual([]);
    expect(screen.getByTestId('gap-print-placeholder-38')).toBeInTheDocument();
    expect(screen.getByTestId('gap-print-placeholder-39')).toBeInTheDocument();
    expect(screen.queryByTestId('gap-print-answers')).toBeNull();

    filtered.rerender(
      <PrintView
        {...printProps(gapBlock, { onlyDifficult: true, questionResults, includeAnswers: true })}
      />,
    );
    expect(
      idsWithin(filtered.container, '[data-testid^="gap-print-answer-"]', 'gap-print-answer-'),
    ).toEqual(DIFFICULT_IDS);
    filtered.unmount();

    render(
      <PrintView
        {...printProps(gapBlock, {
          onlyDifficult: true,
          questionResults: allMasteredResults,
          includeAnswers: true,
        })}
      />,
    );
    expect(screen.queryAllByTestId(/^gap-print-blank-/)).toHaveLength(0);
    expect(screen.queryAllByTestId(/^gap-print-answer-/)).toHaveLength(0);
    expect(screen.getByTestId('gap-empty')).toBeInTheDocument();
    expect(screen.getByTestId('gap-print-passage')).toBeInTheDocument();
    expect(screen.getByTestId('gap-print-placeholder-36')).toBeInTheDocument();
    expect(screen.getByTestId('gap-print-placeholder-39')).toBeInTheDocument();
    expect(screen.queryByTestId('gap-print-options')).toBeNull();
    expect(screen.queryByTestId('gap-print-answers')).toBeNull();
  });
});
