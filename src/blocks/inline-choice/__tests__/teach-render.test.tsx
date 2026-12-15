import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TeachView } from '../index';
import {
  B1_CLUE,
  P1_ZH,
  P2_ZH,
  TITLE,
  makeChoiceBlock,
  makeParagraph,
  makeResults,
  makeTeachProps,
} from './fixtures';

afterEach(cleanup);

function select(blankId: string): HTMLSelectElement {
  return screen.getByTestId(`choice-select-${blankId}`) as HTMLSelectElement;
}

describe('TeachView rendering', () => {
  it('renders the block title, subtitle and passage inside the teach root', () => {
    render(<TeachView {...makeTeachProps()} />);

    const root = screen.getByTestId('choice-teach');
    expect(root).toHaveAttribute('data-mode', 'teach');
    expect(root).toHaveAttribute('data-block-id', 'choice-1');
    expect(screen.getByTestId('choice-title')).toHaveTextContent(TITLE);
    expect(screen.getByTestId('choice-subtitle')).toBeInTheDocument();
    expect(screen.getByTestId('choice-passage')).toBeInTheDocument();
    expect(screen.getByTestId('choice-paragraph-p1')).toBeInTheDocument();
    expect(screen.getByTestId('choice-paragraph-p2')).toBeInTheDocument();
    expect(screen.getByTestId('choice-analysis-list')).toHaveAttribute('aria-label', '题目解析');
    expect(screen.getByTestId('choice-toolbar')).toBeInTheDocument();
    expect(screen.getByTestId('choice-grade')).toHaveTextContent('批改');
    expect(screen.getByTestId('choice-reveal')).toHaveTextContent('显示答案');
    expect(screen.getByTestId('choice-reset')).toHaveTextContent('重置');
  });

  it('renders a number badge and an inline select with English + zh options per visible blank', () => {
    render(<TeachView {...makeTeachProps()} />);

    expect(screen.getByTestId('choice-number-b1')).toHaveTextContent('21');
    expect(screen.getByTestId('choice-number-b2')).toHaveTextContent('22');
    expect(screen.getByTestId('choice-number-b3')).toHaveTextContent('23');

    const b1 = select('b1');
    expect(b1).toHaveAttribute('aria-label', '第 21 题');
    expect(b1).toHaveValue('');
    expect(Array.from(within(b1).getAllByRole('option')).map((option) => option.textContent)).toEqual([
      '选择选项',
      'A. tired（疲惫的）',
      'B. nervous（紧张的）',
      'C. excited（兴奋的）',
      'D. calm（平静的）',
    ]);

    // An option without a zh gloss renders without empty parentheses.
    expect(
      Array.from(within(select('b2')).getAllByRole('option')).map((option) => option.textContent),
    ).toEqual(['选择选项', 'A. possible（可能的）', 'B. impossible', 'C. important（重要的）', 'D. easy（容易的）']);

    // The blank's English prose is route through the shared ClickableText engine.
    expect(within(screen.getByTestId('choice-paragraph-p1')).getByRole('button', { name: 'speech' })).toBeInTheDocument();
    expect(within(screen.getByTestId('choice-paragraph-p2')).getByRole('button', { name: 'talk' })).toBeInTheDocument();
  });

  it('shows the Chinese translation only when showTranslation is on', () => {
    const { rerender } = render(<TeachView {...makeTeachProps({ showTranslation: false })} />);
    expect(screen.queryByTestId('paragraph-translation')).not.toBeInTheDocument();

    rerender(<TeachView {...makeTeachProps({ showTranslation: true })} />);
    const translations = screen.getAllByTestId('paragraph-translation');
    expect(translations).toHaveLength(2);
    expect(translations[0]).toHaveTextContent(P1_ZH);
    expect(translations[1]).toHaveTextContent(P2_ZH);
  });

  it('renders hidden blanks as static numbered placeholders without a select or card', () => {
    const block = makeChoiceBlock();
    const questionResults = makeResults([
      ['b1', 'critical'],
      ['b2', 'warning'],
      ['b3', 'mastered'],
    ]);
    render(<TeachView {...makeTeachProps({ block, onlyDifficult: true, questionResults })} />);

    expect(screen.queryByTestId('choice-select-b3')).not.toBeInTheDocument();
    expect(screen.queryByTestId('choice-card-b3')).not.toBeInTheDocument();
    expect(screen.queryByTestId('choice-blank-b3')).not.toBeInTheDocument();

    const placeholder = screen.getByTestId('choice-placeholder-23');
    expect(placeholder).toHaveAttribute('data-placeholder', 'true');
    expect(within(placeholder).getByTestId('choice-placeholder-number-23')).toHaveTextContent('23');
    expect(placeholder).toHaveTextContent('____');

    // Visible blanks stay interactive and keep their cards.
    expect(select('b1')).toBeInTheDocument();
    expect(select('b2')).toBeInTheDocument();
    expect(screen.getByTestId('choice-card-b1')).toBeInTheDocument();
    expect(screen.getByTestId('choice-card-b2')).toBeInTheDocument();
    expect(screen.queryByTestId('choice-empty')).not.toBeInTheDocument();
  });

  it('renders an orphan {{number}} token as an unnumbered-safe static placeholder', () => {
    const block = makeChoiceBlock({
      paragraphs: [
        makeParagraph('p1', 'I felt {{21}} and it was {{22}} to stay calm.'),
        makeParagraph('p2', '{{23}} I was nervous, I {{99}} finished.'),
      ],
    });
    render(<TeachView {...makeTeachProps({ block })} />);

    const orphan = screen.getByTestId('choice-placeholder-99');
    expect(orphan).toHaveTextContent('____');
    expect(within(orphan).getByTestId('choice-placeholder-number-99')).toHaveTextContent('99');
    expect(screen.queryByTestId('choice-select-99')).not.toBeInTheDocument();
  });

  it('shows the onlyDifficult empty state, keeps the passage placeholders and hides the toolbar', () => {
    const block = makeChoiceBlock();
    const questionResults = makeResults([
      ['b1', 'mastered'],
      ['b2', 'mastered'],
      ['b3', 'mastered'],
    ]);
    const { rerender } = render(
      <TeachView {...makeTeachProps({ block, onlyDifficult: true, questionResults })} />,
    );

    const empty = screen.getByTestId('choice-empty');
    expect(empty).toHaveAttribute('role', 'status');
    expect(empty).toHaveTextContent('当前筛选下没有需要讲评的题目');
    expect(screen.queryByTestId('choice-toolbar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('choice-grade')).not.toBeInTheDocument();
    expect(screen.queryByTestId('choice-reveal')).not.toBeInTheDocument();
    expect(screen.queryByTestId('choice-reset')).not.toBeInTheDocument();
    expect(screen.queryAllByRole('combobox')).toHaveLength(0);
    expect(screen.queryByTestId('choice-analysis-list')).not.toBeInTheDocument();
    expect(screen.queryByTestId('choice-card-b1')).not.toBeInTheDocument();
    expect(screen.getByTestId('choice-title')).toBeInTheDocument();

    // Hidden blanks still appear as static numbered placeholders in the passage.
    for (const [gapNumber, blankId] of [
      ['21', 'b1'],
      ['22', 'b2'],
      ['23', 'b3'],
    ] as const) {
      expect(screen.getByTestId(`choice-placeholder-${gapNumber}`)).toBeInTheDocument();
      expect(screen.queryByTestId(`choice-blank-${blankId}`)).not.toBeInTheDocument();
    }

    // Unrated blanks count as not-difficult as well.
    rerender(<TeachView {...makeTeachProps({ block, onlyDifficult: true })} />);
    expect(screen.getByTestId('choice-empty')).toBeInTheDocument();
  });

  it('renders collapsed analysis cards that expand to show meanings, answer, clue, tag and rater', () => {
    render(<TeachView {...makeTeachProps()} />);

    const card = screen.getByTestId('choice-card-b1');
    expect(card).toHaveAttribute('data-active', 'false');
    expect(card).toHaveAttribute('data-expanded', 'false');
    expect(screen.queryByTestId('choice-card-body-b1')).not.toBeInTheDocument();
    // Header facts are visible while collapsed; the standard answer is not.
    expect(screen.getByTestId('choice-card-number-b1')).toHaveTextContent('第 21 题');
    expect(screen.queryByTestId('choice-answer-b1')).not.toBeInTheDocument();
    expect(card.textContent).not.toContain('答案：B');
    expect(screen.getByTestId('choice-tag-b1')).toHaveTextContent('语境词义');
    expect(within(card).getByTestId('difficulty-critical')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('choice-card-toggle-b1'));
    expect(card).toHaveAttribute('data-expanded', 'true');
    expect(screen.getByTestId('choice-answer-b1')).toHaveTextContent('答案：B');
    const body = screen.getByTestId('choice-card-body-b1');
    expect(body).toBeInTheDocument();

    // Four option meanings: English + optional zh.
    const options = within(body).getAllByTestId(/^choice-card-option-b1-/);
    expect(options).toHaveLength(4);
    expect(within(body).getByTestId('choice-card-option-b1-A')).toHaveTextContent('tired');
    expect(within(body).getByTestId('choice-card-option-b1-A')).toHaveTextContent('疲惫的');
    expect(within(body).getByTestId('choice-card-option-b1-B')).toHaveTextContent('nervous');
    expect(within(body).getByTestId('choice-card-option-b1-B')).toHaveTextContent('紧张的');
    expect(within(body).getByTestId('choice-card-option-b1-B')).toHaveAttribute('data-answer', 'true');
    expect(within(body).getByTestId('choice-card-option-answer-b1-B')).toHaveTextContent('正确选项');
    expect(within(body).getByTestId('choice-card-option-b1-A')).toHaveAttribute('data-answer', 'false');

    // Clue and tag are shown in the expanded body.
    expect(screen.getByTestId('choice-clue-b1')).toHaveTextContent(B1_CLUE);
    expect(within(card).getByTestId('choice-tag-b1')).toHaveTextContent('语境词义');
  });

  it('renders the shared BlockExtrasBar with structure nodes and key expressions', () => {
    const block = makeChoiceBlock({
      structureNodes: [{ label: '开篇', summary: '交代演讲前的紧张心情', quote: 'I felt nervous' }],
      keyExpressions: [{ en: 'stay calm', zh: '保持冷静' }],
    });
    render(<TeachView {...makeTeachProps({ block })} />);

    expect(screen.getByTestId('block-extras')).toBeInTheDocument();
    expect(screen.getByTestId('extras-toggle-structure')).toHaveTextContent('语篇结构（1）');
    fireEvent.click(screen.getByTestId('extras-toggle-structure'));
    expect(screen.getByTestId('structure-nodes')).toHaveTextContent('交代演讲前的紧张心情');
    fireEvent.click(screen.getByTestId('extras-toggle-expressions'));
    expect(screen.getByTestId('key-expressions')).toHaveTextContent('stay calm');
    expect(screen.getByTestId('key-expressions')).toHaveTextContent('保持冷静');
  });

  it('omits the extras bar when the block carries no extras', () => {
    render(<TeachView {...makeTeachProps()} />);
    expect(screen.queryByTestId('block-extras')).not.toBeInTheDocument();
  });
});
