import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RateQuestionHandler, StepPhase } from '../../../core/registry/step-types';
import { TeachView } from '../index';
import { makeInlineFillBlock, makeResults, makeSpotlight, makeTeachProps } from './fixtures';

afterEach(cleanup);

function input(blankId: string): HTMLInputElement {
  return screen.getByTestId(`fill-input-${blankId}`) as HTMLInputElement;
}

function card(blankId: string): HTMLElement {
  return screen.getByTestId(`fill-card-${blankId}`);
}

function click(testId: string): void {
  fireEvent.click(screen.getByTestId(testId));
}

function expectCollapsed(blankId: string): void {
  expect(card(blankId)).toHaveAttribute('data-expanded', 'false');
  expect(screen.queryByTestId(`fill-card-body-${blankId}`)).not.toBeInTheDocument();
  expect(screen.queryByTestId(`fill-card-answer-${blankId}-0`)).not.toBeInTheDocument();
  expect(screen.queryByTestId(`fill-card-analysis-${blankId}`)).not.toBeInTheDocument();
}

describe('TeachView spotlight and analysis cards', () => {
  it('reports a blank to the spotlight once on focus and does not spam on click', () => {
    const onSpotlightJump = vi.fn<(questionId: string, phase?: StepPhase) => void>();
    render(<TeachView {...makeTeachProps({ onSpotlightJump })} />);
    expect(onSpotlightJump).not.toHaveBeenCalled();

    fireEvent.focus(input('b1'));
    expect(onSpotlightJump).toHaveBeenCalledTimes(1);
    expect(onSpotlightJump).toHaveBeenLastCalledWith('b1');

    fireEvent.click(input('b1'));
    expect(onSpotlightJump).toHaveBeenCalledTimes(1);

    fireEvent.focus(input('b2'));
    expect(onSpotlightJump).toHaveBeenCalledTimes(2);
    expect(onSpotlightJump).toHaveBeenLastCalledWith('b2');
  });

  it('focusing or clicking a blank only highlights its card and never opens the answer', () => {
    const onSpotlightJump = vi.fn<(questionId: string, phase?: StepPhase) => void>();
    render(<TeachView {...makeTeachProps({ onSpotlightJump })} />);
    expect(screen.getByTestId('fill-blank-b1')).toHaveAttribute('data-active', 'false');
    expect(card('b1')).toHaveAttribute('data-active', 'false');
    expectCollapsed('b1');

    fireEvent.focus(input('b2'));
    fireEvent.click(input('b2'));

    expect(onSpotlightJump).toHaveBeenLastCalledWith('b2');
    expect(input('b2')).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('fill-blank-b2')).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('fill-blank-b2')).toHaveClass('bg-amber-50');
    expect(input('b1')).toHaveAttribute('data-active', 'false');

    expect(card('b2')).toHaveAttribute('data-active', 'true');
    expect(card('b2')).toHaveClass('ring-amber-300');
    expectCollapsed('b2');
    expect(card('b1')).toHaveAttribute('data-active', 'false');
    expectCollapsed('b1');
    expect(screen.queryByText(/可接受答案|参考答案|答案：/)).not.toBeInTheDocument();
  });

  it('auto-expands only during the answer beat and folds when leaving it', () => {
    const onSpotlightJump = vi.fn<(questionId: string, phase?: StepPhase) => void>();
    const props = makeTeachProps({ onSpotlightJump });
    const { rerender } = render(
      <TeachView {...props} spotlight={makeSpotlight({ activeQuestionId: 'b1', phase: 'question' })} />,
    );

    expect(card('b1')).toHaveAttribute('data-active', 'true');
    expectCollapsed('b1');
    expect(input('b1')).toHaveAttribute('data-active', 'true');
    expect(card('b2')).toHaveAttribute('data-active', 'false');

    rerender(
      <TeachView {...props} spotlight={makeSpotlight({ activeQuestionId: 'b1', phase: 'evidence' })} />,
    );
    expect(card('b1')).toHaveAttribute('data-active', 'true');
    expectCollapsed('b1');

    rerender(
      <TeachView {...props} spotlight={makeSpotlight({ activeQuestionId: 'b1', phase: 'answer' })} />,
    );
    expect(card('b1')).toHaveAttribute('data-expanded', 'true');
    expect(screen.getByTestId('fill-card-answer-b1-0')).toHaveTextContent('walked');
    expect(screen.queryByTestId('fill-card-answer-b1-1')).not.toBeInTheDocument();
    expect(card('b2')).toHaveAttribute('data-expanded', 'false');

    rerender(
      <TeachView {...props} spotlight={makeSpotlight({ activeQuestionId: 'b2', phase: 'answer' })} />,
    );
    expect(card('b2')).toHaveAttribute('data-active', 'true');
    expect(card('b2')).toHaveAttribute('data-expanded', 'true');
    expect(screen.getByTestId('fill-card-body-b2')).toBeInTheDocument();
    expect(screen.getByTestId('fill-card-answer-b2-0')).toHaveTextContent('was');
    expect(screen.getByTestId('fill-card-answer-b2-1')).toHaveTextContent('felt');
    expect(screen.getByTestId('fill-card-analysis-b2')).toHaveTextContent(
      '主语 she 为第三人称单数，be 动词用 was；felt 亦通。',
    );
    expect(screen.getByTestId('fill-card-tag-b2')).toHaveTextContent('时态语态');
    expect(card('b1')).toHaveAttribute('data-active', 'false');
    expectCollapsed('b1');
    expect(onSpotlightJump).not.toHaveBeenCalled();

    rerender(
      <TeachView {...props} spotlight={makeSpotlight({ activeQuestionId: 'b2', phase: 'question' })} />,
    );
    expect(card('b2')).toHaveAttribute('data-active', 'true');
    expectCollapsed('b2');
  });

  it('respects a manual collapse during the answer beat and re-arms on the next answer', () => {
    const props = makeTeachProps();
    const answerB1 = makeSpotlight({ activeQuestionId: 'b1', phase: 'answer' });
    const { rerender } = render(<TeachView {...props} spotlight={answerB1} />);
    expect(card('b1')).toHaveAttribute('data-expanded', 'true');

    click('fill-card-toggle-b1');
    expectCollapsed('b1');

    rerender(
      <TeachView {...props} spotlight={makeSpotlight({ activeQuestionId: 'b2', phase: 'answer' })} />,
    );
    expect(card('b2')).toHaveAttribute('data-expanded', 'true');
    expectCollapsed('b1');

    rerender(<TeachView {...props} spotlight={answerB1} />);
    expect(card('b1')).toHaveAttribute('data-expanded', 'true');
    expectCollapsed('b2');
  });

  it('toggles one card at a time without collapsing the others or jumping', () => {
    const onSpotlightJump = vi.fn<(questionId: string, phase?: StepPhase) => void>();
    render(<TeachView {...makeTeachProps({ onSpotlightJump })} />);
    const toggle = screen.getByTestId('fill-card-toggle-b1');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', 'fill-card-body-b1');

    fireEvent.click(toggle);
    expect(card('b1')).toHaveAttribute('data-expanded', 'true');
    expect(card('b1')).toHaveAttribute('data-active', 'false');
    expect(screen.getByTestId('fill-card-body-b1')).toBeInTheDocument();
    expect(screen.getByTestId('fill-card-answer-b1-0')).toHaveTextContent('walked');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(toggle);
    expectCollapsed('b1');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    // Clicking the card surface toggles too; clicking inside the body does not.
    fireEvent.click(card('b1'));
    expect(card('b1')).toHaveAttribute('data-expanded', 'true');
    fireEvent.click(screen.getByTestId('fill-card-analysis-b1'));
    expect(card('b1')).toHaveAttribute('data-expanded', 'true');
    fireEvent.click(screen.getByTestId('fill-card-answer-b1-0'));
    expect(card('b1')).toHaveAttribute('data-expanded', 'true');

    // Opening b2 leaves b1 open: each card is toggled independently.
    fireEvent.click(screen.getByTestId('fill-card-toggle-b2'));
    expect(card('b2')).toHaveAttribute('data-expanded', 'true');
    expect(card('b1')).toHaveAttribute('data-expanded', 'true');
    expect(onSpotlightJump).not.toHaveBeenCalled();
  });

  it('rates a blank from its card without collapsing or jumping', () => {
    const onRateQuestion = vi.fn<RateQuestionHandler>();
    const onSpotlightJump = vi.fn<(questionId: string, phase?: StepPhase) => void>();
    const questionResults = { b1: { difficulty: 'warning' as const, accuracyRate: 0.5 } };
    render(
      <TeachView
        {...makeTeachProps({ questionResults, onRateQuestion, onSpotlightJump })}
      />,
    );

    const card1 = card('b1');
    const warning = within(card1).getByTestId('difficulty-warning');
    expect(warning).toHaveAttribute('data-active', 'true');
    expect(warning).toHaveAttribute('aria-pressed', 'true');
    expect(within(card1).getByTestId('accuracy-badge')).toBeInTheDocument();

    // Expand, then rate a different level: the call carries the blank metadata.
    fireEvent.click(screen.getByTestId('fill-card-toggle-b1'));
    expect(card('b1')).toHaveAttribute('data-expanded', 'true');
    const critical = within(card1).getByTestId('difficulty-critical');
    fireEvent.click(critical);
    expect(onRateQuestion).toHaveBeenCalledWith('b1', '36', 'grammar_tense', 'critical');
    expect(card('b1')).toHaveAttribute('data-expanded', 'true');
    expect(onSpotlightJump).not.toHaveBeenCalled();

    const card2 = card('b2');
    fireEvent.click(within(card2).getByTestId('difficulty-mastered'));
    expect(onRateQuestion).toHaveBeenLastCalledWith('b2', '37', 'grammar_tense', 'mastered');
    expect(onRateQuestion).toHaveBeenCalledTimes(2);
  });

  it('shows the onlyDifficult empty state and hides the toolbar when no blank is visible', () => {
    const block = makeInlineFillBlock();
    const questionResults = makeResults([
      ['b1', 'mastered'],
      ['b2', 'mastered'],
      ['b3', 'mastered'],
    ]);
    const { rerender } = render(
      <TeachView {...makeTeachProps({ block, onlyDifficult: true, questionResults })} />,
    );

    expect(screen.getByTestId('fill-empty')).toBeInTheDocument();
    expect(screen.getByTestId('fill-empty')).toHaveTextContent('当前筛选下暂无');
    expect(screen.queryByTestId('fill-toolbar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fill-grade')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fill-reveal')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fill-reset')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fill-paragraphs')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fill-cards')).not.toBeInTheDocument();
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.getByTestId('fill-title')).toBeInTheDocument();

    // Unrated blanks are treated as not-difficult, so they hide as well.
    rerender(<TeachView {...makeTeachProps({ block, onlyDifficult: true })} />);
    expect(screen.getByTestId('fill-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('fill-input-b1')).not.toBeInTheDocument();
  });

  it('hides only the filtered-out cards and inputs while keeping the rest interactive', () => {
    const block = makeInlineFillBlock();
    const questionResults = makeResults([
      ['b1', 'warning'],
      ['b2', 'critical'],
      ['b3', 'mastered'],
    ]);
    render(
      <TeachView {...makeTeachProps({ block, onlyDifficult: true, questionResults })} />,
    );

    expect(screen.getByTestId('fill-card-b1')).toBeInTheDocument();
    expect(screen.getByTestId('fill-card-b2')).toBeInTheDocument();
    expect(screen.queryByTestId('fill-card-b3')).not.toBeInTheDocument();
    expect(screen.getByTestId('fill-input-b1')).toBeInTheDocument();
    expect(screen.queryByTestId('fill-input-b3')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fill-empty')).not.toBeInTheDocument();

    fireEvent.click(input('b1'));
    expect(screen.getByTestId('fill-card-b1')).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('fill-card-b1')).toHaveAttribute('data-expanded', 'false');
    expect(screen.queryByTestId('fill-card-body-b1')).not.toBeInTheDocument();
  });

  it('ignores a spotlight pointing at a blank hidden by onlyDifficult', () => {
    const block = makeInlineFillBlock();
    const questionResults = makeResults([
      ['b1', 'warning'],
      ['b2', 'critical'],
      ['b3', 'mastered'],
    ]);
    render(
      <TeachView
        {...makeTeachProps({
          block,
          onlyDifficult: true,
          questionResults,
          spotlight: makeSpotlight({ activeQuestionId: 'b3', phase: 'answer' }),
        })}
      />,
    );

    expect(screen.getByTestId('fill-blank-b3')).toHaveAttribute('data-hidden', 'true');
    expect(screen.queryByTestId('fill-input-b3')).not.toBeInTheDocument();
    expect(screen.getByTestId('fill-card-b1')).toHaveAttribute('data-active', 'false');
    expect(screen.getByTestId('fill-card-b2')).toHaveAttribute('data-active', 'false');
    expectCollapsed('b1');
    expectCollapsed('b2');
  });
});
