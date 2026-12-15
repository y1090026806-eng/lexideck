import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  allMasteredResults,
  fillBlock,
  printProps,
  questionResults,
  teachProps,
} from './fixtures';
import { corePlugin, idsWithin, stepContext } from './helpers';

afterEach(cleanup);

const plugin = corePlugin('inline_fill');
const ALL_IDS = ['fill-b1', 'fill-b2', 'fill-b3', 'fill-b4'];
const DIFFICULT_IDS = ['fill-b1', 'fill-b2'];
const INPUTS = 'input[data-testid^="fill-input-"]';
const CARDS = 'article[data-testid^="fill-card-"]';
const PRINT_BLANKS = 'span[data-testid^="fill-print-blank-"]';

describe('inline_fill filter consistency', () => {
  it('getStepTargets follows isQuestionVisible and maps blanks to paragraphs', () => {
    expect(
      plugin
        .getStepTargets(fillBlock, stepContext(false, questionResults))
        .map((target) => target.questionId),
    ).toEqual(ALL_IDS);
    expect(
      plugin
        .getStepTargets(fillBlock, stepContext(false, questionResults))
        .map((target) => target.paragraphId),
    ).toEqual(['p1', 'p1', 'p2', 'p3']);

    const difficult = plugin.getStepTargets(fillBlock, stepContext(true, questionResults));
    expect(difficult.map((target) => target.questionId)).toEqual(DIFFICULT_IDS);
    expect(difficult.map((target) => target.paragraphId)).toEqual(['p1', 'p1']);

    expect(plugin.getStepTargets(fillBlock, stepContext(true, allMasteredResults))).toEqual([]);
  });

  it('TeachView renders exactly the blanks returned by getStepTargets', () => {
    const TeachView = plugin.TeachView;
    const all = render(
      <TeachView {...teachProps(fillBlock, { onlyDifficult: false, questionResults })} />,
    );
    expect(idsWithin(all.container, INPUTS, 'fill-input-')).toEqual(ALL_IDS);
    expect(idsWithin(all.container, CARDS, 'fill-card-')).toEqual(ALL_IDS);
    all.unmount();

    const filtered = render(
      <TeachView {...teachProps(fillBlock, { onlyDifficult: true, questionResults })} />,
    );
    expect(idsWithin(filtered.container, INPUTS, 'fill-input-')).toEqual(DIFFICULT_IDS);
    expect(idsWithin(filtered.container, CARDS, 'fill-card-')).toEqual(DIFFICULT_IDS);
    expect(screen.getByTestId('fill-placeholder-fill-b3')).toBeInTheDocument();
    expect(screen.getByTestId('fill-placeholder-fill-b4')).toBeInTheDocument();
    expect(screen.queryByTestId('fill-placeholder-fill-b1')).toBeNull();
    expect(screen.queryByTestId('fill-input-fill-b3')).toBeNull();
    expect(screen.queryByTestId('fill-hint-fill-b3')).toBeNull();
    expect(screen.queryByTestId('fill-empty')).toBeNull();
    filtered.unmount();

    render(
      <TeachView
        {...teachProps(fillBlock, { onlyDifficult: true, questionResults: allMasteredResults })}
      />,
    );
    expect(screen.queryAllByTestId(/^fill-input-/)).toHaveLength(0);
    expect(screen.queryAllByTestId(/^fill-card-/)).toHaveLength(0);
    expect(screen.getByTestId('fill-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('fill-paragraphs')).toBeNull();
    expect(screen.queryByTestId('fill-cards')).toBeNull();
  });

  it('PrintView prints exactly the visible blanks and honours includeAnswers', () => {
    const PrintView = plugin.PrintView;
    const filtered = render(
      <PrintView
        {...printProps(fillBlock, { onlyDifficult: true, questionResults, includeAnswers: false })}
      />,
    );
    expect(idsWithin(filtered.container, PRINT_BLANKS, 'fill-print-blank-')).toEqual(
      DIFFICULT_IDS,
    );
    expect(
      idsWithin(filtered.container, 'div[data-testid^="fill-print-answer-"]', 'fill-print-answer-'),
    ).toEqual([]);
    expect(screen.getByTestId('fill-print-placeholder-38')).toBeInTheDocument();
    expect(screen.getByTestId('fill-print-placeholder-39')).toBeInTheDocument();
    expect(screen.queryByTestId('fill-print-answers')).toBeNull();

    filtered.rerender(
      <PrintView
        {...printProps(fillBlock, { onlyDifficult: true, questionResults, includeAnswers: true })}
      />,
    );
    expect(
      idsWithin(filtered.container, 'div[data-testid^="fill-print-answer-"]', 'fill-print-answer-'),
    ).toEqual(DIFFICULT_IDS);
    filtered.unmount();

    render(
      <PrintView
        {...printProps(fillBlock, {
          onlyDifficult: true,
          questionResults: allMasteredResults,
          includeAnswers: true,
        })}
      />,
    );
    expect(screen.queryAllByTestId(/^fill-print-blank-/)).toHaveLength(0);
    expect(screen.queryAllByTestId(/^fill-print-answer-/)).toHaveLength(0);
    expect(screen.getByTestId('fill-print-empty')).toBeInTheDocument();
    expect(screen.getByTestId('fill-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('fill-print-paragraphs')).toBeNull();
    expect(screen.queryByTestId('fill-print-answers')).toBeNull();
  });
});
