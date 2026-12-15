import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PrintView } from '../index';
import {
  B1_CLUE,
  B2_CLUE,
  TITLE,
  blankAt,
  makeChoiceBlock,
  makeParagraph,
  makePrintProps,
  makeResults,
} from './fixtures';

afterEach(cleanup);

function renderPrint(overrides: Parameters<typeof makePrintProps>[0] = {}) {
  return render(<PrintView {...makePrintProps(overrides)} />);
}

describe('PrintView', () => {
  it('renders a compact A4 handout with numbered blanks and A-D options, without answers', () => {
    renderPrint();
    const root = screen.getByTestId('choice-print');
    expect(root).toHaveAttribute('data-a4', 'true');
    expect(root).toHaveAttribute('data-include-answers', 'false');
    expect(screen.getByTestId('choice-print-title')).toHaveTextContent(TITLE);
    expect(screen.getByTestId('choice-print-passage')).toBeInTheDocument();
    expect(screen.getByTestId('choice-print-paragraph-p1')).toBeInTheDocument();
    expect(screen.getByTestId('choice-print-paragraph-p2')).toBeInTheDocument();
    expect(screen.queryByTestId('choice-empty')).not.toBeInTheDocument();

    // Numbered blanks inside the passage: `(21) ____`, `(22) ____`, `(23) ____`.
    for (const [id, number] of [
      ['b1', '21'],
      ['b2', '22'],
      ['b3', '23'],
    ] as const) {
      const blank = screen.getByTestId(`choice-print-blank-${id}`);
      expect(blank).toHaveAttribute('data-blank-number', number);
      expect(screen.getByTestId(`choice-print-blank-number-${id}`)).toHaveTextContent(
        `(${number})`,
      );
      expect(within(blank).getByText('____')).toBeInTheDocument();
    }

    // Options block: one row per visible blank, English only without answers.
    expect(screen.getByTestId('choice-print-options')).toBeInTheDocument();
    const rowB1 = screen.getByTestId('choice-print-options-b1');
    expect(rowB1).toHaveTextContent('(21)');
    expect(within(rowB1).getByTestId('choice-print-option-b1-A')).toHaveTextContent('A.');
    expect(within(rowB1).getByTestId('choice-print-option-b1-A')).toHaveTextContent('tired');
    expect(within(rowB1).getByTestId('choice-print-option-b1-B')).toHaveTextContent('nervous');
    expect(within(rowB1).getByTestId('choice-print-option-b1-C')).toHaveTextContent('excited');
    expect(within(rowB1).getByTestId('choice-print-option-b1-D')).toHaveTextContent('calm');
    expect(within(rowB1).getByTestId('choice-print-option-b1-A')).not.toHaveTextContent('疲惫的');
    // An option without a zh gloss never renders empty parentheses.
    const optionB2 = screen.getByTestId('choice-print-option-b2-B');
    expect(optionB2).toHaveTextContent('B.');
    expect(optionB2).toHaveTextContent('impossible');
    expect(optionB2).not.toHaveTextContent('（');
    expect(screen.getByTestId('choice-print-options-b3')).toHaveTextContent('(23)');

    // Answers, clues and glosses stay hidden unless includeAnswers is on.
    expect(screen.queryByTestId('choice-print-answers')).not.toBeInTheDocument();
    expect(screen.queryByTestId('choice-print-answer-b1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('choice-print-clue-b1')).not.toBeInTheDocument();
    expect(screen.queryByText(/答案：/)).not.toBeInTheDocument();
    expect(screen.queryByText('答案与线索')).not.toBeInTheDocument();
    expect(screen.queryByText('（紧张的）')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'breathe' })).not.toBeInTheDocument();
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.queryAllByRole('combobox')).toHaveLength(0);
  });

  it('prints answers, option meanings and clues when includeAnswers is on', () => {
    renderPrint({ includeAnswers: true });
    expect(screen.getByTestId('choice-print')).toHaveAttribute('data-include-answers', 'true');
    expect(screen.getByTestId('choice-print-answers')).toBeInTheDocument();
    expect(screen.getByText('答案与线索')).toBeInTheDocument();

    // Option glosses join the option rows in answer mode.
    expect(screen.getByTestId('choice-print-option-b1-A')).toHaveTextContent('（疲惫的）');
    expect(screen.getByTestId('choice-print-option-b1-B')).toHaveTextContent('（紧张的）');
    expect(screen.getByTestId('choice-print-option-b2-B')).not.toHaveTextContent('（');

    const answerB1 = screen.getByTestId('choice-print-answer-b1');
    expect(answerB1).toHaveTextContent('第 21 题');
    expect(answerB1).toHaveTextContent('答案：B');
    expect(answerB1).toHaveTextContent('nervous');
    expect(answerB1).toHaveTextContent('（紧张的）');
    expect(answerB1).toHaveTextContent('考点：语境词义辨析（完形）');
    const clueB1 = screen.getByTestId('choice-print-clue-b1');
    expect(clueB1).toHaveTextContent('线索：');
    expect(clueB1).toHaveTextContent(B1_CLUE);

    const answerB2 = screen.getByTestId('choice-print-answer-b2');
    expect(answerB2).toHaveTextContent('第 22 题');
    expect(answerB2).toHaveTextContent('答案：C');
    expect(answerB2).toHaveTextContent('important');
    expect(answerB2).toHaveTextContent('（重要的）');
    expect(answerB2).toHaveTextContent('考点：推理判断');
    expect(screen.getByTestId('choice-print-clue-b2')).toHaveTextContent(B2_CLUE);

    // b3 has no clue: the clue row falls back to a dash.
    const answerB3 = screen.getByTestId('choice-print-answer-b3');
    expect(answerB3).toHaveTextContent('第 23 题');
    expect(answerB3).toHaveTextContent('答案：A');
    expect(answerB3).toHaveTextContent('Although');
    expect(answerB3).toHaveTextContent('（尽管）');
    expect(answerB3).toHaveTextContent('考点：功能词（介/冠/连/代）');
    expect(screen.getByTestId('choice-print-clue-b3')).toHaveTextContent('线索：—');

    // The answer key prints one item per visible blank, in blank order.
    const answers = screen.getByTestId('choice-print-answers');
    expect(Array.from(answers.querySelectorAll('[data-testid^="choice-print-answer-"]')).map((node) => node.getAttribute('data-blank-id'))).toEqual([
      'b1',
      'b2',
      'b3',
    ]);
  });

  it('keeps ClickableText word tokens in the passage and option rows', () => {
    renderPrint();
    const p1 = screen.getByTestId('choice-print-paragraph-p1');
    const tokens = Array.from(p1.querySelectorAll('[data-testid="word-token"]')).map(
      (token) => token.textContent,
    );
    expect(tokens).toContain('speech');
    expect(tokens).toContain('calm');
    // `____` placeholders and `(21)` numbers are not word tokens.
    expect(tokens).not.toContain('____');
    expect(tokens).not.toContain('21');
    expect(screen.getByRole('button', { name: 'speech' })).toBeInTheDocument();
    // Options render English through the same word engine.
    expect(
      within(screen.getByTestId('choice-print-option-b1-A')).getByRole('button', {
        name: 'tired',
      }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('choice-print-paragraph-p2')).toHaveTextContent('talk');
  });

  it('numbers only visible blanks under onlyDifficult and leaves hidden ones as plain blanks', () => {
    const questionResults = makeResults([
      ['b1', 'critical'],
      ['b2', 'warning'],
      ['b3', 'mastered'],
    ]);
    renderPrint({ onlyDifficult: true, questionResults, includeAnswers: true });

    expect(screen.getByTestId('choice-print-blank-b1')).toBeInTheDocument();
    expect(screen.getByTestId('choice-print-blank-b2')).toBeInTheDocument();
    expect(screen.queryByTestId('choice-print-blank-b3')).not.toBeInTheDocument();
    const hidden = screen.getByTestId('choice-print-placeholder-23');
    expect(hidden).toHaveTextContent('____');
    expect(hidden).not.toHaveAttribute('data-blank-id');

    expect(screen.getByTestId('choice-print-options-b1')).toBeInTheDocument();
    expect(screen.getByTestId('choice-print-options-b2')).toBeInTheDocument();
    expect(screen.queryByTestId('choice-print-options-b3')).not.toBeInTheDocument();
    expect(screen.getByTestId('choice-print-answer-b1')).toBeInTheDocument();
    expect(screen.getByTestId('choice-print-answer-b2')).toBeInTheDocument();
    expect(screen.queryByTestId('choice-print-answer-b3')).not.toBeInTheDocument();
    expect(screen.queryByText('（尽管）')).not.toBeInTheDocument();
    expect(screen.queryByTestId('choice-print-clue-b3')).not.toBeInTheDocument();
  });

  it('shows an empty state and no numbered questions when the filter hides everything', () => {
    const questionResults = makeResults([
      ['b1', 'mastered'],
      ['b2', 'mastered'],
      ['b3', 'mastered'],
    ]);
    renderPrint({ onlyDifficult: true, questionResults, includeAnswers: true });

    const empty = screen.getByTestId('choice-empty');
    expect(empty).toHaveAttribute('role', 'status');
    expect(empty).toHaveTextContent('当前筛选下没有可打印的题目。');
    expect(screen.queryByTestId('choice-print-options')).not.toBeInTheDocument();
    expect(screen.queryByTestId('choice-print-answers')).not.toBeInTheDocument();
    for (const id of ['b1', 'b2', 'b3']) {
      expect(screen.queryByTestId(`choice-print-blank-${id}`)).not.toBeInTheDocument();
      expect(screen.queryByTestId(`choice-print-answer-${id}`)).not.toBeInTheDocument();
    }
    for (const number of ['21', '22', '23']) {
      expect(screen.getByTestId(`choice-print-placeholder-${number}`)).toHaveTextContent('____');
    }
    // The passage itself is still printable, with unnumbered blanks only.
    const passage = screen.getByTestId('choice-print-paragraph-p1');
    expect(passage).toHaveTextContent('I felt');
    expect(passage).toHaveTextContent('before the speech');
    expect(passage).not.toHaveTextContent('(21)');
    expect(passage).not.toHaveTextContent('(22)');
    expect(screen.getByTestId('choice-print-title')).toHaveTextContent(TITLE);
  });

  it('keeps orphan tokens unnumbered and does not invent questions for them', () => {
    const base = makeChoiceBlock();
    const block = makeChoiceBlock({
      paragraphs: [makeParagraph('p1', 'I felt {{21}} before the {{99}} speech.')],
      blanks: [blankAt(base, 0)],
    });
    renderPrint({ block, includeAnswers: true });
    expect(screen.getByTestId('choice-print-blank-b1')).toBeInTheDocument();
    expect(screen.getByTestId('choice-print-placeholder-99')).toHaveTextContent('____');
    expect(screen.queryByTestId('choice-print-options-b2')).not.toBeInTheDocument();
    expect(screen.queryByTestId('choice-print-options-b3')).not.toBeInTheDocument();
    expect(screen.getByTestId('choice-print-answer-b1')).toHaveTextContent('第 21 题');
    expect(screen.queryByText(/第 99 题/)).not.toBeInTheDocument();
    expect(screen.getByTestId('choice-print-paragraph-p1')).toHaveTextContent('before the');
    expect(screen.getByTestId('choice-print-paragraph-p1')).not.toHaveTextContent('(99)');
  });
});
