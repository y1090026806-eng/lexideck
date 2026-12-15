import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { getKnowledgeTagLabel } from '../../shared/labels';
import { PrintView } from '../PrintView';
import type { ListeningSegment } from '../types';
import {
  allMasteredResults,
  blockWith,
  blockWithoutQuestions,
  blockWithoutSegments,
  deepFreeze,
  listeningBlock,
  printProps,
  questionResults,
} from './edit-fixtures';

/**
 * Behavioural tests for the listening PrintView: student handout,
 * only-difficult filtering and empty states. Teacher-edition assertions live
 * in `print-teacher.test.tsx`.
 */

afterEach(cleanup);

function clickableTexts(root: HTMLElement): string[] {
  return within(root)
    .getAllByTestId('clickable-text')
    .map((node) => node.textContent ?? '');
}

function fixtureSegment(index: number): ListeningSegment {
  const segment = listeningBlock.segments[index];
  if (segment === undefined) throw new Error(`fixture segment ${index} missing`);
  return segment;
}

const allQuestions = listeningBlock.segments.flatMap((segment) => segment.questions);

describe('listening print · student handout', () => {
  it('prints every segment and question with ClickableText and leaks no answers', () => {
    render(<PrintView {...printProps({ block: deepFreeze(structuredClone(listeningBlock)) })} />);
    const root = screen.getByTestId('listening-print');
    expect(root).toHaveAttribute('data-include-answers', 'false');
    expect(root).toHaveAttribute('data-visible-count', '4');
    expect(root).toHaveTextContent('听力精讲：校园广播');
    expect(root).toHaveTextContent('Campus Radio');
    expect(root).toHaveTextContent('听力分段精讲 · 4 题');
    expect(root).toHaveTextContent('不含答案');
    expect(root).not.toHaveTextContent('含答案与解析');
    expect(root).not.toHaveTextContent('仅错题');
    expect(root).not.toHaveTextContent('答案：');
    expect(root).not.toHaveTextContent('原文依据：');
    expect(root).not.toHaveTextContent('解析：');
    expect(root).not.toHaveTextContent('ANALYSIS_SENTINEL');

    const segments = screen.getAllByTestId(/^listening-print-segment-seg-/);
    expect(segments.map((node) => node.getAttribute('data-segment-id'))).toEqual([
      'seg-1',
      'seg-2',
    ]);
    const questionIds = (segmentId: string): (string | null)[] =>
      within(screen.getByTestId(`listening-print-questions-${segmentId}`))
        .getAllByTestId(/^listening-print-question-/)
        .map((node) => node.getAttribute('data-question-id'));
    expect(questionIds('seg-1')).toEqual(['q-1', 'q-2']);
    expect(questionIds('seg-2')).toEqual(['q-3', 'q-4']);

    // Segment 1 is calibrated (0:00–1:15); segment 2 has no bounds to show.
    expect(screen.getByTestId('listening-print-segment-range-seg-1').textContent).toBe(
      '0:00–1:15',
    );
    expect(screen.queryByTestId('listening-print-segment-range-seg-2')).not.toBeInTheDocument();

    expect(clickableTexts(screen.getByTestId('listening-print-transcript-seg-1'))).toEqual([
      fixtureSegment(0).transcriptEn,
    ]);
    expect(clickableTexts(screen.getByTestId('listening-print-transcript-seg-2'))).toEqual([
      fixtureSegment(1).transcriptEn,
    ]);
    expect(screen.queryByTestId('listening-print-transcript-zh-seg-1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('listening-print-transcript-zh-seg-2')).not.toBeInTheDocument();
    expect(root).not.toHaveTextContent('同学们早上好');
    expect(root).not.toHaveTextContent('接着，老师要求');

    // 2 transcripts + 4 stems + 16 options, all through the shared word engine.
    expect(clickableTexts(root)).toHaveLength(22);
  });

  it('renders each question number, stem, labelled options and tag label', () => {
    render(<PrintView {...printProps()} />);
    for (const item of allQuestions) {
      const node = screen.getByTestId(`listening-print-question-${item.id}`);
      expect(node).toHaveAttribute('data-question-id', item.id);
      expect(within(node).getByText(`${item.number}.`)).toBeInTheDocument();
      expect(within(node).getByText(getKnowledgeTagLabel(item.knowledgeTag))).toBeInTheDocument();
      expect(clickableTexts(node)[0]).toBe(item.stem);
      for (const option of item.options) {
        const optionNode = within(node).getByTestId(
          `listening-print-option-${item.id}-${option.label}`,
        );
        expect(optionNode.textContent).toContain(`${option.label}.`);
        expect(within(optionNode).getByTestId('clickable-text').textContent).toBe(option.text);
      }
      expect(within(node).queryByTestId(`listening-print-answer-${item.id}`)).not.toBeInTheDocument();
      expect(
        within(node).queryByTestId(`listening-print-evidence-${item.id}`),
      ).not.toBeInTheDocument();
      expect(
        within(node).queryByTestId(`listening-print-analysis-${item.id}`),
      ).not.toBeInTheDocument();
      expect(clickableTexts(node)).toHaveLength(1 + item.options.length);
    }
  });

  it('formats any segment bounds as m:ss and only when both ends exist', () => {
    const block = blockWith({
      segments: [
        { ...fixtureSegment(0), id: 'seg-a', startSec: 65.9, endSec: 3605 },
        { ...fixtureSegment(1), id: 'seg-b', startSec: 5 },
      ],
    });
    render(<PrintView {...printProps({ block })} />);
    expect(screen.getByTestId('listening-print-segment-range-seg-a').textContent).toBe(
      '1:05–60:05',
    );
    expect(screen.queryByTestId('listening-print-segment-range-seg-b')).not.toBeInTheDocument();
  });

  it('hides the subtitle when it is blank', () => {
    render(<PrintView {...printProps({ block: blockWith({ subtitle: '' }) })} />);
    expect(screen.queryByText('Campus Radio')).not.toBeInTheDocument();
    expect(screen.getByTestId('listening-print')).toHaveTextContent('听力精讲：校园广播');
  });
});

describe('listening print · onlyDifficult filtering', () => {
  it('keeps critical/warning questions, hides mastered and unrated ones, but still prints every segment', () => {
    render(<PrintView {...printProps({ onlyDifficult: true, questionResults })} />);
    const root = screen.getByTestId('listening-print');
    expect(root).toHaveAttribute('data-visible-count', '2');
    expect(root).toHaveTextContent('听力分段精讲 · 2 题');
    expect(root).toHaveTextContent('仅错题（🔴🟡）');
    expect(root).not.toHaveTextContent('含答案与解析');

    expect(screen.getByTestId('listening-print-question-q-1')).toBeInTheDocument();
    expect(screen.getByTestId('listening-print-question-q-2')).toBeInTheDocument();
    expect(screen.queryByTestId('listening-print-question-q-3')).not.toBeInTheDocument();
    expect(screen.queryByTestId('listening-print-question-q-4')).not.toBeInTheDocument();

    // Segment 2 keeps its label and transcript even though none of its questions show.
    const seg2 = screen.getByTestId('listening-print-segment-seg-2');
    expect(seg2).toHaveTextContent('Text 2');
    expect(screen.getByTestId('listening-print-transcript-seg-2')).toBeInTheDocument();
    expect(screen.queryByTestId('listening-print-questions-seg-2')).not.toBeInTheDocument();
    expect(within(seg2).queryByTestId(/^listening-print-question-/)).not.toBeInTheDocument();
    expect(root).not.toHaveTextContent('ANALYSIS_SENTINEL');
  });

  it('hides unrated questions when onlyDifficult is on, and keeps all when it is off', () => {
    const sparse = { 'q-1': { difficulty: 'critical' as const } };
    const { rerender } = render(
      <PrintView {...printProps({ onlyDifficult: true, questionResults: sparse })} />,
    );
    expect(screen.getByTestId('listening-print')).toHaveAttribute('data-visible-count', '1');
    expect(screen.getByTestId('listening-print-question-q-1')).toBeInTheDocument();
    expect(screen.queryByTestId('listening-print-question-q-4')).not.toBeInTheDocument();

    rerender(<PrintView {...printProps({ onlyDifficult: false, questionResults: sparse })} />);
    expect(screen.getByTestId('listening-print')).toHaveAttribute('data-visible-count', '4');
    expect(screen.getByTestId('listening-print-question-q-4')).toBeInTheDocument();
  });
});

describe('listening print · empty states', () => {
  it('shows only-difficult empty state when every question is mastered', () => {
    render(
      <PrintView
        {...printProps({ onlyDifficult: true, questionResults: allMasteredResults })}
      />,
    );
    const root = screen.getByTestId('listening-print');
    expect(root).toHaveAttribute('data-visible-count', '0');
    expect(root).toHaveTextContent('听力分段精讲 · 0 题');
    expect(root).toHaveTextContent('仅错题（🔴🟡）');
    const empty = screen.getByTestId('listening-print-empty');
    expect(empty).toHaveAttribute('data-empty-reason', 'only-difficult');
    expect(empty).toHaveTextContent('本节暂无错题 🎉');
    expect(screen.queryByTestId('listening-print-segment-seg-1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('listening-print-questions-seg-1')).not.toBeInTheDocument();
  });

  it('shows only-difficult empty state when no difficulty results exist at all', () => {
    render(<PrintView {...printProps({ onlyDifficult: true, questionResults: {} })} />);
    const empty = screen.getByTestId('listening-print-empty');
    expect(empty).toHaveAttribute('data-empty-reason', 'only-difficult');
    expect(empty).toHaveTextContent('本节暂无错题 🎉');
    expect(screen.getByTestId('listening-print')).toHaveTextContent('不含答案');
  });

  it('shows no-questions empty state for a block whose segments have no questions', () => {
    render(<PrintView {...printProps({ block: blockWithoutQuestions() })} />);
    const root = screen.getByTestId('listening-print');
    expect(root).toHaveAttribute('data-visible-count', '0');
    expect(root).toHaveTextContent('听力分段精讲 · 0 题');
    const empty = screen.getByTestId('listening-print-empty');
    expect(empty).toHaveAttribute('data-empty-reason', 'no-questions');
    expect(empty).toHaveTextContent('本节暂无题目');
    expect(screen.queryByTestId('listening-print-segment-seg-1')).not.toBeInTheDocument();
    expect(screen.queryByTestId(/^listening-print-question-/)).not.toBeInTheDocument();
  });

  it('shows no-questions even with onlyDifficult when the bank is empty', () => {
    render(
      <PrintView
        {...printProps({
          block: blockWithoutQuestions(),
          onlyDifficult: true,
          questionResults: allMasteredResults,
        })}
      />,
    );
    expect(screen.getByTestId('listening-print-empty')).toHaveAttribute(
      'data-empty-reason',
      'no-questions',
    );
  });

  it('shows no-questions empty state for a block without segments and keeps teacher header', () => {
    render(
      <PrintView
        {...printProps({ block: blockWithoutSegments(), includeAnswers: true })}
      />,
    );
    const root = screen.getByTestId('listening-print');
    expect(root).toHaveTextContent('听力分段精讲 · 0 题');
    expect(root).toHaveTextContent('含答案与解析');
    const empty = screen.getByTestId('listening-print-empty');
    expect(empty).toHaveAttribute('data-empty-reason', 'no-questions');
    expect(empty).toHaveTextContent('本节暂无题目');
    expect(root).not.toHaveTextContent('答案：');
  });
});
