import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { GapMatchingTeachView } from '../TeachView';
import {
  OPTION_B,
  OPTION_C,
  OPTION_E,
  gapBlockFixture,
  makeGapBlock,
  teachProps,
} from './fixtures';

afterEach(cleanup);

function selectGap(gapId: string, label: string): HTMLSelectElement {
  const select = screen.getByTestId(`gap-select-${gapId}`) as HTMLSelectElement;
  fireEvent.change(select, { target: { value: label } });
  return select;
}

describe('GapMatchingTeachView inline blanks and preview', () => {
  it('renders a select for each visible gap with every option and no preview yet', () => {
    render(<GapMatchingTeachView {...teachProps()} />);

    expect(screen.getByTestId('gap-teach')).toBeInTheDocument();
    expect(screen.getByTestId('gap-title').textContent).toBe(gapBlockFixture.title);

    const select = screen.getByTestId('gap-select-gap-1') as HTMLSelectElement;
    expect(select.value).toBe('');
    expect(Array.from(select.options).map((option) => option.value)).toEqual([
      '',
      'A',
      'B',
      'C',
      'D',
      'E',
      'F',
      'G',
    ]);
    expect(select.options[3]?.textContent).toBe(`C. ${OPTION_C}`);

    const blank = screen.getByTestId('gap-blank-gap-1');
    expect(within(blank).getByTestId('gap-select-gap-1')).toBe(select);
    expect(within(blank).getByTestId('gap-number-gap-1').textContent).toBe('36');
    expect(screen.getByTestId('gap-number-gap-2').textContent).toBe('37');
    expect(screen.queryByTestId('gap-preview-gap-1')).toBeNull();
    expect(screen.queryByTestId('gap-preview-gap-2')).toBeNull();

    const p1 = screen.getByTestId('gap-paragraph-p1');
    expect(p1.textContent).toContain('However, the benefits of reading are clear.');
    expect(p1.textContent).toContain('Many students still prefer screens.');
  });

  it('shows the selected option sentence inline and swaps or clears the preview', () => {
    render(<GapMatchingTeachView {...teachProps()} />);
    const p1 = screen.getByTestId('gap-paragraph-p1');

    const select = selectGap('gap-1', 'C');
    expect(select.value).toBe('C');
    const preview = screen.getByTestId('gap-preview-gap-1');
    expect(preview.textContent).toBe(OPTION_C);
    expect(p1.textContent).toContain(OPTION_C);

    // The preview lives inside the gap blank, between the surrounding runs.
    expect(within(screen.getByTestId('gap-blank-gap-1')).getByTestId('gap-preview-gap-1')).toBe(
      preview,
    );
    expect(p1.textContent.indexOf('However, the benefits of reading are clear.')).toBeLessThan(
      p1.textContent.indexOf('Many students still prefer screens.'),
    );

    selectGap('gap-1', 'B');
    expect(screen.getByTestId('gap-preview-gap-1').textContent).toBe(OPTION_B);
    expect(p1.textContent).toContain(OPTION_B);
    // The gap still sits between the same two runs; only the preview changed.
    expect(p1.textContent).toContain('However, the benefits of reading are clear.');
    expect(p1.textContent).toContain('Many students still prefer screens.');

    selectGap('gap-1', '');
    expect(screen.queryByTestId('gap-preview-gap-1')).toBeNull();
  });

  it('shows translations only when showTranslation is on', () => {
    const { unmount } = render(<GapMatchingTeachView {...teachProps()} />);
    expect(screen.queryAllByTestId('paragraph-translation')).toHaveLength(0);
    expect(
      within(screen.getByTestId('gap-option-B')).queryByText('然而，一些学生发现很难集中注意力。'),
    ).toBeNull();
    unmount();

    render(<GapMatchingTeachView {...teachProps({ showTranslation: true })} />);
    const translations = screen.getAllByTestId('paragraph-translation');
    expect(translations).toHaveLength(2);
    expect(translations[0]?.textContent).toBe(gapBlockFixture.paragraphs[0]?.zh);
    expect(translations[1]?.textContent).toBe(gapBlockFixture.paragraphs[1]?.zh);
    expect(
      within(screen.getByTestId('gap-option-B')).getByText('然而，一些学生发现很难集中注意力。'),
    ).toBeInTheDocument();
  });
});

