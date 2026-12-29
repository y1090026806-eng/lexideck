/**
 * TeachView classroom layout: side-by-side / blind / passage views, translation
 * gating, typography variables, segment focusing and empty states.
 */
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createTeachHarness,
  disposeTeachHarnesses,
  renderTeachView,
  type TeachHarness,
} from './teach-harness';
import {
  Q1_EVIDENCE,
  SEG1_ID,
  SEG1_TRANSCRIPT,
  SEG1_TRANSLATION,
  SEG2_ID,
  SEG2_TRANSCRIPT,
  makeListeningBlock,
  spotlightOn,
} from './teach-fixtures';

let harness: TeachHarness;

beforeEach(() => {
  harness = createTeachHarness('teach-views');
});

afterEach(async () => {
  cleanup();
  await disposeTeachHarnesses();
});

describe('TeachView views and layout', () => {
  it('defaults to 题目 + 原文对照 with both columns and all five questions', () => {
    const block = makeListeningBlock();
    renderTeachView(harness.adapter, { block });

    const root = screen.getByTestId('listening-teach');
    expect(root).toHaveAttribute('data-view', 'both');
    expect(root).toHaveAttribute('data-mode', 'teach');
    const grid = screen.getByTestId('listening-grid');
    expect(grid.classList.contains('sm:grid-cols-2')).toBe(true);
    expect(grid.classList.contains('lg:grid-cols-2')).toBe(false);
    expect(screen.getByTestId('listening-view-both')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('listening-transcript')).toHaveTextContent(SEG1_TRANSCRIPT);
    expect(screen.queryByTestId('listening-translation')).toBeNull();
    expect(screen.getByTestId('listening-questions')).toBeInTheDocument();

    const cards = screen.getAllByTestId(/^listening-question-/);
    expect(cards.map((card) => card.getAttribute('data-question-id'))).toEqual([
      'q1',
      'q2',
      'q3',
      'q4',
      'q5',
    ]);
    expect(root).toHaveTextContent('共 5 / 5 题');
    expect(screen.getByTestId('knowledge-tag-q1')).toHaveTextContent('听力细节');
    expect(screen.getByTestId('knowledge-tag-q5')).toHaveTextContent('听力推理');
  });

  it('reuses the shared passage/question typography variables', () => {
    renderTeachView(harness.adapter, { block: makeListeningBlock() });
    expect(screen.getByTestId('listening-transcript').className).toContain('--lexi-passage-fs');
    expect(screen.getByTestId('stem-q1').className).toContain('--lexi-question-fs');
    expect(screen.getByTestId('listening-option-q1-A').className).toContain('--lexi-question-fs');
  });

  it('盲听 hides the transcript, 只看原文 hides the questions, and both restores the pair', () => {
    renderTeachView(harness.adapter, { block: makeListeningBlock(), showTranslation: true });
    expect(screen.getByTestId('listening-translation')).toHaveTextContent(SEG1_TRANSLATION);

    fireEvent.click(screen.getByTestId('listening-view-blind'));
    expect(screen.getByTestId('listening-teach')).toHaveAttribute('data-view', 'blind');
    expect(screen.getByTestId('listening-view-blind')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByTestId('listening-transcript')).toBeNull();
    expect(screen.queryByTestId('listening-translation')).toBeNull();
    expect(screen.getByTestId('listening-questions')).toBeInTheDocument();
    expect(screen.getByTestId('listening-question-q1')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('listening-view-passage'));
    expect(screen.getByTestId('listening-teach')).toHaveAttribute('data-view', 'passage');
    expect(screen.queryByTestId('listening-questions')).toBeNull();
    expect(screen.queryByTestId('listening-question-q1')).toBeNull();
    expect(screen.getByTestId('listening-transcript')).toHaveTextContent(SEG1_TRANSCRIPT);
    expect(screen.getByTestId('listening-translation')).toHaveTextContent(SEG1_TRANSLATION);

    fireEvent.click(screen.getByTestId('listening-view-both'));
    expect(screen.getByTestId('listening-teach')).toHaveAttribute('data-view', 'both');
    expect(screen.getByTestId('listening-view-both')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('listening-transcript')).toBeInTheDocument();
    expect(screen.getByTestId('listening-questions')).toBeInTheDocument();
  });

  it('定位原文 focuses the owning segment and requests the evidence beat', () => {
    const block = makeListeningBlock();
    const onSpotlightJump = vi.fn();
    renderTeachView(harness.adapter, { block, onSpotlightJump });

    expect(screen.getByTestId('listening-segment-panel')).toHaveAttribute(
      'data-segment-id',
      SEG1_ID,
    );
    fireEvent.click(screen.getByTestId('listening-locate-q3'));

    expect(onSpotlightJump).toHaveBeenCalledTimes(1);
    expect(onSpotlightJump).toHaveBeenCalledWith('q3', 'evidence');
    expect(screen.getByTestId('listening-segment-panel')).toHaveAttribute(
      'data-segment-id',
      SEG2_ID,
    );
    expect(screen.getByTestId('listening-transcript')).toHaveTextContent(SEG2_TRANSCRIPT);
    expect(screen.getByTestId('listening-segment-badge')).toHaveTextContent('00:20–00:34');
    expect(screen.getByTestId('listening-calibrated-badge')).toHaveTextContent('已校准');
  });

  it('leaves 盲听 for the side-by-side view when the evidence beat starts', () => {
    const block = makeListeningBlock();
    const { rerender } = renderTeachView(harness.adapter, { block });
    fireEvent.click(screen.getByTestId('listening-view-blind'));
    expect(screen.getByTestId('listening-teach')).toHaveAttribute('data-view', 'blind');

    rerender({ spotlight: spotlightOn(block, 'q1', 'evidence') });

    expect(screen.getByTestId('listening-teach')).toHaveAttribute('data-view', 'both');
    expect(screen.getByTestId('listening-evidence-mark')).toHaveTextContent(Q1_EVIDENCE);
    expect(screen.getByTestId('listening-question-q1')).toHaveAttribute('data-active', 'true');
  });

  it('hides translation in 盲听 even when showTranslation is true, and only shows it for 原文', () => {
    const block = makeListeningBlock();
    const { rerender } = renderTeachView(harness.adapter, { block });
    rerender({ showTranslation: true });
    expect(screen.getByTestId('listening-translation')).toHaveTextContent(SEG1_TRANSLATION);
    fireEvent.click(screen.getByTestId('listening-view-blind'));
    expect(screen.queryByTestId('listening-translation')).toBeNull();
  });

  it('renders friendly empty states for a block without segments or questions', () => {
    const block = makeListeningBlock({ segments: [] });
    renderTeachView(harness.adapter, { block });

    expect(screen.getByTestId('listening-empty-segments')).toHaveTextContent('该听力块暂无分段');
    expect(screen.getByTestId('listening-empty-questions')).toHaveTextContent('该听力块暂无题目');
    expect(screen.queryByTestId('listening-play-segment')).toBeNull();
    expect(screen.queryByTestId('listening-transcript')).toBeNull();
    expect(screen.getByTestId('listening-teach')).toHaveTextContent('共 0 / 0 题');
  });
});
