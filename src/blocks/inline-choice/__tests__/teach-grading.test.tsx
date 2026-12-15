import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TeachView } from '../index';
import { makeChoiceBlock, makeResults, makeTeachProps } from './fixtures';

afterEach(cleanup);

function select(blankId: string): HTMLSelectElement {
  return screen.getByTestId(`choice-select-${blankId}`) as HTMLSelectElement;
}

function choose(blankId: string, label: string): void {
  fireEvent.change(select(blankId), { target: { value: label } });
}

function click(testId: string): void {
  fireEvent.click(screen.getByTestId(testId));
}

function expectScore(score: string, correct: number, total: number): void {
  const badge = screen.getByTestId('choice-score');
  expect(badge).toHaveTextContent(score);
  expect(badge).toHaveAttribute('data-correct', String(correct));
  expect(badge).toHaveAttribute('data-total', String(total));
}

describe('TeachView grading', () => {
  it('grades correct, wrong and unanswered blanks and shows 答对 x/y', () => {
    render(<TeachView {...makeTeachProps()} />);
    choose('b1', 'B');
    choose('b2', 'A');
    // b3 is left unanswered on purpose.
    click('choice-grade');

    expectScore('答对 1/3', 1, 3);
    expect(screen.getByRole('status')).toHaveTextContent('答对 1/3');

    // Correct: select, blank wrapper and analysis card all carry the result.
    expect(select('b1')).toHaveAttribute('data-result', 'correct');
    expect(select('b1')).toHaveClass('border-emerald-500');
    expect(screen.getByTestId('choice-blank-b1')).toHaveAttribute('data-result', 'correct');
    expect(screen.getByTestId('choice-blank-b1')).toHaveClass('border-emerald-500');
    expect(screen.getByTestId('choice-card-b1')).toHaveAttribute('data-result', 'correct');
    expect(screen.getByTestId('choice-card-b1')).toHaveClass('border-emerald-500');
    expect(screen.queryByTestId('choice-answer-hint-b1')).not.toBeInTheDocument();

    // Wrong: red borders and data-result="wrong", but the standard answer stays hidden.
    expect(select('b2')).toHaveAttribute('data-result', 'wrong');
    expect(select('b2')).toHaveClass('border-red-500');
    expect(select('b2')).not.toHaveClass('border-emerald-500');
    expect(screen.getByTestId('choice-blank-b2')).toHaveAttribute('data-result', 'wrong');
    expect(screen.getByTestId('choice-blank-b2')).toHaveClass('border-red-500');
    expect(screen.getByTestId('choice-card-b2')).toHaveAttribute('data-result', 'wrong');
    expect(screen.getByTestId('choice-card-b2')).toHaveClass('border-red-500');
    expect(screen.queryByTestId('choice-answer-hint-b2')).not.toBeInTheDocument();
    expect(screen.queryByTestId('choice-answer-b2')).not.toBeInTheDocument();

    // Unanswered counts as wrong.
    expect(select('b3')).toHaveValue('');
    expect(select('b3')).toHaveAttribute('data-result', 'wrong');
    expect(screen.getByTestId('choice-blank-b3')).toHaveClass('border-red-500');
    expect(screen.getByTestId('choice-card-b3')).toHaveAttribute('data-result', 'wrong');
    expect(screen.queryByTestId('choice-answer-hint-b3')).not.toBeInTheDocument();
    expect(screen.queryByTestId('choice-card-body-b3')).not.toBeInTheDocument();
    expect(screen.queryByText(/正确答案|答案：/)).not.toBeInTheDocument();
  });

  it('keeps results and the score private until 批改 is clicked', () => {
    render(<TeachView {...makeTeachProps()} />);
    choose('b1', 'B');
    choose('b2', 'C');

    expect(screen.queryByTestId('choice-score')).not.toBeInTheDocument();
    for (const id of ['b1', 'b2', 'b3']) {
      expect(select(id)).toHaveAttribute('data-result', 'ungraded');
      expect(select(id)).not.toHaveClass('border-emerald-500');
      expect(select(id)).not.toHaveClass('border-red-500');
      expect(screen.getByTestId(`choice-blank-${id}`)).toHaveAttribute('data-result', 'ungraded');
      expect(screen.getByTestId(`choice-card-${id}`)).toHaveAttribute('data-result', 'ungraded');
      expect(screen.queryByTestId(`choice-answer-hint-${id}`)).not.toBeInTheDocument();
    }

    click('choice-grade');
    expectScore('答对 2/3', 2, 3);
    expect(select('b1')).toHaveAttribute('data-result', 'correct');
    expect(select('b3')).toHaveAttribute('data-result', 'wrong');
  });

  it('never marks an unanswered blank correct, even when graded immediately', () => {
    render(<TeachView {...makeTeachProps()} />);
    click('choice-grade');

    expectScore('答对 0/3', 0, 3);
    for (const id of ['b1', 'b2', 'b3']) {
      expect(select(id)).toHaveValue('');
      expect(select(id)).toHaveAttribute('data-result', 'wrong');
      expect(select(id)).toHaveClass('border-red-500');
      expect(screen.getByTestId(`choice-blank-${id}`)).toHaveClass('border-red-500');
      expect(screen.getByTestId(`choice-card-${id}`)).toHaveAttribute('data-result', 'wrong');
    }
    expect(screen.queryByText(/正确答案|答案：/)).not.toBeInTheDocument();
    for (const id of ['b1', 'b2', 'b3']) {
      expect(screen.queryByTestId(`choice-answer-hint-${id}`)).not.toBeInTheDocument();
      expect(screen.queryByTestId(`choice-answer-${id}`)).not.toBeInTheDocument();
    }
  });

  it('updates score, borders and card state live after grading when choices change', () => {
    render(<TeachView {...makeTeachProps()} />);
    choose('b1', 'B');
    choose('b2', 'C');
    choose('b3', 'A');
    click('choice-grade');
    expectScore('答对 3/3', 3, 3);

    // Change b2 to a wrong label: results flip live, no second 批改 needed.
    choose('b2', 'A');
    expectScore('答对 2/3', 2, 3);
    expect(select('b2')).toHaveAttribute('data-result', 'wrong');
    expect(select('b2')).toHaveClass('border-red-500');
    expect(screen.queryByTestId('choice-answer-hint-b2')).not.toBeInTheDocument();
    expect(screen.getByTestId('choice-card-b2')).toHaveAttribute('data-result', 'wrong');
    expect(select('b1')).toHaveAttribute('data-result', 'correct');

    // Change it back: correct again.
    choose('b2', 'C');
    expectScore('答对 3/3', 3, 3);
    expect(select('b2')).toHaveAttribute('data-result', 'correct');
    expect(select('b2')).toHaveClass('border-emerald-500');
    expect(screen.queryByTestId('choice-answer-hint-b2')).not.toBeInTheDocument();

    // Clearing an answer after grading makes it wrong again.
    choose('b1', '');
    expectScore('答对 2/3', 2, 3);
    expect(select('b1')).toHaveAttribute('data-result', 'wrong');
    expect(screen.queryByTestId('choice-answer-hint-b1')).not.toBeInTheDocument();

    choose('b1', 'B');
    expectScore('答对 3/3', 3, 3);
  });

  it('marks the chosen and correct options on the analysis card once graded', () => {
    render(<TeachView {...makeTeachProps()} />);
    choose('b1', 'A');
    choose('b2', 'C');
    choose('b3', 'A');
    click('choice-grade');
    expectScore('答对 2/3', 2, 3);

    // b1 was answered wrongly with A; expand its card and inspect the markers.
    click('choice-card-toggle-b1');
    expect(screen.getByTestId('choice-card-b1')).toHaveAttribute('data-expanded', 'true');
    const optionA = screen.getByTestId('choice-card-option-b1-A');
    expect(optionA).toHaveAttribute('data-answer', 'false');
    expect(optionA).toHaveAttribute('data-selected', 'true');
    expect(screen.getByTestId('choice-card-option-selected-b1-A')).toHaveTextContent('你的选择');
    expect(screen.getByTestId('choice-card-option-b1-B')).toHaveAttribute('data-answer', 'true');
    expect(screen.getByTestId('choice-card-option-b1-B')).toHaveAttribute('data-selected', 'false');
    expect(screen.getByTestId('choice-card-option-answer-b1-B')).toHaveTextContent('正确选项');
    expect(within(screen.getByTestId('choice-card-b1')).getByTestId('choice-answer-b1')).toHaveTextContent(
      '答案：B',
    );

    // b2 was answered correctly with C: the same option is both answer and choice.
    click('choice-card-toggle-b2');
    expect(screen.getByTestId('choice-card-option-b2-C')).toHaveAttribute('data-answer', 'true');
    expect(screen.getByTestId('choice-card-option-b2-C')).toHaveAttribute('data-selected', 'true');
    expect(screen.getByTestId('choice-card-option-selected-b2-C')).toHaveTextContent('你的选择');
    expect(screen.getByTestId('choice-card-option-answer-b2-C')).toHaveTextContent('正确选项');
  });

  it('reveals every visible blank answer and grades all correct', () => {
    render(<TeachView {...makeTeachProps()} />);
    choose('b1', 'A');
    click('choice-reveal');

    expect(select('b1')).toHaveValue('B');
    expect(select('b2')).toHaveValue('C');
    expect(select('b3')).toHaveValue('A');
    expectScore('答对 3/3', 3, 3);
    for (const id of ['b1', 'b2', 'b3']) {
      expect(select(id)).toHaveAttribute('data-result', 'correct');
      expect(select(id)).toHaveClass('border-emerald-500');
      expect(screen.getByTestId(`choice-blank-${id}`)).toHaveClass('border-emerald-500');
      expect(screen.getByTestId(`choice-card-${id}`)).toHaveAttribute('data-result', 'correct');
      expect(screen.queryByTestId(`choice-answer-hint-${id}`)).not.toBeInTheDocument();
    }
  });

  it('reveals and grades only visible blanks when onlyDifficult is on', () => {
    const block = makeChoiceBlock();
    const questionResults = makeResults([
      ['b1', 'critical'],
      ['b2', 'warning'],
      ['b3', 'mastered'],
    ]);
    render(<TeachView {...makeTeachProps({ block, onlyDifficult: true, questionResults })} />);

    click('choice-reveal');

    expect(select('b1')).toHaveValue('B');
    expect(select('b2')).toHaveValue('C');
    expect(screen.queryByTestId('choice-select-b3')).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('A')).not.toBeInTheDocument();
    expect(screen.getByTestId('choice-placeholder-23')).toBeInTheDocument();
    expectScore('答对 2/2', 2, 2);
    expect(screen.getByTestId('choice-card-b1')).toHaveAttribute('data-result', 'correct');
  });

  it('grades only visible blanks and leaves hidden placeholders unmarked', () => {
    const block = makeChoiceBlock();
    const questionResults = makeResults([
      ['b1', 'critical'],
      ['b2', 'warning'],
      ['b3', 'mastered'],
    ]);
    render(<TeachView {...makeTeachProps({ block, onlyDifficult: true, questionResults })} />);
    choose('b1', 'A');
    choose('b2', 'C');
    click('choice-grade');

    expectScore('答对 1/2', 1, 2);
    expect(select('b1')).toHaveAttribute('data-result', 'wrong');
    expect(select('b2')).toHaveAttribute('data-result', 'correct');
    const hidden = screen.getByTestId('choice-placeholder-23');
    expect(hidden).not.toHaveAttribute('data-result');
    expect(hidden).toHaveAttribute('data-placeholder', 'true');
    expect(screen.queryByTestId('choice-card-b3')).not.toBeInTheDocument();
  });

  it('resets answers, results, card bodies and the score', () => {
    render(<TeachView {...makeTeachProps()} />);
    choose('b1', 'B');
    choose('b2', 'A');
    click('choice-grade');
    expectScore('答对 1/3', 1, 3);
    expect(screen.queryByTestId('choice-card-body-b2')).not.toBeInTheDocument();
    // Opening a card by hand is the only way to see the answer while asking.
    click('choice-card-toggle-b2');
    expect(screen.getByTestId('choice-card-body-b2')).toBeInTheDocument();

    click('choice-reset');

    expect(screen.queryByTestId('choice-score')).not.toBeInTheDocument();
    for (const id of ['b1', 'b2', 'b3']) {
      expect(select(id)).toHaveValue('');
      expect(select(id)).toHaveAttribute('data-result', 'ungraded');
      expect(select(id)).not.toHaveClass('border-emerald-500');
      expect(select(id)).not.toHaveClass('border-red-500');
      expect(screen.getByTestId(`choice-blank-${id}`)).toHaveAttribute('data-result', 'ungraded');
      expect(screen.getByTestId(`choice-blank-${id}`)).not.toHaveClass('border-red-500');
      expect(screen.getByTestId(`choice-card-${id}`)).toHaveAttribute('data-result', 'ungraded');
      expect(screen.queryByTestId(`choice-answer-hint-${id}`)).not.toBeInTheDocument();
      expect(screen.queryByTestId(`choice-card-body-${id}`)).not.toBeInTheDocument();
      expect(screen.queryByTestId(`choice-answer-${id}`)).not.toBeInTheDocument();
      expect(screen.getByTestId(`choice-card-${id}`)).toHaveAttribute('data-expanded', 'false');
    }
  });

  it('resets a revealed answer set back to an ungraded empty state', () => {
    render(<TeachView {...makeTeachProps()} />);
    click('choice-reveal');
    expect(select('b2')).toHaveValue('C');
    expect(screen.getByTestId('choice-score')).toBeInTheDocument();

    click('choice-reset');
    expect(select('b2')).toHaveValue('');
    expect(screen.queryByTestId('choice-score')).not.toBeInTheDocument();

    click('choice-grade');
    expectScore('答对 0/3', 0, 3);
  });

  it('shows the rater state from questionResults and reports ratings without jumping', () => {
    const props = makeTeachProps({
      questionResults: makeResults([['b1', 'critical'], ['b2', 'warning']]),
    });
    render(<TeachView {...props} />);
    const card = screen.getByTestId('choice-card-b1');
    const card2 = screen.getByTestId('choice-card-b2');
    expect(within(card).getByTestId('difficulty-critical')).toHaveAttribute('aria-pressed', 'true');
    expect(within(card2).getByTestId('difficulty-warning')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(within(card).getByTestId('difficulty-mastered'));
    expect(props.onRateQuestion).toHaveBeenCalledWith('b1', '21', 'vocab_context', 'mastered');
    expect(props.onSpotlightJump).not.toHaveBeenCalled();
    expect(card).toHaveAttribute('data-active', 'false');
  });
});