describe('GapMatchingTeachView grading, reveal and reset', () => {
  it('marks right and wrong gaps after 批改 and reports the score', () => {
    render(<GapMatchingTeachView {...teachProps()} />);
    selectGap('gap-1', 'C');
    selectGap('gap-2', 'A');
    expect(screen.queryByTestId('gap-score')).toBeNull();

    fireEvent.click(screen.getByTestId('gap-grade'));

    expect(screen.getByTestId('gap-blank-gap-1').getAttribute('data-result')).toBe('correct');
    expect(screen.getByTestId('gap-blank-gap-2').getAttribute('data-result')).toBe('wrong');
    // 批改 only colors results and updates the score; no standard answer leaks.
    expect(screen.queryByTestId('gap-answer-hint-gap-1')).toBeNull();
    expect(screen.queryByTestId('gap-answer-hint-gap-2')).toBeNull();
    expect(screen.queryByTestId('gap-answer-gap-1')).toBeNull();
    expect(screen.queryByTestId('gap-answer-gap-2')).toBeNull();
    expect(screen.queryByTestId('gap-card-body-gap-1')).toBeNull();
    expect(screen.queryByTestId('gap-card-body-gap-2')).toBeNull();
    expect(screen.getByTestId('gap-teach').textContent).not.toContain('正确答案');
    expect(screen.getByTestId('gap-teach').textContent).not.toContain('答案：');
    expect(screen.getByTestId('gap-score').textContent).toBe('答对 1/2');
  });

  it('invalidates stale grading when a choice changes', () => {
    render(<GapMatchingTeachView {...teachProps()} />);
    selectGap('gap-1', 'C');
    selectGap('gap-2', 'A');
    fireEvent.click(screen.getByTestId('gap-grade'));

    selectGap('gap-2', 'E');
    expect(screen.getByTestId('gap-blank-gap-2').getAttribute('data-result')).toBe('ungraded');
    expect(screen.queryByTestId('gap-answer-hint-gap-2')).toBeNull();
    expect(screen.getByTestId('gap-score').textContent).toBe('答对 1/2');

    // Changing the only correct answer leaves nothing graded, so the score hides.
    selectGap('gap-1', 'A');
    expect(screen.getByTestId('gap-blank-gap-1').getAttribute('data-result')).toBe('ungraded');
    expect(screen.queryByTestId('gap-score')).toBeNull();
  });

  it('显示答案 fills the correct choices and marks them all correct', () => {
    render(<GapMatchingTeachView {...teachProps()} />);
    selectGap('gap-1', 'A');
    fireEvent.click(screen.getByTestId('gap-grade'));
    expect(screen.getByTestId('gap-score').textContent).toBe('答对 0/2');

    fireEvent.click(screen.getByTestId('gap-reveal'));

    expect((screen.getByTestId('gap-select-gap-1') as HTMLSelectElement).value).toBe('C');
    expect((screen.getByTestId('gap-select-gap-2') as HTMLSelectElement).value).toBe('E');
    expect(screen.getByTestId('gap-preview-gap-1').textContent).toBe(OPTION_C);
    expect(screen.getByTestId('gap-preview-gap-2').textContent).toBe(OPTION_E);
    expect(screen.getByTestId('gap-blank-gap-1').getAttribute('data-result')).toBe('correct');
    expect(screen.getByTestId('gap-blank-gap-2').getAttribute('data-result')).toBe('correct');
    expect(screen.getByTestId('gap-score').textContent).toBe('答对 2/2');
    expect(screen.queryByTestId('gap-answer-hint-gap-1')).toBeNull();
    expect(screen.queryByTestId('gap-answer-hint-gap-2')).toBeNull();
    for (const [id, expected] of [
      ['gap-1', '答案：C'],
      ['gap-2', '答案：E'],
    ] as const) {
      expect(screen.getByTestId(`gap-card-${id}`)).toHaveAttribute('data-expanded', 'true');
      expect(screen.getByTestId(`gap-answer-${id}`)).toHaveTextContent(expected);
      expect(screen.getByTestId(`gap-card-body-${id}`)).toBeInTheDocument();
    }
  });

  it('显示答案 expands every answer card and 重置 collapses them again', () => {
    render(<GapMatchingTeachView {...teachProps()} />);
    fireEvent.click(screen.getByTestId('gap-reveal'));
    for (const id of ['gap-1', 'gap-2']) {
      expect(screen.getByTestId(`gap-card-${id}`)).toHaveAttribute('data-expanded', 'true');
      expect(screen.getByTestId(`gap-answer-${id}`)).toBeInTheDocument();
      expect(screen.getByTestId(`gap-card-body-${id}`)).toBeInTheDocument();
    }

    fireEvent.click(screen.getByTestId('gap-reset'));
    for (const id of ['gap-1', 'gap-2']) {
      expect(screen.getByTestId(`gap-card-${id}`)).toHaveAttribute('data-expanded', 'false');
      expect(screen.queryByTestId(`gap-answer-${id}`)).toBeNull();
      expect(screen.queryByTestId(`gap-card-body-${id}`)).toBeNull();
    }
    expect(screen.queryByTestId('gap-answer-hint-gap-1')).toBeNull();
    expect(screen.queryByTestId('gap-answer-hint-gap-2')).toBeNull();
  });

  it('重置 clears selections, previews and grading', () => {
    render(<GapMatchingTeachView {...teachProps()} />);
    selectGap('gap-1', 'C');
    selectGap('gap-2', 'A');
    fireEvent.click(screen.getByTestId('gap-grade'));
    expect(screen.getByTestId('gap-score')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('gap-card-toggle-gap-1'));
    expect(screen.getByTestId('gap-card-body-gap-1')).toBeInTheDocument();
    expect(screen.getByTestId('gap-answer-gap-1')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('gap-reset'));

    expect((screen.getByTestId('gap-select-gap-1') as HTMLSelectElement).value).toBe('');
    expect((screen.getByTestId('gap-select-gap-2') as HTMLSelectElement).value).toBe('');
    expect(screen.queryByTestId('gap-preview-gap-1')).toBeNull();
    expect(screen.queryByTestId('gap-preview-gap-2')).toBeNull();
    expect(screen.getByTestId('gap-blank-gap-1').getAttribute('data-result')).toBe('ungraded');
    expect(screen.getByTestId('gap-blank-gap-2').getAttribute('data-result')).toBe('ungraded');
    expect(screen.queryByTestId('gap-answer-hint-gap-2')).toBeNull();
    expect(screen.queryByTestId('gap-card-body-gap-1')).toBeNull();
    expect(screen.queryByTestId('gap-answer-gap-1')).toBeNull();
    expect(screen.getByTestId('gap-card-gap-1')).toHaveAttribute('data-expanded', 'false');
    expect(screen.queryByTestId('gap-score')).toBeNull();
  });

  it('starts from a clean slate when the block id changes', () => {
    const { rerender } = render(<GapMatchingTeachView {...teachProps()} />);
    selectGap('gap-1', 'C');
    expect(screen.getByTestId('gap-preview-gap-1')).toBeInTheDocument();

    rerender(
      <GapMatchingTeachView {...teachProps({ block: makeGapBlock({ id: 'gap-block-2' }) })} />,
    );
    expect((screen.getByTestId('gap-select-gap-1') as HTMLSelectElement).value).toBe('');
    expect(screen.queryByTestId('gap-preview-gap-1')).toBeNull();
  });
});

