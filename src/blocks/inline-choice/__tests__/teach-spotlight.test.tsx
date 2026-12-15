import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SpotlightSnapshot, StepPhase } from '../../../core/registry/step-types';
import { TeachView } from '../index';
import { makeChoiceBlock, makeResults, makeSpotlight, makeTeachProps } from './fixtures';

afterEach(cleanup);

function select(blankId: string): HTMLSelectElement {
  return screen.getByTestId(`choice-select-${blankId}`) as HTMLSelectElement;
}

function click(testId: string): void {
  fireEvent.click(screen.getByTestId(testId));
}

function expectCollapsed(blankId: string): void {
  expect(screen.getByTestId(`choice-card-${blankId}`)).toHaveAttribute('data-expanded', 'false');
  expect(screen.queryByTestId(`choice-card-body-${blankId}`)).not.toBeInTheDocument();
  expect(screen.queryByTestId(`choice-answer-${blankId}`)).not.toBeInTheDocument();
}

function expectExpanded(blankId: string, answer: string): void {
  expect(screen.getByTestId(`choice-card-${blankId}`)).toHaveAttribute('data-expanded', 'true');
  expect(screen.getByTestId(`choice-card-body-${blankId}`)).toBeInTheDocument();
  expect(screen.getByTestId(`choice-answer-${blankId}`)).toHaveTextContent(`答案：${answer}`);
}

