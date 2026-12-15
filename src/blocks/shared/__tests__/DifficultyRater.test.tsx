import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import type { ComponentProps, ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import type { DifficultyLevel } from '../../../core/schema';
import type { RateQuestionHandler } from '../../../core/registry/step-types';
import { DifficultyRater } from '../DifficultyRater';
import { DIFFICULTY_COLORS, DIFFICULTY_LABELS, DIFFICULTY_LEVELS } from '../labels';

afterEach(cleanup);

type RaterProps = ComponentProps<typeof DifficultyRater>;

const BASE_PROPS: Omit<RaterProps, 'onRateQuestion'> = {
  questionId: 'q-1',
  questionNumber: '36',
  knowledgeTag: 'reading_detail',
};

function renderRater(overrides: Partial<RaterProps> = {}): {
  onRateQuestion: Mock<RateQuestionHandler>;
} {
  const onRateQuestion = vi.fn<RateQuestionHandler>();
  render(<DifficultyRater {...BASE_PROPS} onRateQuestion={onRateQuestion} {...overrides} />);
  return { onRateQuestion };
}

function expectPressed(level: DifficultyLevel): void {
  for (const candidate of DIFFICULTY_LEVELS) {
    const button = screen.getByTestId(`difficulty-${candidate}`);
    const active = candidate === level;
    expect(button.getAttribute('aria-pressed')).toBe(active ? 'true' : 'false');
    expect(button.getAttribute('data-active')).toBe(active ? 'true' : 'false');
  }
}

describe('DifficultyRater rendering', () => {
  it('renders three stable buttons with palette icons and labels', () => {
    renderRater();
    const group = screen.getByRole('group');
    expect(group).toHaveAttribute('data-testid', 'difficulty-rater');
    expect(group.getAttribute('aria-label')).toBe('第 36 题错题评级');
    for (const level of DIFFICULTY_LEVELS) {
      const button = screen.getByTestId(`difficulty-${level}`);
      expect(button.tagName).toBe('BUTTON');
      expect(button).toHaveAttribute('type', 'button');
      expect(button.getAttribute('aria-pressed')).toBe('false');
      expect(button.getAttribute('data-active')).toBe('false');
      expect(button.getAttribute('aria-label')).toContain(DIFFICULTY_COLORS[level].label);
      expect(button.getAttribute('title')).toBe(DIFFICULTY_COLORS[level].description);
      expect(button.textContent).toContain(DIFFICULTY_COLORS[level].icon);
      expect(button.textContent).toContain(DIFFICULTY_LABELS[level]);
    }
    expect(screen.getAllByRole('button')).toHaveLength(3);
  });

  it.each(DIFFICULTY_LEVELS)('marks only %s as pressed when it is the current value', (level) => {
    renderRater({ value: level });
    expectPressed(level);
  });

  it('treats an undefined value as unrated', () => {
    renderRater({ value: undefined });
    for (const level of DIFFICULTY_LEVELS) {
      expect(screen.getByTestId(`difficulty-${level}`).getAttribute('aria-pressed')).toBe('false');
    }
  });
});

describe('DifficultyRater rating callback', () => {
  it('calls onRateQuestion with question metadata and the clicked level exactly', () => {
    const { onRateQuestion } = renderRater({
      questionId: 'q-42',
      questionNumber: '42',
      knowledgeTag: 'grammar_tense',
    });
    fireEvent.click(screen.getByTestId('difficulty-critical'));
    expect(onRateQuestion).toHaveBeenCalledTimes(1);
    expect(onRateQuestion).toHaveBeenCalledWith('q-42', '42', 'grammar_tense', 'critical');
    expect(onRateQuestion.mock.calls[0]).toEqual(['q-42', '42', 'grammar_tense', 'critical']);

    fireEvent.click(screen.getByTestId('difficulty-warning'));
    fireEvent.click(screen.getByTestId('difficulty-mastered'));
    expect(onRateQuestion.mock.calls).toEqual([
      ['q-42', '42', 'grammar_tense', 'critical'],
      ['q-42', '42', 'grammar_tense', 'warning'],
      ['q-42', '42', 'grammar_tense', 'mastered'],
    ]);
  });

  it('passes the current knowledgeTag through change (including other)', () => {
    const { onRateQuestion } = renderRater({ knowledgeTag: 'other' });
    fireEvent.click(screen.getByTestId('difficulty-warning'));
    expect(onRateQuestion).toHaveBeenCalledWith('q-1', '36', 'other', 'warning');
  });

  it('overwrites the rating on repeat clicks and notifies the handler every time', () => {
    const onRateQuestion = vi.fn<RateQuestionHandler>();
    function StatefulRater(): ReactElement {
      const [value, setValue] = useState<DifficultyLevel | undefined>(undefined);
      return (
        <DifficultyRater
          {...BASE_PROPS}
          value={value}
          onRateQuestion={(id, number, tag, level) => {
            onRateQuestion(id, number, tag, level);
            setValue(level);
          }}
        />
      );
    }
    render(<StatefulRater />);

    fireEvent.click(screen.getByTestId('difficulty-critical'));
    expectPressed('critical');
    fireEvent.click(screen.getByTestId('difficulty-warning'));
    expectPressed('warning');
    // Clicking the already-selected level still reports a rating (overwrite).
    fireEvent.click(screen.getByTestId('difficulty-warning'));
    expectPressed('warning');
    fireEvent.click(screen.getByTestId('difficulty-mastered'));
    expectPressed('mastered');

    expect(onRateQuestion.mock.calls).toEqual([
      ['q-1', '36', 'reading_detail', 'critical'],
      ['q-1', '36', 'reading_detail', 'warning'],
      ['q-1', '36', 'reading_detail', 'warning'],
      ['q-1', '36', 'reading_detail', 'mastered'],
    ]);
  });
});

describe('DifficultyRater accuracy badge', () => {
  it('shows the accuracy badge for 0 and 87.5', () => {
    renderRater({ accuracyRate: 0 });
    expect(screen.getByTestId('accuracy-badge').textContent).toBe('正确率 0%');
    cleanup();
    renderRater({ accuracyRate: 87.5 });
    expect(screen.getByTestId('accuracy-badge').textContent).toBe('正确率 87.5%');
    cleanup();
    renderRater({ accuracyRate: 100 });
    expect(screen.getByTestId('accuracy-badge').textContent).toBe('正确率 100%');
  });

  it('hides the accuracy badge when the rate is missing or non-finite', () => {
    const rates: (number | undefined)[] = [
      undefined,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ];
    for (const rate of rates) {
      renderRater({ accuracyRate: rate });
      expect(screen.queryByTestId('accuracy-badge')).toBeNull();
      cleanup();
    }
  });
});

describe('DifficultyRater click isolation', () => {
  it('does not bubble rating clicks to a surrounding click handler', () => {
    const parentClick = vi.fn();
    const onRateQuestion = vi.fn<RateQuestionHandler>();
    render(
      <div onClick={parentClick} data-testid="question-card">
        <DifficultyRater {...BASE_PROPS} onRateQuestion={onRateQuestion} />
      </div>,
    );
    for (const level of DIFFICULTY_LEVELS) {
      fireEvent.click(screen.getByTestId(`difficulty-${level}`));
    }
    expect(parentClick).not.toHaveBeenCalled();
    expect(onRateQuestion).toHaveBeenCalledTimes(3);
  });
});
