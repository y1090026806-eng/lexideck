import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { GapMatchingPrintView } from '../PrintView';
import { OPTION_C, OPTION_E, P1_EN, gapBlockFixture, printProps } from './fixtures';

afterEach(cleanup);

describe('GapMatchingPrintView', () => {
  it('renders a compact A4 article with numbered blanks and options and no answers by default', () => {
    render(<GapMatchingPrintView {...printProps()} />);

    const article = screen.getByTestId('gap-print');
    expect(article).toHaveAttribute('data-a4', 'true');
    expect(article.className).toContain('max-w-[210mm]');
    expect(screen.getByTestId('gap-print-title').textContent).toBe(gapBlockFixture.title);
    expect(screen.queryByTestId('gap-empty')).not.toBeInTheDocument();
    expect(screen.queryByTestId('gap-print-answers')).not.toBeInTheDocument();
    expect(screen.queryByTestId('gap-print-answer-gap-1')).not.toBeInTheDocument();

    const p1 = screen.getByTestId('gap-print-paragraph-p1');
    const p2 = screen.getByTestId('gap-print-paragraph-p2');
    expect(p1.textContent).toContain('However, the benefits of reading are clear.');
    expect(p1.textContent).toContain('Many students still prefer screens.');
    expect(p1.textContent).toContain('(36)____');
    expect(p2.textContent).toContain('(37)____');
    expect(screen.queryByTestId('gap-print-placeholder-36')).not.toBeInTheDocument();
    expect(screen.queryByTestId('gap-print-placeholder-37')).not.toBeInTheDocument();

    // English paragraphs and options stay clickable word-by-word tokens.
    expect(within(p1).getAllByTestId('clickable-text')).toHaveLength(2);
    expect(within(p2).getAllByTestId('clickable-text')).toHaveLength(2);
    expect(within(p1).getAllByTestId('clickable-text')[0]?.textContent).toBe(
      'However, the benefits of reading are clear. ',
    );
    expect(p1.textContent).not.toBe(P1_EN);

    const options = screen.getByTestId('gap-print-options');
    expect(within(options).getAllByTestId(/^gap-print-option-[A-G]$/)).toHaveLength(7);
    const optionC = screen.getByTestId('gap-print-option-C');
    expect(optionC.textContent).toContain('C.');
    expect(within(optionC).getByTestId('clickable-text').textContent).toBe(OPTION_C);
    expect(screen.getByTestId('gap-print-option-A').textContent).toContain('A.');
    expect(screen.getByTestId('gap-print-option-G').textContent).toContain('G.');
  });

  it('adds the answer key with option text, tag, signals and analysis only when includeAnswers is true', () => {
    render(<GapMatchingPrintView {...printProps({ includeAnswers: true })} />);

    expect(screen.getByTestId('gap-print-answers').textContent).toContain('答案与解析');
    expect(screen.getAllByTestId(/^gap-print-answer-gap-/)).toHaveLength(2);

    const answer1 = screen.getByTestId('gap-print-answer-gap-1');
    expect(answer1.textContent).toContain('第 36 题');
    expect(answer1.textContent).toContain('答案：C');
    expect(answer1.textContent).toContain(OPTION_C);
    expect(answer1.textContent).toContain('考点：语篇衔接（七选五）');
    expect(answer1.textContent).toContain('衔接信号：');
    expect(answer1.textContent).toContain('however');
    expect(answer1.textContent).toContain('moreover');
    expect(answer1.textContent).toContain('解析：');
    expect(answer1.textContent).toContain(gapBlockFixture.gaps[0]?.analysis ?? '');
    expect(within(answer1).getAllByTestId('clickable-text')).toHaveLength(4);

    const answer2 = screen.getByTestId('gap-print-answer-gap-2');
    expect(answer2.textContent).toContain('第 37 题');
    expect(answer2.textContent).toContain('答案：E');
    expect(answer2.textContent).toContain(OPTION_E);
    expect(answer2.textContent).toContain('in addition');
    expect(answer2.textContent).toContain('therefore');
    expect(answer2.textContent).toContain(gapBlockFixture.gaps[1]?.analysis ?? '');
    expect(within(answer2).getAllByTestId('clickable-text')).toHaveLength(4);

    // Answers never appear in the paragraph body itself.
    expect(screen.getByTestId('gap-print-paragraph-p1').textContent).not.toContain(OPTION_C);
  });

  it('onlyDifficult filters numbered blanks and the answer key while hidden gaps stay static blanks', () => {
    render(
      <GapMatchingPrintView
        {...printProps({
          onlyDifficult: true,
          includeAnswers: true,
          questionResults: {
            'gap-1': { difficulty: 'critical' },
            'gap-2': { difficulty: 'mastered' },
          },
        })}
      />,
    );

    expect(screen.queryByTestId('gap-empty')).not.toBeInTheDocument();
    expect(screen.getByTestId('gap-print-blank-gap-1').textContent).toContain('(36)');
    expect(screen.getByTestId('gap-print-blank-gap-1').textContent).toContain('____');
    expect(screen.queryByTestId('gap-print-blank-gap-2')).not.toBeInTheDocument();
    expect(screen.getByTestId('gap-print-placeholder-37').textContent).toBe('____');
    expect(screen.queryByTestId('gap-print-placeholder-36')).not.toBeInTheDocument();

    const p2 = screen.getByTestId('gap-print-paragraph-p2');
    expect(p2.textContent).toContain('____');
    expect(p2.textContent).not.toContain('(37)');
    // The whole option bank is still printed for the visible question.
    expect(within(screen.getByTestId('gap-print-options')).getAllByTestId(/^gap-print-option-/))
      .toHaveLength(7);

    expect(screen.getByTestId('gap-print-answers')).toBeInTheDocument();
    expect(screen.getAllByTestId(/^gap-print-answer-gap-/)).toHaveLength(1);
    expect(screen.getByTestId('gap-print-answer-gap-1')).toBeInTheDocument();
    expect(screen.queryByTestId('gap-print-answer-gap-2')).not.toBeInTheDocument();
  });

  it('keeps a warning-rated gap when onlyDifficult is on', () => {
    render(
      <GapMatchingPrintView
        {...printProps({
          onlyDifficult: true,
          includeAnswers: true,
          questionResults: {
            'gap-1': { difficulty: 'mastered' },
            'gap-2': { difficulty: 'warning', accuracyRate: 42 },
          },
        })}
      />,
    );

    expect(screen.queryByTestId('gap-print-blank-gap-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('gap-print-placeholder-36')).toBeInTheDocument();
    expect(screen.getByTestId('gap-print-blank-gap-2').textContent).toContain('(37)');
    expect(screen.getByTestId('gap-print-answer-gap-2').textContent).toContain('第 37 题');
    expect(screen.queryByTestId('gap-print-answer-gap-1')).not.toBeInTheDocument();
  });

  it('shows the empty state when onlyDifficult hides every gap', () => {
    render(
      <GapMatchingPrintView
        {...printProps({ onlyDifficult: true, includeAnswers: true, questionResults: {} })}
      />,
    );

    expect(screen.getByTestId('gap-empty').textContent).toContain('当前筛选下没有可打印的题目');
    expect(screen.getByTestId('gap-print-title').textContent).toBe(gapBlockFixture.title);
    expect(screen.getByTestId('gap-print-passage')).toBeInTheDocument();
    expect(screen.getByTestId('gap-print-placeholder-36').textContent).toBe('____');
    expect(screen.getByTestId('gap-print-placeholder-37').textContent).toBe('____');
    expect(screen.queryByTestId('gap-print-blank-gap-1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('gap-print-blank-gap-2')).not.toBeInTheDocument();
    expect(screen.queryByTestId('gap-print-options')).not.toBeInTheDocument();
    expect(screen.queryByTestId('gap-print-answers')).not.toBeInTheDocument();
    expect(screen.queryByTestId('gap-print-answer-gap-1')).not.toBeInTheDocument();
  });
});