describe('GapMatchingTeachView onlyDifficult', () => {
  it('shows the empty state when no gap is critical or warning', () => {
    render(
      <GapMatchingTeachView
        {...teachProps({
          onlyDifficult: true,
          questionResults: {
            'gap-1': { difficulty: 'mastered' },
            'gap-2': { difficulty: 'mastered' },
          },
        })}
      />,
    );

    const empty = screen.getByTestId('gap-empty');
    expect(empty.textContent).toContain('没有需要讲评的题目');
    expect(screen.queryByTestId('gap-toolbar')).toBeNull();
    expect(screen.queryByTestId('gap-select-gap-1')).toBeNull();
    expect(screen.queryByTestId('gap-select-gap-2')).toBeNull();
    expect(screen.getByTestId('gap-placeholder-36')).toBeInTheDocument();
    expect(screen.getByTestId('gap-placeholder-37')).toBeInTheDocument();
    expect(screen.queryByTestId('gap-analysis-list')).toBeNull();
    expect(screen.queryByTestId('gap-options')).toBeNull();
    // English stays readable in the passage even when no gap is interactive.
    expect(screen.getByTestId('gap-paragraph-p1').textContent).toContain(
      'However, the benefits of reading are clear.',
    );
  });

  it('keeps only the filtered gap interactive and renders hidden gaps as static placeholders', () => {
    render(
      <GapMatchingTeachView
        {...teachProps({
          onlyDifficult: true,
          questionResults: {
            'gap-1': { difficulty: 'critical' },
            'gap-2': { difficulty: 'mastered' },
          },
        })}
      />,
    );

    expect(screen.getByTestId('gap-select-gap-1')).toBeInTheDocument();
    expect(screen.queryByTestId('gap-select-gap-2')).toBeNull();
    expect(screen.queryByTestId('gap-blank-gap-2')).toBeNull();
    expect(screen.getByTestId('gap-placeholder-37')).toBeInTheDocument();
    expect(screen.getByTestId('gap-card-gap-1')).toBeInTheDocument();
    expect(screen.queryByTestId('gap-card-gap-2')).toBeNull();
    expect(
      within(screen.getByTestId('gap-analysis-list')).getAllByTestId(/^gap-card-gap-/),
    ).toHaveLength(1);

    // Grading only counts the visible gap.
    fireEvent.click(screen.getByTestId('gap-reveal'));
    expect(screen.getByTestId('gap-score').textContent).toBe('答对 1/1');
    expect((screen.getByTestId('gap-select-gap-1') as HTMLSelectElement).value).toBe('C');
  });
});