describe('TeachView spotlight and focus', () => {
  it('starts with every card and blank inactive, collapsed and answer-free', () => {
    render(<TeachView {...makeTeachProps()} />);
    for (const id of ['b1', 'b2', 'b3']) {
      expect(screen.getByTestId(`choice-card-${id}`)).toHaveAttribute('data-active', 'false');
      expect(screen.getByTestId(`choice-card-${id}`)).not.toHaveAttribute('aria-current');
      expectCollapsed(id);
      expect(screen.getByTestId(`choice-blank-${id}`)).toHaveAttribute('data-active', 'false');
      expect(select(id)).toHaveAttribute('data-active', 'false');
    }
    expect(screen.queryByText(/答案：|正确答案/)).not.toBeInTheDocument();
  });

  it('clicking a blank jumps the spotlight, highlights its card and keeps select focus', () => {
    const props = makeTeachProps();
    render(<TeachView {...props} />);
    const field = select('b1');
    field.focus();
    expect(field).toHaveFocus();

    fireEvent.click(field);

    expect(props.onSpotlightJump).toHaveBeenCalledTimes(1);
    expect(props.onSpotlightJump).toHaveBeenCalledWith('b1');
    expect(field).toHaveFocus();
    expect(screen.getByTestId('choice-card-b1')).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('choice-card-b1')).toHaveClass('ring-amber-300');
    expectCollapsed('b1');
    expect(screen.queryByText(/答案：|正确答案/)).not.toBeInTheDocument();

    click('choice-number-b1');
    expect(props.onSpotlightJump).toHaveBeenCalledTimes(2);
    expect(props.onSpotlightJump).toHaveBeenLastCalledWith('b1');
    expect(field).toHaveFocus();
    expectCollapsed('b1');
  });

  it('clicking a different blank moves the active card without expanding it', () => {
    const props = makeTeachProps();
    render(<TeachView {...props} />);
    click('choice-number-b1');
    expect(props.onSpotlightJump).toHaveBeenLastCalledWith('b1');
    expect(screen.getByTestId('choice-card-b1')).toHaveAttribute('data-active', 'true');
    expectCollapsed('b1');

    click('choice-number-b2');
    expect(props.onSpotlightJump).toHaveBeenLastCalledWith('b2');
    expect(screen.getByTestId('choice-card-b1')).toHaveAttribute('data-active', 'false');
    expect(screen.getByTestId('choice-card-b2')).toHaveAttribute('data-active', 'true');
    expectCollapsed('b1');
    expectCollapsed('b2');
  });

  it('choosing an option jumps the spotlight but does not expand or reveal the answer', () => {
    const props = makeTeachProps();
    render(<TeachView {...props} />);
    fireEvent.change(select('b2'), { target: { value: 'C' } });

    expect(select('b2')).toHaveValue('C');
    expect(props.onSpotlightJump).toHaveBeenCalledWith('b2');
    expect(screen.getByTestId('choice-card-b2')).toHaveAttribute('data-active', 'true');
    expectCollapsed('b2');
    expect(screen.queryByTestId('choice-card-option-b2-C')).not.toBeInTheDocument();
    expect(screen.queryByText(/答案：|正确答案/)).not.toBeInTheDocument();
  });

  it('auto-expands only the active card in the answer phase and closes it when leaving', () => {
    const props = makeTeachProps();
    const { rerender } = render(
      <TeachView
        {...props}
        spotlight={makeSpotlight({
          activeIndex: 1,
          activeQuestionId: 'b2',
          activeParagraphId: 'p1',
          phase: 'question',
        })}
      />,
    );
    expect(screen.getByTestId('choice-card-b2')).toHaveAttribute('data-active', 'true');
    expectCollapsed('b2');

    rerender(
      <TeachView
        {...props}
        spotlight={makeSpotlight({
          activeIndex: 1,
          activeQuestionId: 'b2',
          activeParagraphId: 'p1',
          phase: 'answer',
        })}
      />,
    );
    expectExpanded('b2', 'C');
    expect(screen.getByTestId('choice-card-b2')).toHaveClass('ring-amber-300');
    expect(select('b2')).toHaveAttribute('data-active', 'true');
    expect(select('b2')).not.toHaveFocus();
    expectCollapsed('b1');
    expectCollapsed('b3');

    rerender(
      <TeachView
        {...props}
        spotlight={makeSpotlight({
          activeIndex: 2,
          activeQuestionId: 'b3',
          activeParagraphId: 'p2',
          phase: 'question',
        })}
      />,
    );
    expect(screen.getByTestId('choice-card-b3')).toHaveAttribute('data-active', 'true');
    expectCollapsed('b3');
    expectCollapsed('b2');
    expect(select('b1')).not.toHaveFocus();
  });

  it('lets the teacher open one card by hand while asking, without jumping', () => {
    const props = makeTeachProps();
    render(
      <TeachView
        {...props}
        spotlight={makeSpotlight({
          activeIndex: 0,
          activeQuestionId: 'b1',
          activeParagraphId: 'p1',
          phase: 'question',
        })}
      />,
    );
    expect(screen.getByTestId('choice-card-b1')).toHaveAttribute('data-active', 'true');
    expectCollapsed('b1');

    click('choice-card-toggle-b1');
    expectExpanded('b1', 'B');
    expect(props.onSpotlightJump).not.toHaveBeenCalled();

    click('choice-card-toggle-b1');
    expectCollapsed('b1');
    expect(props.onSpotlightJump).not.toHaveBeenCalled();

    // Clicking the card header (not a control) activates the blank but keeps it folded.
    click('choice-card-number-b1');
    expect(props.onSpotlightJump).toHaveBeenLastCalledWith('b1');
    expectCollapsed('b1');
  });

  it('respects a manual collapse during the answer beat and re-arms on the next answer', () => {
    const props = makeTeachProps();
    const answer = makeSpotlight({
      activeIndex: 0,
      activeQuestionId: 'b1',
      activeParagraphId: 'p1',
      phase: 'answer',
    });
    const { rerender } = render(<TeachView {...props} spotlight={answer} />);
    expectExpanded('b1', 'B');

    click('choice-card-toggle-b1');
    expectCollapsed('b1');

    rerender(
      <TeachView
        {...props}
        spotlight={makeSpotlight({
          activeIndex: 1,
          activeQuestionId: 'b2',
          activeParagraphId: 'p1',
          phase: 'answer',
        })}
      />,
    );
    expectExpanded('b2', 'C');
    expectCollapsed('b1');

    rerender(<TeachView {...props} spotlight={answer} />);
    expectExpanded('b1', 'B');
    expectCollapsed('b2');
  });

  it('does not activate a blank when a passage word is clicked', () => {
    const props = makeTeachProps();
    render(<TeachView {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'speech' }));
    expect(props.onSpotlightJump).not.toHaveBeenCalled();
    for (const id of ['b1', 'b2', 'b3']) {
      expect(screen.getByTestId(`choice-card-${id}`)).toHaveAttribute('data-active', 'false');
    }
  });

  it('never activates a blank that the onlyDifficult filter hides', () => {
    const block = makeChoiceBlock();
    const questionResults = makeResults([
      ['b1', 'critical'],
      ['b2', 'warning'],
      ['b3', 'mastered'],
    ]);
    const props = makeTeachProps({
      block,
      onlyDifficult: true,
      questionResults,
      spotlight: makeSpotlight({
        activeIndex: 2,
        activeQuestionId: 'b3',
        activeParagraphId: 'p2',
        phase: 'answer',
      }),
    });
    render(<TeachView {...props} />);

    expect(screen.queryByTestId('choice-select-b3')).not.toBeInTheDocument();
    expect(screen.queryByTestId('choice-card-b3')).not.toBeInTheDocument();
    expect(screen.getByTestId('choice-placeholder-23')).toBeInTheDocument();
    expect(screen.getByTestId('choice-card-b1')).toHaveAttribute('data-active', 'false');
    expect(screen.getByTestId('choice-card-b2')).toHaveAttribute('data-active', 'false');
    expectCollapsed('b1');
    expectCollapsed('b2');
    fireEvent.click(screen.getByTestId('choice-placeholder-23'));
    expect(props.onSpotlightJump).not.toHaveBeenCalled();
    // A visible blank still becomes active on click, but stays folded until asked.
    click('choice-number-b1');
    expect(props.onSpotlightJump).toHaveBeenCalledWith('b1');
    expect(screen.getByTestId('choice-card-b1')).toHaveAttribute('data-active', 'true');
    expectCollapsed('b1');
  });
});

