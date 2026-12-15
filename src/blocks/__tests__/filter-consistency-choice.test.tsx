import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  allMasteredResults,
  choiceBlock,
  printProps,
  questionResults,
  teachProps,
} from './fixtures';
import { corePlugin, idsWithin, stepContext } from './helpers';

afterEach(cleanup);

const plugin = corePlugin('inline_choice');
const ALL_IDS = ['choice-b1', 'choice-b2', 'choice-b3', 'choice-b4'];
const DIFFICULT_IDS = ['choice-b1', 'choice-b2'];
const SELECTS = 'select[data-testid^="choice-select-"]';
const CARDS = 'article[data-testid^="choice-card-"]';
const PRINT_BLANKS = 'span[data-testid^="choice-print-blank-"][data-blank-id]';

describe('inline_choice filter consistency', () => {
  it('getStepTargets follows isQuestionVisible and maps blanks to paragraphs', () => {
    expect(
      plugin
        .getStepTargets(choiceBlock, stepContext(false, questionResults))
        .map((target) => target.questionId),
    ).toEqual(ALL_IDS);
    expect(
      plugin
        .getStepTargets(choiceBlock, stepContext(false, questionResults))
        .map((target) => target.paragraphId),
    ).toEqual(['p1', 'p1', 'p2', 'p3']);

    const difficult = plugin.getStepTargets(choiceBlock, stepContext(true, questionResults));
    expect(difficult.map((target) => target.questionId)).toEqual(DIFFICULT_IDS);
    expect(difficult.map((target) => target.paragraphId)).toEqual(['p1', 'p1']);

    expect(plugin.getStepTargets(choiceBlock, stepContext(true, allMasteredResults))).toEqual([]);
  });

  it('TeachView renders exactly the blanks returned by getStepTargets', () => {
    const TeachView = plugin.TeachView;
    const all = render(
      <TeachView {...teachProps(choiceBlock, { onlyDifficult: false, questionResults })} />,
    );
    expect(idsWithin(all.container, SELECTS, 'choice-select-')).toEqual(ALL_IDS);
    expect(idsWithin(all.container, CARDS, 'choice-card-')).toEqual(ALL_IDS);
    all.unmount();

    const filtered = render(
      <TeachView {...teachProps(choiceBlock, { onlyDifficult: true, questionResults })} />,
    );
    expect(idsWithin(filtered.container, SELECTS, 'choice-select-')).toEqual(DIFFICULT_IDS);
    expect(idsWithin(filtered.container, CARDS, 'choice-card-')).toEqual(DIFFICULT_IDS);
    expect(screen.getByTestId('choice-placeholder-23')).toBeInTheDocument();
    expect(screen.getByTestId('choice-placeholder-24')).toBeInTheDocument();
    expect(screen.queryByTestId('choice-placeholder-21')).toBeNull();
    expect(screen.queryByTestId('choice-placeholder-22')).toBeNull();
    expect(screen.queryByTestId('choice-blank-choice-b3')).toBeNull();
    expect(screen.queryByTestId('choice-empty')).toBeNull();
    filtered.unmount();

    render(
      <TeachView
        {...teachProps(choiceBlock, { onlyDifficult: true, questionResults: allMasteredResults })}
      />,
    );
    expect(screen.queryAllByTestId(/^choice-select-/)).toHaveLength(0);
    expect(screen.queryAllByTestId(/^choice-card-/)).toHaveLength(0);
    expect(screen.getByTestId('choice-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('choice-analysis-list')).toBeNull();
    expect(screen.getByTestId('choice-passage')).toBeInTheDocument();
    expect(screen.getByTestId('choice-placeholder-21')).toBeInTheDocument();
    expect(screen.getByTestId('choice-placeholder-24')).toBeInTheDocument();
  });

  it('PrintView prints exactly the visible blanks and honours includeAnswers', () => {
    const PrintView = plugin.PrintView;
    const filtered = render(
      <PrintView
        {...printProps(choiceBlock, { onlyDifficult: true, questionResults, includeAnswers: false })}
      />,
    );
    expect(idsWithin(filtered.container, PRINT_BLANKS, 'choice-print-blank-')).toEqual(
      DIFFICULT_IDS,
    );
    expect(
      idsWithin(filtered.container, '[data-testid^="choice-print-answer-"]', 'choice-print-answer-'),
    ).toEqual([]);
    expect(screen.getByTestId('choice-print-placeholder-23')).toBeInTheDocument();
    expect(screen.getByTestId('choice-print-placeholder-24')).toBeInTheDocument();
    expect(screen.queryByTestId('choice-print-answers')).toBeNull();

    filtered.rerender(
      <PrintView
        {...printProps(choiceBlock, { onlyDifficult: true, questionResults, includeAnswers: true })}
      />,
    );
    expect(
      idsWithin(filtered.container, '[data-testid^="choice-print-answer-"]', 'choice-print-answer-'),
    ).toEqual(DIFFICULT_IDS);
    filtered.unmount();

    render(
      <PrintView
        {...printProps(choiceBlock, {
          onlyDifficult: true,
          questionResults: allMasteredResults,
          includeAnswers: true,
        })}
      />,
    );
    expect(screen.queryAllByTestId(/^choice-print-blank-/)).toHaveLength(0);
    expect(screen.queryAllByTestId(/^choice-print-answer-/)).toHaveLength(0);
    expect(screen.getByTestId('choice-empty')).toBeInTheDocument();
    expect(screen.getByTestId('choice-print-passage')).toBeInTheDocument();
    expect(screen.getByTestId('choice-print-placeholder-21')).toBeInTheDocument();
    expect(screen.getByTestId('choice-print-placeholder-24')).toBeInTheDocument();
    expect(screen.queryByTestId('choice-print-options')).toBeNull();
    expect(screen.queryByTestId('choice-print-answers')).toBeNull();
  });
});
