import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { GapMatchingTeachView } from '../TeachView';
import { OPTION_B, teachProps } from './fixtures';

afterEach(cleanup);

function toggleSignals(): HTMLElement {
  const toggle = screen.getByTestId('gap-signals-toggle');
  fireEvent.click(toggle);
  return toggle;
}

function markTexts(scope: HTMLElement): (string | null)[] {
  return within(scope)
    .getAllByTestId('cohesion-signal')
    .map((mark) => mark.textContent);
}

describe('衔接信号显影 toggle', () => {
  it('is an aria-pressed toggle with the required label', () => {
    render(<GapMatchingTeachView {...teachProps()} />);
    const toggle = screen.getByTestId('gap-signals-toggle');
    expect(toggle.textContent).toBe('衔接信号显影');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
  });

  it('highlights signals in passage paragraphs and option text, and nothing when off', () => {
    render(<GapMatchingTeachView {...teachProps()} />);
    expect(screen.queryAllByTestId('cohesion-signal')).toHaveLength(0);

    toggleSignals();

    // Passage: P1 "However"; P2 "In addition" + "Therefore".
    const p1 = screen.getByTestId('gap-paragraph-p1');
    const p2 = screen.getByTestId('gap-paragraph-p2');
    expect(markTexts(p1)).toEqual(['However']);
    expect(markTexts(p2)).toEqual(['In addition', 'Therefore']);

    // Option bank: only option B's "However" carries a signal.
    expect(markTexts(screen.getByTestId('gap-option-B'))).toEqual(['However']);
    expect(within(screen.getByTestId('gap-option-C')).queryAllByTestId('cohesion-signal')).toHaveLength(0);

    // Marks wrap ClickableText; the unmarked runs stay ClickableText too.
    const marks = screen.getAllByTestId('cohesion-signal');
    expect(marks.map((mark) => mark.textContent)).toEqual([
      'However',
      'In addition',
      'Therefore',
      'However',
    ]);
    for (const mark of marks) {
      expect(within(mark).getByTestId('clickable-text').textContent).toBe(mark.textContent);
    }
    expect(within(p1).getAllByTestId('clickable-text')).toHaveLength(3);
    // P2's marks are followed by ", ..." runs; the plain space after the gap
    // placeholder is its own ClickableText slice.
    expect(within(p2).getAllByTestId('clickable-text')).toHaveLength(5);

    toggleSignals();
    expect(screen.queryAllByTestId('cohesion-signal')).toHaveLength(0);
    expect(within(p1).getAllByTestId('clickable-text')).toHaveLength(2);
    expect(p1.textContent).toContain('However, the benefits of reading are clear.');
  });

  it('highlights the selected option preview without breaking its text', () => {
    render(<GapMatchingTeachView {...teachProps()} />);
    fireEvent.change(screen.getByTestId('gap-select-gap-1'), { target: { value: 'B' } });
    toggleSignals();

    const preview = screen.getByTestId('gap-preview-gap-1');
    expect(markTexts(preview)).toEqual(['However']);
    expect(preview.textContent).toBe(OPTION_B);

    // P1 now has the paragraph "However" plus the preview "However"; P2 keeps
    // its own two signals and the option bank keeps option B's.
    expect(markTexts(screen.getByTestId('gap-paragraph-p1'))).toEqual(['However', 'However']);
    expect(markTexts(screen.getByTestId('gap-paragraph-p2'))).toEqual([
      'In addition',
      'Therefore',
    ]);
    expect(screen.getAllByTestId('cohesion-signal').map((mark) => mark.textContent)).toEqual([
      'However',
      'However',
      'In addition',
      'Therefore',
      'However',
    ]);

    toggleSignals();
    expect(within(preview).queryAllByTestId('cohesion-signal')).toHaveLength(0);
    expect(preview.textContent).toBe(OPTION_B);
  });

  it('only highlights signals belonging to the visible gaps', () => {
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
    toggleSignals();

    // gap-1 signals: however / moreover. gap-2's in addition / therefore must not light up.
    expect(markTexts(screen.getByTestId('gap-paragraph-p1'))).toEqual(['However']);
    expect(
      within(screen.getByTestId('gap-paragraph-p2')).queryAllByTestId('cohesion-signal'),
    ).toHaveLength(0);
    expect(markTexts(screen.getByTestId('gap-option-B'))).toEqual(['However']);
    expect(screen.getAllByTestId('cohesion-signal').map((mark) => mark.textContent)).toEqual([
      'However',
      'However',
    ]);
  });
});
