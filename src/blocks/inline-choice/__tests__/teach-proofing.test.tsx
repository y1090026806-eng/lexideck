import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TeachView } from '../index';
import { makeSpotlight, makeTeachProps } from './fixtures';

afterEach(cleanup);

const ids = ['b1', 'b2', 'b3'] as const;

function click(testId: string): void {
  fireEvent.click(screen.getByTestId(testId));
}

function expectAllCollapsed(): void {
  for (const id of ids) {
    expect(screen.getByTestId(`choice-card-${id}`)).toHaveAttribute('data-expanded', 'false');
    expect(screen.queryByTestId(`choice-card-body-${id}`)).not.toBeInTheDocument();
    expect(screen.queryByTestId(`choice-answer-${id}`)).not.toBeInTheDocument();
  }
}

describe('TeachView proofing controls', () => {
  it('reveals all visible answers only when the block-level button is pressed', () => {
    render(<TeachView {...makeTeachProps()} />);
    expectAllCollapsed();
    expect(screen.queryByText(/正确答案|答案：/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('choice-card-option-b1-B')).not.toBeInTheDocument();

    click('choice-reveal');

    for (const [id, answer] of [
      ['b1', 'B'],
      ['b2', 'C'],
      ['b3', 'A'],
    ] as const) {
      expect(screen.getByTestId(`choice-card-${id}`)).toHaveAttribute('data-expanded', 'true');
      expect(screen.getByTestId(`choice-card-body-${id}`)).toBeInTheDocument();
      expect(screen.getByTestId(`choice-answer-${id}`)).toHaveTextContent(`答案：${answer}`);
      expect(screen.getByTestId(`choice-card-option-${id}-${answer}`)).toHaveAttribute('data-answer', 'true');
      expect(screen.queryByTestId(`choice-answer-hint-${id}`)).not.toBeInTheDocument();
    }
    expect(screen.getByTestId('choice-score')).toHaveTextContent('答对 3/3');
  });

  it('collapses a single revealed card without hiding the others', () => {
    render(<TeachView {...makeTeachProps()} />);
    click('choice-reveal');
    click('choice-card-toggle-b2');

    expect(screen.getByTestId('choice-card-b2')).toHaveAttribute('data-expanded', 'false');
    expect(screen.queryByTestId('choice-answer-b2')).not.toBeInTheDocument();
    expect(screen.getByTestId('choice-card-b1')).toHaveAttribute('data-expanded', 'true');
    expect(screen.getByTestId('choice-card-b3')).toHaveAttribute('data-expanded', 'true');
    expect(screen.getByTestId('choice-card-b2')).toHaveAttribute('data-result', 'correct');
  });

  it('grades wrong answers without opening any card or leaking answers', () => {
    render(<TeachView {...makeTeachProps()} />);
    fireEvent.change(screen.getByTestId('choice-select-b1'), { target: { value: 'A' } });
    click('choice-grade');

    expect(screen.getByTestId('choice-score')).toHaveAttribute('data-correct', '0');
    expect(screen.queryByText(/正确答案|答案：/)).not.toBeInTheDocument();
    for (const id of ids) {
      expect(screen.getByTestId(`choice-card-${id}`)).toHaveAttribute('data-result', 'wrong');
      expect(screen.getByTestId(`choice-card-${id}`)).toHaveAttribute('data-expanded', 'false');
      expect(screen.queryByTestId(`choice-card-body-${id}`)).not.toBeInTheDocument();
    }
  });

  it('resets and folds every revealed or manually opened card', () => {
    render(<TeachView {...makeTeachProps()} />);
    click('choice-reveal');
    expect(screen.getByTestId('choice-card-b1')).toHaveAttribute('data-expanded', 'true');
    click('choice-reset');

    expectAllCollapsed();
    expect(screen.queryByTestId('choice-score')).not.toBeInTheDocument();
    expect(screen.getByTestId('choice-select-b2')).toHaveValue('');

    click('choice-card-toggle-b1');
    click('choice-grade');
    expect(screen.getByTestId('choice-card-b1')).toHaveAttribute('data-expanded', 'true');
    expect(screen.getByTestId('choice-card-b2')).toHaveAttribute('data-expanded', 'false');
    click('choice-reset');
    expectAllCollapsed();
  });

  it('auto-opens only the spotlight answer card and folds it on the next beat', () => {
    const props = makeTeachProps();
    const { rerender } = render(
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
    expect(screen.getByTestId('choice-card-b1')).toHaveAttribute('data-expanded', 'false');

    rerender(
      <TeachView
        {...props}
        spotlight={makeSpotlight({
          activeIndex: 0,
          activeQuestionId: 'b1',
          activeParagraphId: 'p1',
          phase: 'answer',
        })}
      />,
    );
    expect(screen.getByTestId('choice-card-b1')).toHaveAttribute('data-expanded', 'true');
    expect(screen.getByTestId('choice-answer-b1')).toHaveTextContent('答案：B');
    expect(screen.getByTestId('choice-card-b2')).toHaveAttribute('data-expanded', 'false');

    rerender(
      <TeachView
        {...props}
        spotlight={makeSpotlight({
          activeIndex: 1,
          activeQuestionId: 'b2',
          activeParagraphId: 'p1',
          phase: 'evidence',
        })}
      />,
    );
    expectAllCollapsed();
  });
});