function SpotlightHost({ onJump }: { onJump: (id: string, phase?: StepPhase) => void }) {
  const [snapshot, setSnapshot] = useState<SpotlightSnapshot>(makeSpotlight());
  const handleJump = (questionId: string, phase?: StepPhase): void => {
    if (phase === undefined) onJump(questionId);
    else onJump(questionId, phase);
    const activeIndex = ['b1', 'b2', 'b3'].indexOf(questionId);
    setSnapshot({
      ...makeSpotlight(),
      activeQuestionId: questionId,
      activeIndex,
      phase: phase ?? 'question',
    });
  };
  return <TeachView {...makeTeachProps({ spotlight: snapshot, onSpotlightJump: handleJump })} />;
}

describe('TeachView with a spotlight host', () => {
  it('keeps select focus and folded cards in sync when the parent moves the spotlight', () => {
    const onJump = vi.fn<(id: string, phase?: StepPhase) => void>();
    render(<SpotlightHost onJump={onJump} />);
    const field = select('b1');
    field.focus();
    fireEvent.click(field);
    expect(onJump).toHaveBeenCalledWith('b1');
    expect(screen.getByTestId('choice-card-b1')).toHaveAttribute('data-active', 'true');
    expectCollapsed('b1');
    expect(field).toHaveFocus();
    fireEvent.change(field, { target: { value: 'B' } });
    expect(onJump).toHaveBeenCalledWith('b1');
    expect(onJump).toHaveBeenCalledTimes(2);
    expect(field).toHaveFocus();
    expectCollapsed('b1');
    fireEvent.click(screen.getByTestId('choice-number-b2'));
    expect(onJump).toHaveBeenLastCalledWith('b2');
    expect(screen.getByTestId('choice-card-b2')).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('choice-card-b2')).toHaveAttribute('aria-current', 'true');
    expectCollapsed('b2');
  });
});
