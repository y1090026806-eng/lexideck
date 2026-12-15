import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PrintView } from '../index';
import {
  B1_ANALYSIS,
  B2_ANALYSIS,
  B3_ANALYSIS,
  SUBTITLE,
  TITLE,
  makeBlank,
  makeInlineFillBlock,
  makeParagraph,
  makePrintProps,
  makeResults,
} from './fixtures';

afterEach(cleanup);

function root(): HTMLElement {
  return screen.getByTestId('fill-print');
}

describe('PrintView worksheet', () => {
  it('prints a compact numbered worksheet with hints and no answers or inputs', () => {
    render(<PrintView {...makePrintProps()} />);

    expect(root()).toHaveAttribute('data-block-id', 'fill-1');
    expect(root()).toHaveAttribute('data-include-answers', 'false');
    expect(root()).toHaveClass('print:text-xs');
    expect(screen.getByTestId('fill-print-title')).toHaveTextContent(TITLE);
    expect(screen.getByTestId('fill-print-subtitle')).toHaveTextContent(SUBTITLE);

    // Print is static: no inputs, no toolbar, no blank cards.
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.queryByTestId('fill-input-b1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fill-toolbar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fill-grade')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fill-print-answers')).not.toBeInTheDocument();

    expect(screen.getByTestId('fill-print-paragraph-p1')).toBeInTheDocument();
    expect(screen.getByTestId('fill-print-paragraph-p2')).toBeInTheDocument();
    for (const [id, number, hint] of [
      ['b1', '36.', '(walk)'],
      ['b2', '37.', '(be)'],
      ['b3', '38.', '(hand in)'],
    ] as const) {
      expect(screen.getByTestId(`fill-print-blank-${id}`)).toBeInTheDocument();
      expect(screen.getByTestId(`fill-print-number-${id}`)).toHaveTextContent(number);
      expect(screen.getByTestId(`fill-print-hint-${id}`)).toHaveTextContent(hint);
      expect(screen.getByTestId(`fill-print-blank-${id}`)).toHaveTextContent('______');
    }

    // Answers, tags, analyses and accepted-answer text are all withheld.
    const text = root().textContent ?? '';
    expect(text).not.toContain('答案与解析');
    expect(text).not.toContain('解析：');
    expect(text).not.toContain('walked');
    expect(text).not.toContain('to hand in');
    expect(text).not.toContain('时态语态');
    expect(text).not.toContain('非谓语动词');
    for (const id of ['b1', 'b2', 'b3']) {
      expect(screen.queryByTestId(`fill-print-answer-${id}`)).not.toBeInTheDocument();
    }

    // Prose runs still come from ClickableText so word lookup survives printing.
    const tokens = screen.getAllByTestId('word-token');
    expect(tokens.some((token) => token.textContent === 'yesterday')).toBe(true);
    expect(tokens.some((token) => token.textContent === 'teacher')).toBe(true);
  });

  it('adds answers, knowledge tags and analyses only when includeAnswers is on', () => {
    render(<PrintView {...makePrintProps({ includeAnswers: true })} />);

    expect(root()).toHaveAttribute('data-include-answers', 'true');
    expect(screen.getByTestId('fill-print-answers')).toBeInTheDocument();
    expect(screen.getByText('答案与解析')).toBeInTheDocument();

    const expected = [
      { id: 'b1', number: '36.', answer: 'walked', tag: '时态语态', analysis: B1_ANALYSIS },
      { id: 'b2', number: '37.', answer: 'was / felt', tag: '时态语态', analysis: B2_ANALYSIS },
      {
        id: 'b3',
        number: '38.',
        answer: 'to hand in / to hand',
        tag: '非谓语动词',
        analysis: B3_ANALYSIS,
      },
    ];
    for (const { id, number, answer, tag, analysis } of expected) {
      const row = screen.getByTestId(`fill-print-answer-${id}`);
      expect(row).toHaveTextContent(number);
      expect(screen.getByTestId(`fill-print-answer-text-${id}`)).toHaveTextContent(answer);
      expect(screen.getByTestId(`fill-print-answer-tag-${id}`)).toHaveTextContent(tag);
      expect(screen.getByTestId(`fill-print-analysis-${id}`)).toHaveTextContent(`解析：${analysis}`);
    }

    // Answers sit after the worksheet paragraphs, in blank order.
    const paragraphs = screen.getByTestId('fill-print-paragraphs');
    const answers = screen.getByTestId('fill-print-answers');
    expect(paragraphs.compareDocumentPosition(answers)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    // Numbered blanks and hints are still printed alongside the answer key.
    expect(screen.getByTestId('fill-print-hint-b2')).toHaveTextContent('(be)');
    expect(screen.getByTestId('fill-print-number-b3')).toHaveTextContent('38.');
  });

  it('prints only difficult blanks with the rest reduced to numbered placeholders', () => {
    const questionResults = makeResults([
      ['b1', 'warning'],
      ['b2', 'critical'],
      ['b3', 'mastered'],
    ]);
    render(
      <PrintView
        {...makePrintProps({ onlyDifficult: true, questionResults, includeAnswers: true })}
      />,
    );

    expect(screen.getByTestId('fill-print-blank-b1')).toBeInTheDocument();
    expect(screen.getByTestId('fill-print-blank-b2')).toBeInTheDocument();
    expect(screen.queryByTestId('fill-print-blank-b3')).not.toBeInTheDocument();

    const placeholder = screen.getByTestId('fill-print-placeholder-38');
    expect(placeholder).toHaveAttribute('data-static', 'true');
    expect(placeholder).toHaveTextContent('____');
    expect(screen.queryByTestId('fill-print-hint-b3')).not.toBeInTheDocument();

    expect(screen.getByTestId('fill-print-answer-b1')).toBeInTheDocument();
    expect(screen.getByTestId('fill-print-answer-b2')).toBeInTheDocument();
    expect(screen.queryByTestId('fill-print-answer-b3')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fill-print-analysis-b3')).not.toBeInTheDocument();
    // The difficult-only sheet never leaks a hidden blank's answer or analysis.
    const answersText = screen.getByTestId('fill-print-answers').textContent ?? '';
    expect(answersText).not.toContain('to hand');
    expect(answersText).not.toContain(B3_ANALYSIS);
    expect(answersText).toContain('was / felt');
    expect(answersText).toContain(B1_ANALYSIS);
  });

  it('falls back to the print empty state when onlyDifficult hides every blank', () => {
    const questionResults = makeResults([
      ['b1', 'mastered'],
      ['b2', 'mastered'],
      ['b3', 'mastered'],
    ]);
    const { rerender } = render(
      <PrintView
        {...makePrintProps({ onlyDifficult: true, questionResults, includeAnswers: true })}
      />,
    );

    expect(screen.getByTestId('fill-print-empty')).toBeInTheDocument();
    expect(screen.getByTestId('fill-empty')).toHaveTextContent('当前筛选下暂无需要讲评的填空题。');
    expect(screen.queryByTestId('fill-print-paragraphs')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fill-print-answers')).not.toBeInTheDocument();
    expect(screen.queryByText('答案与解析')).not.toBeInTheDocument();
    expect(screen.queryAllByTestId(/^fill-print-blank-/)).toHaveLength(0);
    expect(screen.getByTestId('fill-print-title')).toHaveTextContent(TITLE);

    // No rating data at all also means "not difficult" and yields the same state.
    rerender(
      <PrintView {...makePrintProps({ onlyDifficult: true, includeAnswers: true })} />,
    );
    expect(screen.getByTestId('fill-print-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('fill-print-paragraphs')).not.toBeInTheDocument();
  });

  it('prints orphan gaps as placeholders and marks a blank without answers as 未设置', () => {
    const block = makeInlineFillBlock({
      paragraphs: [
        makeParagraph('p1', 'She {{36}} and the class {{99}} on time.'),
        makeParagraph('p2', 'No gap in this paragraph.'),
      ],
      blanks: [
        makeBlank({
          id: 'b1',
          number: '36',
          hint: 'walk',
          acceptedAnswers: [],
          analysis: '   ',
        }),
      ],
    });
    render(<PrintView {...makePrintProps({ block, includeAnswers: true })} />);

    const orphan = screen.getByTestId('fill-print-placeholder-99');
    expect(orphan).toHaveAttribute('data-static', 'true');
    expect(orphan).toHaveTextContent('____');
    expect(screen.getByTestId('fill-print-paragraph-p2')).toHaveTextContent(
      'No gap in this paragraph.',
    );

    expect(screen.getByTestId('fill-print-blank-b1')).toBeInTheDocument();
    expect(screen.getByTestId('fill-print-hint-b1')).toHaveTextContent('(walk)');
    expect(screen.getByText('答案与解析')).toBeInTheDocument();
    expect(screen.getByTestId('fill-print-answer-b1')).toHaveTextContent('36.');
    expect(screen.getByTestId('fill-print-answer-text-b1')).toHaveTextContent('（未设置）');
    expect(screen.getByTestId('fill-print-answer-tag-b1')).toHaveTextContent('时态语态');
    // Whitespace-only analysis is omitted rather than printed as an empty 解析.
    expect(screen.queryByTestId('fill-print-analysis-b1')).not.toBeInTheDocument();
    expect(root().textContent ?? '').not.toContain('解析：');
  });

  it('shows the empty state for a block with no blanks at all', () => {
    const block = makeInlineFillBlock({ blanks: [] });
    render(<PrintView {...makePrintProps({ block, includeAnswers: true })} />);
    expect(screen.getByTestId('fill-print-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('fill-print-paragraphs')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fill-print-answers')).not.toBeInTheDocument();
    expect(screen.getByTestId('fill-print-title')).toHaveTextContent(TITLE);
  });
});
