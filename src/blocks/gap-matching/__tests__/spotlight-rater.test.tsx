import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GapMatchingTeachView } from '../TeachView';
import { gapBlockFixture, makeSpotlight, teachProps } from './fixtures';

afterEach(cleanup);

describe('spotlight integration', () => {
  it('calls onSpotlightJump with the gap id for gap blanks and selects only', () => {
    const onJump = vi.fn();
    render(<GapMatchingTeachView {...teachProps({ onSpotlightJump: onJump })} />);

    fireEvent.click(screen.getByTestId('gap-blank-gap-1'));
    expect(onJump).toHaveBeenLastCalledWith('gap-1');

    fireEvent.click(screen.getByTestId('gap-select-gap-2'));
    expect(onJump).toHaveBeenLastCalledWith('gap-2');

    fireEvent.click(screen.getByTestId('gap-number-gap-2'));
    expect(onJump).toHaveBeenLastCalledWith('gap-2');

    // Editing view UI: option bank, analysis cards and rater are not targets.
    onJump.mockClear();
    fireEvent.click(screen.getByTestId('gap-option-B'));
    fireEvent.click(screen.getByTestId('gap-tag-gap-1'));
    fireEvent.click(screen.getByTestId('gap-card-toggle-gap-1'));
    fireEvent.click(screen.getByTestId('gap-grade'));
    expect(onJump).not.toHaveBeenCalled();
  });

  it('highlights the active card and auto-expands it in the answer phase only', () => {
    render(
      <GapMatchingTeachView
        {...teachProps({
          spotlight: makeSpotlight({ activeQuestionId: 'gap-1', activeIndex: 0, phase: 'answer' }),
        })}
      />,
    );

    const card1 = screen.getByTestId('gap-card-gap-1');
    const card2 = screen.getByTestId('gap-card-gap-2');
    expect(card1.getAttribute('data-active')).toBe('true');
    expect(card1.getAttribute('data-expanded')).toBe('true');
    expect(card2.getAttribute('data-active')).toBe('false');
    expect(card2.getAttribute('data-expanded')).toBe('false');

    expect(within(card1).getByTestId('gap-card-toggle-gap-1').getAttribute('aria-expanded')).toBe(
      'true',
    );
    const body = within(card1).getByTestId('gap-card-body-gap-1');
    expect(body.textContent).toContain(gapBlockFixture.gaps[0]?.analysis);
    expect(within(card1).getByTestId('gap-tag-gap-1').textContent).toBe('语篇衔接（七选五）');
    expect(within(card1).getByTestId('gap-correct-option-gap-1').textContent).toContain(
      'Reading aloud helps students remember new words.',
    );
    expect(within(card1).getByTestId('gap-signals-gap-1').textContent).toContain('however');
    expect(within(card2).queryByTestId('gap-card-body-gap-2')).toBeNull();
  });

  it('does not auto-expand while the spotlight is only asking, but a manual toggle always works', () => {
    render(
      <GapMatchingTeachView
        {...teachProps({
          spotlight: makeSpotlight({
            activeQuestionId: 'gap-2',
            activeIndex: 1,
            phase: 'question',
          }),
        })}
      />,
    );

    const card2 = screen.getByTestId('gap-card-gap-2');
    expect(card2.getAttribute('data-active')).toBe('true');
    expect(card2.getAttribute('data-expanded')).toBe('false');
    expect(screen.queryByTestId('gap-answer-gap-2')).toBeNull();
    expect(within(card2).queryByTestId('gap-card-body-gap-2')).toBeNull();

    const toggle = within(card2).getByTestId('gap-card-toggle-gap-2');
    expect(toggle.textContent).toBe('展开解析');
    fireEvent.click(toggle);
    expect(card2.getAttribute('data-expanded')).toBe('true');
    expect(screen.getByTestId('gap-answer-gap-2')).toHaveTextContent('答案：E');
    expect(toggle.textContent).toBe('收起解析');
    expect(within(card2).getByTestId('gap-card-body-gap-2')).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(card2.getAttribute('data-expanded')).toBe('false');
    expect(within(card2).queryByTestId('gap-card-body-gap-2')).toBeNull();
    expect(toggle.textContent).toBe('展开解析');
  });

  it('clicking a gap in the question beat only highlights its card and leaks no answer', () => {
    const onJump = vi.fn();
    render(
      <GapMatchingTeachView
        {...teachProps({
          spotlight: makeSpotlight({ activeQuestionId: 'gap-1', activeIndex: 0, phase: 'question' }),
          onSpotlightJump: onJump,
        })}
      />,
    );

    fireEvent.click(screen.getByTestId('gap-select-gap-1'));
    expect(onJump).toHaveBeenLastCalledWith('gap-1');
    const card1 = screen.getByTestId('gap-card-gap-1');
    expect(card1).toHaveAttribute('data-active', 'true');
    expect(card1).toHaveAttribute('data-expanded', 'false');
    expect(screen.queryByTestId('gap-card-body-gap-1')).toBeNull();
    expect(screen.queryByTestId('gap-answer-gap-1')).toBeNull();
    expect(screen.queryByText(/正确答案|答案：/)).toBeNull();
    expect(screen.getByTestId('gap-card-gap-2')).toHaveAttribute('data-expanded', 'false');
  });

  it('lets a manual toggle override the auto-expanded answer card', () => {
    const spotlight = makeSpotlight({ activeQuestionId: 'gap-1', activeIndex: 0, phase: 'answer' });
    const { rerender } = render(<GapMatchingTeachView {...teachProps({ spotlight })} />);
    const card1 = screen.getByTestId('gap-card-gap-1');
    const toggle = within(card1).getByTestId('gap-card-toggle-gap-1');
    expect(card1.getAttribute('data-expanded')).toBe('true');

    fireEvent.click(toggle);
    expect(card1.getAttribute('data-expanded')).toBe('false');
    expect(within(card1).queryByTestId('gap-card-body-gap-1')).toBeNull();

    // Moving away and back re-arms the auto-expand for the answer phase.
    rerender(
      <GapMatchingTeachView
        {...teachProps({
          spotlight: makeSpotlight({ activeQuestionId: 'gap-2', activeIndex: 1, phase: 'answer' }),
        })}
      />,
    );
    expect(card1.getAttribute('data-expanded')).toBe('false');
    expect(screen.getByTestId('gap-card-gap-2').getAttribute('data-expanded')).toBe('true');

    rerender(<GapMatchingTeachView {...teachProps({ spotlight })} />);
    expect(card1.getAttribute('data-expanded')).toBe('true');
    expect(screen.getByTestId('gap-card-gap-2').getAttribute('data-expanded')).toBe('false');
  });

  it('follows the spotlight as it moves between gaps', () => {
    const { rerender } = render(<GapMatchingTeachView {...teachProps()} />);
    expect(screen.getByTestId('gap-card-gap-1').getAttribute('data-active')).toBe('false');
    expect(screen.getByTestId('gap-card-gap-1').getAttribute('data-expanded')).toBe('false');

    rerender(
      <GapMatchingTeachView
        {...teachProps({
          spotlight: makeSpotlight({ activeQuestionId: 'gap-1', activeIndex: 0, phase: 'evidence' }),
        })}
      />,
    );
    expect(screen.getByTestId('gap-card-gap-1').getAttribute('data-active')).toBe('true');
    expect(screen.getByTestId('gap-card-gap-1').getAttribute('data-expanded')).toBe('false');
    expect(screen.getByTestId('gap-card-gap-2').getAttribute('data-active')).toBe('false');

    rerender(
      <GapMatchingTeachView
        {...teachProps({
          spotlight: makeSpotlight({ activeQuestionId: 'gap-2', activeIndex: 1, phase: 'answer' }),
        })}
      />,
    );
    expect(screen.getByTestId('gap-card-gap-1').getAttribute('data-active')).toBe('false');
    expect(screen.getByTestId('gap-card-gap-1').getAttribute('data-expanded')).toBe('false');
    expect(screen.getByTestId('gap-card-gap-2').getAttribute('data-active')).toBe('true');
    expect(screen.getByTestId('gap-card-gap-2').getAttribute('data-expanded')).toBe('true');
  });
});

