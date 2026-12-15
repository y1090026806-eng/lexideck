import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ReadingPrintView } from '../PrintView';
import {
  allMasteredResults,
  blockWith,
  printProps,
  questionResults,
  readingBlock,
} from './fixtures';

afterEach(cleanup);

function clickableTexts(root: HTMLElement): string[] {
  return within(root)
    .getAllByTestId('clickable-text')
    .map((node) => node.textContent ?? '');
}

describe('ReadingPrintView · student handout (no answers)', () => {
  it('prints the passage and all questions with ClickableText and no answer leaks', () => {
    render(<ReadingPrintView {...printProps()} />);
    const root = screen.getByTestId('reading-print');
    expect(root).toHaveAttribute('data-include-answers', 'false');
    expect(root).toHaveTextContent(readingBlock.title);
    expect(root).toHaveTextContent('阅读理解 · 4 题');
    expect(root).toHaveTextContent('不含答案');

    const passage = screen.getByTestId('print-passage');
    expect(clickableTexts(passage)).toEqual(
      readingBlock.paragraphs.map((paragraph) => paragraph.en),
    );
    expect(screen.getByTestId('print-questions').children).toHaveLength(4);

    for (const item of readingBlock.questions) {
      const node = screen.getByTestId(`print-question-${item.id}`);
      expect(within(node).getByText(`${item.number}.`)).toBeInTheDocument();
      expect(clickableTexts(node)[0]).toBe(item.stem);
      for (const option of item.options) {
        const optionNode = within(node).getByTestId(`print-option-${item.id}-${option.label}`);
        expect(within(optionNode).getByTestId('clickable-text').textContent).toBe(option.text);
      }
      expect(within(node).queryByTestId(`print-answer-${item.id}`)).not.toBeInTheDocument();
      expect(within(node).queryByText('答案：')).not.toBeInTheDocument();
    }

    // No analysis text or answer markers anywhere in the handout.
    expect(root.textContent).not.toContain('The first paragraph says');
    expect(root.textContent).not.toContain('答案：');
    expect(root.textContent).not.toContain('解析：');
    expect(root.textContent).not.toContain('规律：');
  });
});

describe('ReadingPrintView · teacher copy (with answers)', () => {
  it('prints answer, analysis, distractor breakdowns and takeaway through ClickableText', () => {
    render(<ReadingPrintView {...printProps({ includeAnswers: true })} />);
    const root = screen.getByTestId('reading-print');
    expect(root).toHaveAttribute('data-include-answers', 'true');
    expect(root).toHaveTextContent('含答案与解析');

    const q1 = readingBlock.questions[0]!;
    const q1Card = screen.getByTestId('print-question-q-1');
    const q1Answer = within(q1Card).getByTestId('print-answer-q-1');
    expect(q1Answer.textContent).toContain('答案：A');
    expect(q1Answer).toHaveTextContent('解析：');
    expect(q1Answer).toHaveTextContent('干扰项：');
    expect(q1Answer).toHaveTextContent('规律：');
    expect(clickableTexts(q1Answer)).toEqual([
      q1.analysis.whyCorrect,
      ...q1.analysis.distractors.map((item) => item.reason),
      q1.analysis.takeaway,
    ]);

    // q3 has no distractors, q4 has no takeaway: those rows are omitted.
    const q3Answer = within(screen.getByTestId('print-question-q-3')).getByTestId('print-answer-q-3');
    expect(within(q3Answer).queryByText('干扰项：')).not.toBeInTheDocument();
    expect(within(q3Answer).getByText('规律：')).toBeInTheDocument();

    const q4 = readingBlock.questions[3]!;
    const q4Answer = within(screen.getByTestId('print-question-q-4')).getByTestId('print-answer-q-4');
    expect(q4Answer.textContent).toContain('答案：C');
    expect(within(q4Answer).queryByText('规律：')).not.toBeInTheDocument();
    expect(clickableTexts(q4Answer)).toEqual([
      q4.analysis.whyCorrect,
      ...q4.analysis.distractors.map((item) => item.reason),
    ]);
  });
});

describe('ReadingPrintView · onlyDifficult and empty states', () => {
  it('filters the printed questions by onlyDifficult and marks the subset', () => {
    render(
      <ReadingPrintView
        {...printProps({ onlyDifficult: true, questionResults, includeAnswers: true })}
      />,
    );
    const root = screen.getByTestId('reading-print');
    expect(root).toHaveTextContent('阅读理解 · 2 题');
    expect(root).toHaveTextContent('仅错题（🔴🟡）');
    expect(screen.getByTestId('print-question-q-1')).toBeInTheDocument();
    expect(screen.getByTestId('print-question-q-2')).toBeInTheDocument();
    expect(screen.queryByTestId('print-question-q-3')).not.toBeInTheDocument();
    expect(screen.queryByTestId('print-question-q-4')).not.toBeInTheDocument();
    expect(screen.getByTestId('print-answer-q-1')).toBeInTheDocument();
    expect(screen.queryByTestId('print-answer-q-3')).not.toBeInTheDocument();
  });

  it('prints an empty state instead of a blank sheet when nothing is visible', () => {
    render(
      <ReadingPrintView
        {...printProps({ onlyDifficult: true, questionResults: allMasteredResults })}
      />,
    );
    const empty = screen.getByTestId('reading-empty');
    expect(empty).toHaveAttribute('data-empty-reason', 'only-difficult');
    expect(empty).toHaveTextContent('本节暂无错题');
    expect(document.querySelector('[data-testid^="print-question-"]')).toBeNull();
    expect(screen.queryByTestId('print-questions')).not.toBeInTheDocument();
    expect(screen.queryByTestId('print-passage')).not.toBeInTheDocument();

    cleanup();
    render(
      <ReadingPrintView
        {...printProps({ block: blockWith({ questions: [] }), onlyDifficult: true })}
      />,
    );
    const noQuestions = screen.getByTestId('reading-empty');
    expect(noQuestions).toHaveAttribute('data-empty-reason', 'no-questions');
    expect(noQuestions).toHaveTextContent('本段暂无题目');
    expect(screen.queryByTestId('reading-print')).toBeInTheDocument();
  });
});
