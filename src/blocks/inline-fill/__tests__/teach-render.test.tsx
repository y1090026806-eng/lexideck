import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TeachView } from '../index';
import {
  makeBlank,
  makeInlineFillBlock,
  makeParagraph,
  makeResults,
  makeTeachProps,
} from './fixtures';

afterEach(cleanup);

describe('TeachView rendering', () => {
  it('renders the header, passage, numbered inputs and hints', () => {
    render(<TeachView {...makeTeachProps()} />);

    expect(screen.getByTestId('fill-teach')).toBeInTheDocument();
    expect(screen.getByTestId('fill-title')).toHaveTextContent('语法填空：A Morning Routine');
    expect(screen.getByTestId('fill-subtitle')).toHaveTextContent('Unit 3 语法填空');
    expect(screen.getByTestId('fill-paragraph-p1')).toBeInTheDocument();
    expect(screen.getByTestId('fill-paragraph-p2')).toBeInTheDocument();

    const input1 = screen.getByTestId('fill-input-b1');
    expect(input1.tagName).toBe('INPUT');
    expect(input1).toHaveValue('');
    expect(screen.getByTestId('fill-input-b2')).toBeInTheDocument();
    expect(screen.getByTestId('fill-input-b3')).toBeInTheDocument();

    expect(screen.getByTestId('fill-blank-number-b1')).toHaveTextContent('36');
    expect(screen.getByTestId('fill-blank-number-b2')).toHaveTextContent('37');
    expect(screen.getByTestId('fill-blank-number-b3')).toHaveTextContent('38');
    expect(screen.getByTestId('fill-hint-b1')).toHaveTextContent('(walk)');
    expect(screen.getByTestId('fill-hint-b2')).toHaveTextContent('(be)');
    expect(screen.getByTestId('fill-hint-b3')).toHaveTextContent('(hand in)');

    // No grading yet: neutral styling and no result markers.
    expect(input1).not.toHaveAttribute('data-result');
    expect(screen.getByTestId('fill-blank-b1')).not.toHaveAttribute('data-result');
  });

  it('omits hints that are missing, empty, whitespace-only or pre-wrapped duplicates', () => {
    const block = makeInlineFillBlock({
      blanks: [
        makeBlank({ id: 'b1', number: '36', hint: '  be  ' }),
        makeBlank({ id: 'b2', number: '37', hint: '   ' }),
        makeBlank({ id: 'b3', number: '38' }),
        makeBlank({ id: 'b4', number: '39', hint: '(be)' }),
      ],
      paragraphs: [makeParagraph('p1', 'A {{36}} B {{37}} C {{38}} D {{39}} E.')],
    });
    render(<TeachView {...makeTeachProps({ block })} />);

    expect(screen.getByTestId('fill-hint-b1')).toHaveTextContent('(be)');
    expect(screen.queryByTestId('fill-hint-b2')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fill-hint-b3')).not.toBeInTheDocument();
    expect(screen.getByTestId('fill-hint-b4')).toHaveTextContent('(be)');
  });

  it('shows the Chinese translation only when showTranslation is on and zh exists', () => {
    const { rerender } = render(<TeachView {...makeTeachProps()} />);
    expect(screen.queryByTestId('fill-translation-p1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fill-translation-p2')).not.toBeInTheDocument();
    expect(screen.queryByText('她昨天步行去上学，而且她很高兴。')).not.toBeInTheDocument();

    rerender(<TeachView {...makeTeachProps({ showTranslation: true })} />);
    expect(screen.getByTestId('fill-translation-p1')).toHaveTextContent(
      '她昨天步行去上学，而且她很高兴。',
    );
    expect(screen.getByTestId('fill-translation-p2')).toHaveTextContent('老师让她按时交作业。');
  });

  it('does not render a translation for a paragraph without zh', () => {
    const block = makeInlineFillBlock({
      paragraphs: [makeParagraph('p1', 'She {{36}} to school.')],
      blanks: [makeBlank({ id: 'b1', number: '36', acceptedAnswers: ['walked'] })],
    });
    render(<TeachView {...makeTeachProps({ block, showTranslation: true })} />);
    expect(screen.queryByTestId('fill-translation-p1')).not.toBeInTheDocument();
  });

  it('renders no title/subtitle elements when the block has none', () => {
    const block = makeInlineFillBlock({ title: '', subtitle: undefined });
    render(<TeachView {...makeTeachProps({ block })} />);
    expect(screen.queryByTestId('fill-title')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fill-subtitle')).not.toBeInTheDocument();
    expect(screen.getByTestId('fill-teach')).toBeInTheDocument();
  });

  it('keeps hidden blanks in the passage as static numbered placeholders without inputs', () => {
    const block = makeInlineFillBlock();
    const questionResults = makeResults([
      ['b1', 'critical'],
      ['b2', 'warning'],
      ['b3', 'mastered'],
    ]);
    render(
      <TeachView
        {...makeTeachProps({ block, onlyDifficult: true, questionResults })}
      />,
    );

    const hidden = screen.getByTestId('fill-blank-b3');
    expect(hidden).toHaveAttribute('data-hidden', 'true');
    expect(hidden).toHaveAttribute('data-static', 'true');
    expect(screen.getByTestId('fill-placeholder-number-b3')).toHaveTextContent('38');
    expect(screen.getByTestId('fill-placeholder-b3')).toHaveTextContent('____');

    expect(screen.queryByTestId('fill-input-b3')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fill-hint-b3')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fill-card-b3')).not.toBeInTheDocument();

    // Visible blanks still get inputs, hints and cards.
    expect(screen.getByTestId('fill-input-b1')).toBeInTheDocument();
    expect(screen.getByTestId('fill-input-b2')).toBeInTheDocument();
    expect(screen.getByTestId('fill-card-b1')).toBeInTheDocument();
    expect(screen.getByTestId('fill-card-b2')).toBeInTheDocument();
    expect(screen.getByTestId('fill-blank-b1')).not.toHaveAttribute('data-hidden');
  });

  it('renders a static placeholder for a gap that has no matching blank', () => {
    const block = makeInlineFillBlock({
      paragraphs: [makeParagraph('p1', 'A {{99}} gap and {{36}} here.')],
      blanks: [makeBlank({ id: 'b1', number: '36', hint: 'walk', acceptedAnswers: ['walked'] })],
    });
    render(<TeachView {...makeTeachProps({ block })} />);

    expect(screen.getByTestId('fill-placeholder-number-99')).toHaveTextContent('99');
    expect(screen.getByTestId('fill-placeholder-gap-99')).toHaveTextContent('____');
    expect(screen.queryByTestId('fill-input-99')).not.toBeInTheDocument();
    expect(screen.getByTestId('fill-input-b1')).toBeInTheDocument();
  });

  it('renders the 批改 / 显示答案 / 重置 toolbar and hides the score before grading', () => {
    render(<TeachView {...makeTeachProps()} />);
    const toolbar = screen.getByRole('toolbar', { name: '语法填空操作' });
    expect(toolbar).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '批改' })).toHaveTextContent('批改');
    expect(screen.getByRole('button', { name: '显示答案' })).toHaveTextContent('显示答案');
    expect(screen.getByRole('button', { name: '重置' })).toHaveTextContent('重置');
    expect(screen.getByTestId('fill-grade')).toBeInTheDocument();
    expect(screen.getByTestId('fill-reveal')).toBeInTheDocument();
    expect(screen.getByTestId('fill-reset')).toBeInTheDocument();
    expect(screen.queryByTestId('fill-score')).not.toBeInTheDocument();
  });

  it('keeps words clickable through the shared word engine', () => {
    render(<TeachView {...makeTeachProps()} />);
    expect(screen.getByRole('button', { name: 'yesterday' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'teacher' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'homework' })).toBeInTheDocument();
    expect(screen.getAllByTestId('word-token').length).toBeGreaterThan(0);
  });

  it('renders the extras bar for structure nodes and key expressions', () => {
    const block = makeInlineFillBlock({
      structureNodes: [
        {
          label: '背景引入',
          summary: '交代早晨例行活动。',
          quote: 'She walks to school every morning.',
        },
      ],
      keyExpressions: [{ en: 'on time', zh: '按时', usage: 'hand in the homework on time' }],
    });
    render(<TeachView {...makeTeachProps({ block })} />);

    expect(screen.getByTestId('block-extras')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('extras-toggle-structure'));
    expect(screen.getByTestId('structure-nodes')).toHaveTextContent('背景引入');
    expect(screen.getByText('交代早晨例行活动。')).toBeInTheDocument();

    expect(screen.queryByTestId('key-expressions')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('extras-toggle-expressions'));
    expect(screen.getByTestId('key-expressions')).toHaveTextContent('按时');
    expect(screen.getByText('hand in the homework on time')).toBeInTheDocument();
  });

  it('omits the extras bar when the block has no structure nodes or expressions', () => {
    render(<TeachView {...makeTeachProps()} />);
    expect(screen.queryByTestId('block-extras')).not.toBeInTheDocument();
  });
});
