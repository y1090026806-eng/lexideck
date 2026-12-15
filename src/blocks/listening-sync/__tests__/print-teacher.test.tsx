import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PrintView } from '../PrintView';
import { blockWith, listeningBlock, printProps } from './edit-fixtures';

/**
 * Behavioural tests for the listening PrintView teacher edition: answers,
 * evidence quotes, analyses and Chinese transcripts.
 */

afterEach(cleanup);

function clickableTexts(root: HTMLElement): string[] {
  return within(root)
    .getAllByTestId('clickable-text')
    .map((node) => node.textContent ?? '');
}

function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

const allQuestions = listeningBlock.segments.flatMap((segment) => segment.questions);

describe('listening print · teacher edition', () => {
  it('adds answers, evidence quotes, analyses and Chinese transcripts', () => {
    render(<PrintView {...printProps({ includeAnswers: true })} />);
    const root = screen.getByTestId('listening-print');
    expect(root).toHaveAttribute('data-include-answers', 'true');
    expect(root).toHaveTextContent('听力分段精讲 · 4 题');
    expect(root).toHaveTextContent('含答案与解析');
    expect(root).not.toHaveTextContent('不含答案');

    expect(screen.getByTestId('listening-print-answer-q-1')).toHaveTextContent('答案：A');
    expect(screen.getByTestId('listening-print-answer-q-2')).toHaveTextContent('答案：B');
    expect(screen.getByTestId('listening-print-answer-q-3')).toHaveTextContent('答案：B');
    expect(screen.getByTestId('listening-print-answer-q-4')).toHaveTextContent('答案：D');

    const q1 = screen.getByTestId('listening-print-question-q-1');
    expect(within(q1).getByTestId('listening-print-evidence-q-1')).toHaveTextContent('原文依据：');
    expect(within(q1).getByTestId('listening-print-analysis-q-1')).toHaveTextContent(
      'ANALYSIS_SENTINEL_Q1',
    );
    expect(clickableTexts(q1)).toEqual([
      allQuestions[0]?.stem ?? '',
      ...(allQuestions[0]?.options.map((option) => option.text) ?? []),
      allQuestions[0]?.evidenceQuote ?? '',
      allQuestions[0]?.analysis ?? '',
    ]);

    // q-4 has no evidenceQuote, so its answer block is answer + analysis only.
    const q4 = screen.getByTestId('listening-print-question-q-4');
    expect(within(q4).queryByTestId('listening-print-evidence-q-4')).not.toBeInTheDocument();
    expect(within(q4).getByTestId('listening-print-analysis-q-4')).toHaveTextContent(
      'ANALYSIS_SENTINEL_Q4',
    );
    expect(clickableTexts(q4)).toHaveLength(1 + 4 + 1);

    // Evidence: q-1..q-3; analysis: all four.
    expect(count(root.textContent ?? '', '原文依据：')).toBe(3);
    expect(count(root.textContent ?? '', '解析：')).toBe(4);
    expect(screen.getByTestId('listening-print-transcript-zh-seg-1')).toHaveTextContent(
      '同学们早上好',
    );
    expect(screen.getByTestId('listening-print-transcript-zh-seg-2')).toHaveTextContent(
      '接着，老师要求',
    );
    // 2 English transcripts + 4 stems + 16 options + 3 evidence + 4 analyses.
    expect(clickableTexts(root)).toHaveLength(29);
  });

  it('omits blank evidence/analysis blocks instead of printing empty labels', () => {
    const block = blockWith({
      segments: listeningBlock.segments.map((segment) => ({
        ...segment,
        questions: segment.questions.map((item) => {
          if (item.id === 'q-1') return { ...item, analysis: '   ' };
          if (item.id === 'q-2') return { ...item, evidenceQuote: '   ' };
          if (item.id === 'q-3') return { ...item, analysis: '', evidenceQuote: '' };
          return item;
        }),
      })),
    });
    render(<PrintView {...printProps({ block, includeAnswers: true })} />);
    const root = screen.getByTestId('listening-print');
    expect(screen.queryByTestId('listening-print-analysis-q-1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('listening-print-evidence-q-2')).not.toBeInTheDocument();
    expect(screen.queryByTestId('listening-print-evidence-q-3')).not.toBeInTheDocument();
    expect(screen.queryByTestId('listening-print-analysis-q-3')).not.toBeInTheDocument();
    // Only q-1 keeps evidence; only q-2 and q-4 keep analysis.
    expect(count(root.textContent ?? '', '原文依据：')).toBe(1);
    expect(count(root.textContent ?? '', '解析：')).toBe(2);
    expect(screen.getByTestId('listening-print-answer-q-1')).toHaveTextContent('答案：A');
    expect(screen.getByTestId('listening-print-answer-q-3')).toHaveTextContent('答案：B');
  });

  it('hides the Chinese transcript when it is absent or blank', () => {
    const block = blockWith({
      segments: listeningBlock.segments.map((segment) =>
        segment.id === 'seg-1'
          ? { ...segment, transcriptZh: undefined }
          : { ...segment, transcriptZh: '   ' },
      ),
    });
    render(<PrintView {...printProps({ block, includeAnswers: true })} />);
    const root = screen.getByTestId('listening-print');
    expect(screen.queryByTestId('listening-print-transcript-zh-seg-1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('listening-print-transcript-zh-seg-2')).not.toBeInTheDocument();
    expect(root).not.toHaveTextContent('同学们早上好');
    expect(root).not.toHaveTextContent('接着，老师要求');
    // Everything else in the teacher edition still prints.
    expect(screen.getByTestId('listening-print-answer-q-1')).toBeInTheDocument();
  });
});
