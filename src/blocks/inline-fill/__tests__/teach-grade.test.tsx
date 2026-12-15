import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TeachView } from '../index';
import { makeInlineFillBlock, makeResults, makeTeachProps } from './fixtures';

afterEach(cleanup);

function input(blankId: string): HTMLInputElement {
  return screen.getByTestId(`fill-input-${blankId}`) as HTMLInputElement;
}

function typeAnswer(blankId: string, value: string): void {
  fireEvent.change(input(blankId), { target: { value } });
}

function click(testId: string): void {
  fireEvent.click(screen.getByTestId(testId));
}

function expectScore(score: string, correct: number, total: number): void {
  const badge = screen.getByTestId('fill-score');
  expect(badge).toHaveTextContent(score);
  expect(badge).toHaveAttribute('data-correct', String(correct));
  expect(badge).toHaveAttribute('data-total', String(total));
}

describe('TeachView grading', () => {
  it('grades correct and wrong blanks, marks each result and shows the score', () => {
    render(<TeachView {...makeTeachProps()} />);
    typeAnswer('b1', 'walked');
    typeAnswer('b2', 'is');
    typeAnswer('b3', 'to hand');
    click('fill-grade');

    expectScore('答对 2/3', 2, 3);

    expect(input('b1')).toHaveAttribute('data-result', 'correct');
    expect(input('b1')).toHaveClass('border-emerald-500');
    expect(screen.getByTestId('fill-blank-b1')).toHaveAttribute('data-result', 'correct');
    expect(screen.getByTestId('fill-blank-b1')).toHaveClass('border-emerald-500');

    expect(input('b2')).toHaveAttribute('data-result', 'wrong');
    expect(input('b2')).toHaveClass('border-red-500');
    expect(screen.getByTestId('fill-blank-b2')).toHaveAttribute('data-result', 'wrong');
    expect(screen.getByTestId('fill-blank-b2')).toHaveClass('border-red-500');

    expect(input('b3')).toHaveAttribute('data-result', 'correct');
    expect(screen.getByTestId('fill-blank-b3')).toHaveAttribute('data-result', 'correct');

    // The score is a status region for assistive tech.
    expect(screen.getByRole('status')).toHaveTextContent('答对 2/3');
    expect(screen.queryByText(/可接受答案|参考答案|答案：/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('fill-card-body-b1')).not.toBeInTheDocument();
  });

  it('accepts any accepted answer and normalizes case and whitespace', () => {
    render(<TeachView {...makeTeachProps()} />);
    typeAnswer('b1', '  WALKED  ');
    typeAnswer('b2', '  Felt ');
    typeAnswer('b3', ' To   hand\tin ');
    click('fill-grade');

    expectScore('答对 3/3', 3, 3);
    for (const id of ['b1', 'b2', 'b3']) {
      expect(input(id)).toHaveAttribute('data-result', 'correct');
      expect(input(id)).toHaveClass('border-emerald-500');
    }
  });

  it('marks every blank wrong when all answers are wrong', () => {
    render(<TeachView {...makeTeachProps()} />);
    typeAnswer('b1', 'walk');
    typeAnswer('b2', 'is');
    typeAnswer('b3', 'hand in');
    click('fill-grade');

    expectScore('答对 0/3', 0, 3);
    for (const id of ['b1', 'b2', 'b3']) {
      expect(input(id)).toHaveAttribute('data-result', 'wrong');
      expect(input(id)).toHaveClass('border-red-500');
      expect(input(id)).not.toHaveClass('border-emerald-500');
      expect(screen.getByTestId(`fill-blank-${id}`)).toHaveClass('border-red-500');
      expect(screen.queryByTestId(`fill-card-body-${id}`)).not.toBeInTheDocument();
    }
    expect(screen.queryByText(/可接受答案|参考答案|答案：/)).not.toBeInTheDocument();
  });

  it('never marks an empty input correct, even when grading is triggered immediately', () => {
    render(<TeachView {...makeTeachProps()} />);
    click('fill-grade');

    expectScore('答对 0/3', 0, 3);
    for (const id of ['b1', 'b2', 'b3']) {
      expect(input(id)).toHaveValue('');
      expect(input(id)).toHaveAttribute('data-result', 'wrong');
    }
  });

  it('keeps results private until 批改 is clicked', () => {
    render(<TeachView {...makeTeachProps()} />);
    typeAnswer('b1', 'walked');
    typeAnswer('b2', 'was');

    expect(screen.queryByTestId('fill-score')).not.toBeInTheDocument();
    for (const id of ['b1', 'b2', 'b3']) {
      expect(input(id)).not.toHaveAttribute('data-result');
      expect(screen.getByTestId(`fill-blank-${id}`)).not.toHaveAttribute('data-result');
    }

    click('fill-grade');
    expectScore('答对 2/3', 2, 3);
    expect(input('b1')).toHaveAttribute('data-result', 'correct');
  });

  it('updates score and borders live after grading when answers change', () => {
    render(<TeachView {...makeTeachProps()} />);
    typeAnswer('b1', 'walked');
    typeAnswer('b2', 'was');
    typeAnswer('b3', 'to hand in');
    click('fill-grade');
    expectScore('答对 3/3', 3, 3);

    typeAnswer('b2', 'is');
    expectScore('答对 2/3', 2, 3);
    expect(input('b2')).toHaveAttribute('data-result', 'wrong');
    expect(input('b2')).toHaveClass('border-red-500');
    expect(input('b1')).toHaveAttribute('data-result', 'correct');

    typeAnswer('b2', 'felt');
    expectScore('答对 3/3', 3, 3);
    expect(input('b2')).toHaveAttribute('data-result', 'correct');

    typeAnswer('b1', '');
    expectScore('答对 2/3', 2, 3);
    expect(input('b1')).toHaveAttribute('data-result', 'wrong');
  });

  it('reveals the first accepted answer for every visible blank and grades all correct', () => {
    render(<TeachView {...makeTeachProps()} />);
    typeAnswer('b1', 'wrong');
    click('fill-reveal');

    expect(input('b1')).toHaveValue('walked');
    expect(input('b2')).toHaveValue('was');
    expect(input('b3')).toHaveValue('to hand in');
    expectScore('答对 3/3', 3, 3);
    for (const id of ['b1', 'b2', 'b3']) {
      expect(input(id)).toHaveAttribute('data-result', 'correct');
      expect(screen.getByTestId(`fill-blank-${id}`)).toHaveClass('border-emerald-500');
      expect(screen.getByTestId(`fill-card-${id}`)).toHaveAttribute('data-expanded', 'true');
      expect(screen.getByTestId(`fill-card-body-${id}`)).toBeInTheDocument();
      expect(screen.getByTestId(`fill-card-answer-${id}-0`)).toBeInTheDocument();
    }
    expect(screen.getByTestId('fill-card-body-b2')).toHaveTextContent('可接受答案');
  });

  it('reveals only visible blanks when onlyDifficult is on', () => {
    const block = makeInlineFillBlock();
    const questionResults = makeResults([
      ['b1', 'critical'],
      ['b2', 'warning'],
      ['b3', 'mastered'],
    ]);
    render(
      <TeachView {...makeTeachProps({ block, onlyDifficult: true, questionResults })} />,
    );

    click('fill-reveal');

    expect(input('b1')).toHaveValue('walked');
    expect(input('b2')).toHaveValue('was');
    expect(screen.queryByTestId('fill-input-b3')).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('to hand in')).not.toBeInTheDocument();
    expectScore('答对 2/2', 2, 2);
  });

  it('resets answers, results and the score', () => {
    render(<TeachView {...makeTeachProps()} />);
    typeAnswer('b1', 'walked');
    typeAnswer('b2', 'is');
    click('fill-grade');
    expectScore('答对 1/3', 1, 3);
    // Grading only marks right/wrong; the answer stays folded until asked.
    expect(screen.queryByTestId('fill-card-body-b2')).not.toBeInTheDocument();
    click('fill-card-toggle-b2');
    expect(screen.getByTestId('fill-card-body-b2')).toBeInTheDocument();

    click('fill-reset');

    expect(screen.queryByTestId('fill-score')).not.toBeInTheDocument();
    for (const id of ['b1', 'b2', 'b3']) {
      expect(input(id)).toHaveValue('');
      expect(input(id)).not.toHaveAttribute('data-result');
      expect(input(id)).not.toHaveClass('border-emerald-500');
      expect(input(id)).not.toHaveClass('border-red-500');
      expect(screen.getByTestId(`fill-blank-${id}`)).not.toHaveAttribute('data-result');
      expect(screen.getByTestId(`fill-blank-${id}`)).not.toHaveClass('border-red-500');
      expect(screen.getByTestId(`fill-card-${id}`)).toHaveAttribute('data-expanded', 'false');
      expect(screen.queryByTestId(`fill-card-answer-${id}-0`)).not.toBeInTheDocument();
    }
    expect(screen.queryByText(/可接受答案|参考答案|答案：/)).not.toBeInTheDocument();
  });

  it('resets a revealed answer set back to an ungraded empty state', () => {
    render(<TeachView {...makeTeachProps()} />);
    click('fill-reveal');
    expect(input('b2')).toHaveValue('was');
    expect(screen.getByTestId('fill-score')).toBeInTheDocument();
    expect(screen.getByTestId('fill-card-b2')).toHaveAttribute('data-expanded', 'true');
    expect(screen.getByTestId('fill-card-body-b3')).toBeInTheDocument();

    click('fill-reset');
    expect(input('b2')).toHaveValue('');
    expect(screen.queryByTestId('fill-score')).not.toBeInTheDocument();
    for (const id of ['b1', 'b2', 'b3']) {
      expect(screen.getByTestId(`fill-card-${id}`)).toHaveAttribute('data-expanded', 'false');
      expect(screen.queryByTestId(`fill-card-body-${id}`)).not.toBeInTheDocument();
      expect(screen.queryByTestId(`fill-card-answer-${id}-0`)).not.toBeInTheDocument();
    }
    expect(screen.queryByText(/可接受答案|参考答案|答案：/)).not.toBeInTheDocument();

    click('fill-grade');
    expectScore('答对 0/3', 0, 3);
  });

  it('grades only the visible blanks and leaves hidden placeholders unmarked', () => {
    const block = makeInlineFillBlock();
    const questionResults = makeResults([
      ['b1', 'critical'],
      ['b2', 'warning'],
      ['b3', 'mastered'],
    ]);
    render(
      <TeachView {...makeTeachProps({ block, onlyDifficult: true, questionResults })} />,
    );
    typeAnswer('b1', 'walked');
    typeAnswer('b2', 'was');
    click('fill-grade');

    expectScore('答对 2/2', 2, 2);
    expect(input('b1')).toHaveAttribute('data-result', 'correct');
    expect(input('b2')).toHaveAttribute('data-result', 'correct');
    const hidden = screen.getByTestId('fill-blank-b3');
    expect(hidden).not.toHaveAttribute('data-result');
    expect(hidden).toHaveAttribute('data-hidden', 'true');
  });
});