describe('DifficultyRater wiring', () => {
  it('shows the saved difficulty and sends the full rating payload for the right gap', () => {
    const onRate = vi.fn();
    const onJump = vi.fn();
    render(
      <GapMatchingTeachView
        {...teachProps({
          questionResults: { 'gap-1': { difficulty: 'warning', accuracyRate: 42 } },
          onRateQuestion: onRate,
          onSpotlightJump: onJump,
        })}
      />,
    );

    const card1 = screen.getByTestId('gap-card-gap-1');
    const card2 = screen.getByTestId('gap-card-gap-2');
    const warning = within(card1).getByTestId('difficulty-warning');
    expect(warning.getAttribute('aria-pressed')).toBe('true');
    expect(within(card1).getByTestId('difficulty-critical').getAttribute('aria-pressed')).toBe('false');
    expect(within(card1).getByTestId('difficulty-mastered').getAttribute('aria-pressed')).toBe('false');
    expect(within(card2).getByTestId('difficulty-warning').getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(within(card1).getByTestId('difficulty-critical'));
    expect(onRate).toHaveBeenLastCalledWith(
      'gap-1',
      gapBlockFixture.gaps[0]?.number,
      gapBlockFixture.gaps[0]?.knowledgeTag,
      'critical',
    );

    fireEvent.click(within(card2).getByTestId('difficulty-mastered'));
    expect(onRate).toHaveBeenLastCalledWith(
      'gap-2',
      gapBlockFixture.gaps[1]?.number,
      gapBlockFixture.gaps[1]?.knowledgeTag,
      'mastered',
    );
    expect(onRate).toHaveBeenCalledTimes(2);
    expect(onJump).not.toHaveBeenCalled();
  });
});
