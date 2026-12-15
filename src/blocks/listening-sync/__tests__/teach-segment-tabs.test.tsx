/**
 * Segment tabs in the listening teach view (Task 07.3): one tab per segment,
 * active highlight, transcript switching, onlyDifficult question filtering,
 * and evidence/locate interplay when the teacher switches segments.
 */
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createTeachHarness,
  disposeTeachHarnesses,
  renderTeachView,
  type TeachHarness,
} from './teach-harness';
import {
  Q3_EVIDENCE,
  SEG1_ID,
  SEG1_TRANSCRIPT,
  SEG2_ID,
  SEG2_TRANSCRIPT,
  difficultResults,
  makeListeningBlock,
  spotlightOn,
} from './teach-fixtures';
import type { StepPhase } from '../../../core/registry/step-types';

let harness: TeachHarness;

beforeEach(() => {
  harness = createTeachHarness('teach-segment-tabs');
});

afterEach(async () => {
  cleanup();
  await disposeTeachHarnesses();
});

const tab = (segmentId: string): HTMLElement =>
  screen.getByTestId(`listening-segment-tab-${segmentId}`);

describe('TeachView segment tabs', () => {
  it('renders one tab per segment with labels and time ranges, and switches transcript on click', () => {
    const block = makeListeningBlock();
    const onSpotlightJump = vi.fn<(questionId: string, phase?: StepPhase) => void>();
    renderTeachView(harness.adapter, { block, onSpotlightJump });

    const tabs = screen.getByTestId('listening-segment-tabs');
    const buttons = within(tabs).getAllByRole('button');
    expect(buttons.map((button) => button.getAttribute('data-testid'))).toEqual([
      `listening-segment-tab-${SEG1_ID}`,
      `listening-segment-tab-${SEG2_ID}`,
    ]);
    expect(tab(SEG1_ID)).toHaveTextContent('Text 1');
    expect(tab(SEG1_ID)).toHaveTextContent('00:00–00:12');
    expect(tab(SEG2_ID)).toHaveTextContent('Text 2');
    expect(tab(SEG2_ID)).toHaveTextContent('00:20–00:34');
    expect(tab(SEG1_ID)).toHaveAttribute('data-active', 'true');
    expect(tab(SEG1_ID)).toHaveAttribute('aria-pressed', 'true');
    expect(tab(SEG2_ID)).toHaveAttribute('data-active', 'false');
    expect(screen.getByTestId('listening-transcript')).toHaveTextContent(SEG1_TRANSCRIPT);

    fireEvent.click(tab(SEG2_ID));

    expect(tab(SEG2_ID)).toHaveAttribute('data-active', 'true');
    expect(tab(SEG2_ID)).toHaveAttribute('aria-pressed', 'true');
    expect(tab(SEG1_ID)).toHaveAttribute('data-active', 'false');
    expect(screen.getByTestId('listening-transcript')).toHaveTextContent(SEG2_TRANSCRIPT);
    expect(screen.getByTestId('listening-transcript')).not.toHaveTextContent(SEG1_TRANSCRIPT);
    // Switching segments never fabricates a spotlight jump or reveals answers.
    expect(onSpotlightJump).not.toHaveBeenCalled();
    expect(screen.queryAllByTestId(/^listening-answer-q\d+$/)).toHaveLength(0);
  });

  it('keeps all segment tabs available under onlyDifficult while hiding unselected question cards', () => {
    const block = makeListeningBlock();
    renderTeachView(harness.adapter, {
      block,
      onlyDifficult: true,
      questionResults: difficultResults,
    });

    const cards = screen.getAllByTestId(/^listening-question-/);
    expect(cards.map((card) => card.getAttribute('data-question-id'))).toEqual(['q1', 'q3']);
    expect(screen.queryByTestId('listening-question-q2')).toBeNull();
    expect(screen.queryByTestId('listening-question-q4')).toBeNull();
    expect(screen.queryByTestId('listening-question-q5')).toBeNull();
    expect(screen.getByTestId('listening-teach')).toHaveTextContent('共 2 / 5 题');
    expect(screen.getByTestId('listening-teach')).toHaveTextContent('仅看错题');

    // Even though seg-2 only has one difficult card and seg-1 two, both tabs stay.
    expect(within(screen.getByTestId('listening-segment-tabs')).getAllByRole('button')).toHaveLength(2);

    fireEvent.click(tab(SEG2_ID));
    expect(screen.getByTestId('listening-transcript')).toHaveTextContent(SEG2_TRANSCRIPT);
    expect(screen.getAllByTestId(/^listening-question-/).map((card) =>
      card.getAttribute('data-question-id'),
    )).toEqual(['q1', 'q3']);
    expect(screen.queryAllByTestId(/^listening-answer-q\d+$/)).toHaveLength(0);
  });

  it('keeps transcript navigation for a segment whose questions are all filtered out', () => {
    const block = makeListeningBlock();
    renderTeachView(harness.adapter, {
      block,
      onlyDifficult: true,
      questionResults: { q1: { difficulty: 'critical' } },
    });

    expect(screen.getAllByTestId(/^listening-question-/).map((card) =>
      card.getAttribute('data-question-id'),
    )).toEqual(['q1']);
    expect(within(screen.getByTestId('listening-segment-tabs')).getAllByRole('button')).toHaveLength(2);

    fireEvent.click(tab(SEG2_ID));
    expect(screen.getByTestId('listening-transcript')).toHaveTextContent(SEG2_TRANSCRIPT);
    expect(screen.getAllByTestId(/^listening-question-/).map((card) =>
      card.getAttribute('data-question-id'),
    )).toEqual(['q1']);
  });

  it('clears the evidence highlight after switching away and restores it via 定位原文', () => {
    const block = makeListeningBlock();
    const onSpotlightJump = vi.fn<(questionId: string, phase?: StepPhase) => void>();
    renderTeachView(harness.adapter, {
      block,
      spotlight: spotlightOn(block, 'q3', 'evidence'),
      onSpotlightJump,
    });

    // Spotlight on q3 (seg-2) auto-focuses its segment and marks Q3_EVIDENCE.
    expect(tab(SEG2_ID)).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('listening-transcript')).toHaveTextContent(SEG2_TRANSCRIPT);
    expect(screen.getByTestId('listening-evidence-mark')).toHaveTextContent(Q3_EVIDENCE);

    fireEvent.click(tab(SEG1_ID));
    expect(screen.getByTestId('listening-transcript')).toHaveTextContent(SEG1_TRANSCRIPT);
    expect(screen.queryByTestId('listening-evidence-mark')).toBeNull();

    // 定位原文 jumps the spotlight AND brings the owning segment back into focus.
    fireEvent.click(screen.getByTestId('listening-locate-q3'));
    expect(onSpotlightJump).toHaveBeenCalledWith('q3', 'evidence');
    expect(tab(SEG2_ID)).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('listening-evidence-mark')).toHaveTextContent(Q3_EVIDENCE);
  });
});
