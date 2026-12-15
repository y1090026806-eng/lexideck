/**
 * Evidence highlight: the transcript `<mark>` is driven by the spotlight beat
 * and the question's `evidenceQuote`, is exact (or whitespace-folded) and
 * never appears on the question beat or when the quote is missing.
 */
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { waitForEvents, lookupEvent } from '../../../shared/word-engine/__tests__/harness';
import {
  createTeachHarness,
  disposeTeachHarnesses,
  renderTeachView,
  wordToken,
  type TeachHarness,
} from './teach-harness';
import {
  Q1_EVIDENCE,
  Q3_EVIDENCE,
  Q4_MARK_TEXT,
  SEG1_TRANSCRIPT,
  SEG2_ID,
  SEG2_TRANSCRIPT,
  makeListeningBlock,
  spotlightOn,
} from './teach-fixtures';

let harness: TeachHarness;

beforeEach(() => {
  harness = createTeachHarness('teach-evidence');
});

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await disposeTeachHarnesses();
});

describe('TeachView evidence highlight', () => {
  it('highlights exactly the evidence quote and keeps the transcript text intact', () => {
    const block = makeListeningBlock();
    const { rerender } = renderTeachView(harness.adapter, { block });
    rerender({ spotlight: spotlightOn(block, 'q1', 'evidence') });

    const transcript = screen.getByTestId('listening-transcript');
    const mark = screen.getByTestId('listening-evidence-mark');
    expect(mark.tagName).toBe('MARK');
    expect(mark.textContent).toBe(Q1_EVIDENCE);
    expect(mark).toHaveAttribute('data-question-id', 'q1');
    expect(transcript).toHaveAttribute('data-evidence-question-id', 'q1');
    expect(transcript.textContent).toBe(SEG1_TRANSCRIPT);
    expect(transcript.querySelectorAll('mark')).toHaveLength(1);
  });

  it('question beat focuses the owning segment but neither marks nor reveals evidence', () => {
    const block = makeListeningBlock();
    const { rerender } = renderTeachView(harness.adapter, { block });
    rerender({ spotlight: spotlightOn(block, 'q3', 'question') });

    expect(screen.getByTestId('listening-segment-panel')).toHaveAttribute('data-segment-id', SEG2_ID);
    const transcript = screen.getByTestId('listening-transcript');
    expect(transcript.textContent).toBe(SEG2_TRANSCRIPT);
    expect(transcript).not.toHaveAttribute('data-evidence-question-id');
    expect(screen.queryByTestId('listening-evidence-mark')).toBeNull();
    expect(transcript.querySelectorAll('mark')).toHaveLength(0);
    expect(screen.getByTestId('listening-question-q3')).toHaveAttribute('data-active', 'true');
    expect(screen.queryByTestId('listening-answer-q3')).toBeNull();
  });

  it('maps a whitespace-folded quote back onto the original transcript slice', () => {
    const block = makeListeningBlock();
    const { rerender } = renderTeachView(harness.adapter, { block });
    rerender({ spotlight: spotlightOn(block, 'q4', 'evidence') });

    expect(screen.getByTestId('listening-segment-panel')).toHaveAttribute('data-segment-id', SEG2_ID);
    const transcript = screen.getByTestId('listening-transcript');
    const mark = screen.getByTestId('listening-evidence-mark');
    expect(mark.textContent).toBe(Q4_MARK_TEXT);
    expect(mark).toHaveAttribute('data-question-id', 'q4');
    expect(transcript.textContent).toBe(SEG2_TRANSCRIPT);
    expect(transcript).toHaveAttribute('data-evidence-question-id', 'q4');
  });

  it('leaves the transcript unmarked when the evidence quote is missing', () => {
    const block = makeListeningBlock();
    const { rerender } = renderTeachView(harness.adapter, { block });
    rerender({ spotlight: spotlightOn(block, 'q5', 'evidence') });

    const transcript = screen.getByTestId('listening-transcript');
    expect(transcript.textContent).toBe(SEG2_TRANSCRIPT);
    expect(transcript).not.toHaveAttribute('data-evidence-question-id');
    expect(screen.queryByTestId('listening-evidence-mark')).toBeNull();
    expect(transcript.querySelectorAll('mark')).toHaveLength(0);
  });

  it('keeps the same evidence mark on the answer beat', () => {
    const block = makeListeningBlock();
    const { rerender } = renderTeachView(harness.adapter, { block });
    rerender({ spotlight: spotlightOn(block, 'q1', 'answer') });

    expect(screen.getByTestId('listening-evidence-mark').textContent).toBe(Q1_EVIDENCE);
    expect(screen.getByTestId('listening-transcript')).toHaveAttribute(
      'data-evidence-question-id',
      'q1',
    );
    expect(screen.getByTestId('listening-answer-q1')).toBeInTheDocument();
  });

  it('moves the single highlight when the active question changes segments', () => {
    const block = makeListeningBlock();
    const { rerender } = renderTeachView(harness.adapter, { block });
    rerender({ spotlight: spotlightOn(block, 'q1', 'evidence') });
    expect(screen.getAllByTestId('listening-evidence-mark')).toHaveLength(1);

    rerender({ spotlight: spotlightOn(block, 'q3', 'evidence') });

    expect(screen.getByTestId('listening-segment-panel')).toHaveAttribute('data-segment-id', SEG2_ID);
    expect(screen.getByTestId('listening-transcript').textContent).toBe(SEG2_TRANSCRIPT);
    expect(screen.getAllByTestId('listening-evidence-mark')).toHaveLength(1);
    expect(screen.getByTestId('listening-evidence-mark').textContent).toBe(Q3_EVIDENCE);
    expect(screen.getByTestId('listening-evidence-mark')).toHaveAttribute('data-question-id', 'q3');
  });

  it('records the whole sentence when a word inside the evidence highlight is clicked', async () => {
    const block = makeListeningBlock();
    const onSpotlightJump = vi.fn();
    const { rerender } = renderTeachView(harness.adapter, { block, onSpotlightJump });
    rerender({ spotlight: spotlightOn(block, 'q1', 'evidence') });

    fireEvent.click(wordToken(screen.getByTestId('listening-evidence-mark'), 'science'));

    const events = await waitForEvents(harness.adapter, { type: 'WORD_LOOKUP' }, 1);
    const event = lookupEvent(events);
    expect(event.word).toBe('science');
    expect(event.blockId).toBe(block.id);
    expect(event.sentence).toBe('I will go to the science museum instead.');
    expect(onSpotlightJump).not.toHaveBeenCalled();
  });
});
