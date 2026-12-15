/**
 * Zero-spoiler guarantees for the listening teach view.
 *
 * `makeZeroSpoilerBlock()` hides unique sentinel tokens in a question's
 * `answer` and `analysis`. Those sentinels must be absent from the whole
 * document during every closed state (header, collapsed cards, transcript,
 * question beat, evidence beat) and appear only once the teacher opens that
 * question's answer panel (manual toggle, answer beat or reveal-all).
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
  ANALYSIS_LEAK_TOKEN,
  ANSWER_LEAK_TOKEN,
  Q1_EVIDENCE,
  idleSpotlight,
  makeListeningBlock,
  makeZeroSpoilerBlock,
  spotlightOn,
} from './teach-fixtures';

let harness: TeachHarness;

beforeEach(() => {
  harness = createTeachHarness('teach-spoiler');
});

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await disposeTeachHarnesses();
});

function bodyText(): string {
  return document.body.textContent ?? '';
}

/** Asserts neither sentinel is rendered anywhere and both answer panels are unmounted. */
function expectSentinelsHidden(): void {
  const text = bodyText();
  expect(text).not.toContain(ANSWER_LEAK_TOKEN);
  expect(text).not.toContain(ANALYSIS_LEAK_TOKEN);
  expect(screen.queryByTestId('listening-answer-zq1')).toBeNull();
  expect(screen.queryByTestId('listening-answer-zq2')).toBeNull();
  expect(screen.queryByText('正确答案：')).toBeNull();
}

function expectAllPanelsClosed(ids: readonly string[]): void {
  for (const id of ids) {
    expect(screen.queryByTestId(`listening-answer-${id}`)).toBeNull();
    expect(screen.getByTestId(`listening-question-${id}`)).toHaveAttribute('data-open', 'false');
    expect(screen.getByTestId(`listening-answer-toggle-${id}`)).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  }
}

const ALL_IDS = ['q1', 'q2', 'q3', 'q4', 'q5'] as const;

describe('TeachView zero-spoiler', () => {
  it('keeps answer/analysis sentinels out of header, collapsed cards, transcript and beats', () => {
    const block = makeZeroSpoilerBlock();
    const { rerender } = renderTeachView(harness.adapter, { block });

    expect(screen.getByText('听力理解 零剧透')).toBeInTheDocument();
    expectSentinelsHidden();
    expect(screen.getByTestId('listening-transcript')).toHaveTextContent(
      'The reading room opens at eight o clock every morning.',
    );
    expectAllPanelsClosed(['zq1', 'zq2']);

    rerender({ spotlight: spotlightOn(block, 'zq1', 'question') });
    expect(screen.getByTestId('listening-question-zq1')).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('listening-question-zq1')).toHaveAttribute('data-open', 'false');
    expectSentinelsHidden();
    expectAllPanelsClosed(['zq1', 'zq2']);

    rerender({ spotlight: spotlightOn(block, 'zq1', 'evidence') });
    expect(screen.getByTestId('listening-evidence-mark').textContent).toBe(
      'The reading room opens at eight o clock every morning.',
    );
    expectSentinelsHidden();
    expectAllPanelsClosed(['zq1', 'zq2']);
  });

  it('reveals the sentinel answer and analysis only after that panel is opened', () => {
    renderTeachView(harness.adapter, { block: makeZeroSpoilerBlock() });

    fireEvent.click(screen.getByTestId('listening-answer-toggle-zq1'));

    const panel = screen.getByTestId('listening-answer-zq1');
    expect(within(panel).getByTestId('listening-answer-label-zq1').textContent).toBe(
      ANSWER_LEAK_TOKEN,
    );
    expect(within(panel).getByTestId('listening-analysis-zq1').textContent).toContain(
      ANALYSIS_LEAK_TOKEN,
    );
    const toggle = screen.getByTestId('listening-answer-toggle-zq1');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveTextContent('收起解析');
    expect(screen.getByTestId('listening-question-zq1')).toHaveAttribute('data-open', 'true');
    // The other question stays closed and its own panel is not mounted.
    expect(screen.getByTestId('listening-question-zq2')).toHaveAttribute('data-open', 'false');
    expect(screen.queryByTestId('listening-answer-zq2')).toBeNull();

    // Collapsing again removes the sentinels from the DOM completely.
    fireEvent.click(screen.getByTestId('listening-answer-toggle-zq1'));
    expectSentinelsHidden();
    expectAllPanelsClosed(['zq1', 'zq2']);
  });

  it('answer beat auto-opens only the active question and closes on leaving the beat', () => {
    const block = makeListeningBlock();
    const { rerender } = renderTeachView(harness.adapter, { block });
    expectAllPanelsClosed(ALL_IDS);

    rerender({ spotlight: spotlightOn(block, 'q2', 'answer') });
    expect(screen.getByTestId('listening-answer-q2')).toBeInTheDocument();
    expect(screen.getByTestId('listening-answer-label-q2').textContent).toBe('C');
    expect(screen.getByTestId('listening-question-q2')).toHaveAttribute('data-open', 'true');
    for (const id of ['q1', 'q3', 'q4', 'q5']) {
      expect(screen.queryByTestId(`listening-answer-${id}`)).toBeNull();
      expect(screen.getByTestId(`listening-question-${id}`)).toHaveAttribute('data-open', 'false');
    }

    rerender({ spotlight: spotlightOn(block, 'q1', 'answer') });
    expect(screen.getByTestId('listening-answer-q1')).toBeInTheDocument();
    expect(screen.getByTestId('listening-answer-label-q1').textContent).toBe('B');
    expect(screen.queryByTestId('listening-answer-q2')).toBeNull();
    expect(screen.getByTestId('listening-question-q2')).toHaveAttribute('data-open', 'false');

    rerender({ spotlight: spotlightOn(block, 'q1', 'evidence') });
    expect(screen.queryByTestId('listening-answer-q1')).toBeNull();
    expect(screen.getByTestId('listening-question-q1')).toHaveAttribute('data-open', 'false');
    expect(screen.getByTestId('listening-answer-toggle-q1')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('evidence beat highlights the quote but never mounts the answer panel', () => {
    const block = makeListeningBlock();
    const { rerender } = renderTeachView(harness.adapter, { block });
    rerender({ spotlight: spotlightOn(block, 'q1', 'evidence') });

    expect(screen.getByTestId('listening-evidence-mark').textContent).toBe(Q1_EVIDENCE);
    expect(screen.queryByTestId('listening-answer-q1')).toBeNull();
    expect(screen.queryByTestId('listening-answer-label-q1')).toBeNull();
    expect(screen.queryByText('正确答案：')).toBeNull();
    expect(screen.getByTestId('listening-question-q1')).toHaveAttribute('data-open', 'false');
    expect(screen.getByTestId('listening-answer-toggle-q1')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('lets a manual toggle override the open state on the answer beat', () => {
    const block = makeListeningBlock();
    const { rerender } = renderTeachView(harness.adapter, { block });
    rerender({ spotlight: spotlightOn(block, 'q2', 'answer') });
    expect(screen.getByTestId('listening-answer-q2')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('listening-answer-toggle-q2'));
    expect(screen.queryByTestId('listening-answer-q2')).toBeNull();
    expect(screen.getByTestId('listening-question-q2')).toHaveAttribute('data-open', 'false');

    fireEvent.click(screen.getByTestId('listening-answer-toggle-q2'));
    expect(screen.getByTestId('listening-answer-q2')).toBeInTheDocument();
    expect(screen.getByTestId('listening-question-q2')).toHaveAttribute('data-open', 'true');
  });

  it('reveal-all opens every answer, per-question toggle overrides it, and reset closes all', () => {
    const block = makeListeningBlock();
    renderTeachView(harness.adapter, { block });

    fireEvent.click(screen.getByTestId('listening-reveal'));
    expect(screen.getByTestId('listening-reveal')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('listening-reveal')).toHaveTextContent('收起答案');
    for (const id of ALL_IDS) {
      expect(screen.getByTestId(`listening-answer-${id}`)).toBeInTheDocument();
    }
    expect(screen.getByTestId('listening-answer-label-q1').textContent).toBe('B');
    expect(screen.getByTestId('listening-answer-label-q3').textContent).toBe('A');

    // A single card can still be collapsed while reveal-all stays active.
    fireEvent.click(screen.getByTestId('listening-answer-toggle-q3'));
    expect(screen.queryByTestId('listening-answer-q3')).toBeNull();
    expect(screen.getByTestId('listening-answer-q2')).toBeInTheDocument();
    expect(screen.getByTestId('listening-reveal')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByTestId('listening-reveal'));
    expect(screen.getByTestId('listening-reveal')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('listening-reveal')).toHaveTextContent('显示答案');
    expectAllPanelsClosed(ALL_IDS);

    // Reveal again, then reset: every panel collapses and nothing is persisted.
    fireEvent.click(screen.getByTestId('listening-reveal'));
    expect(screen.getByTestId('listening-answer-q1')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('listening-reset'));
    expectAllPanelsClosed(ALL_IDS);
    expect(screen.getByTestId('listening-reveal')).toHaveAttribute('aria-pressed', 'false');
  });

  it('reset closes an auto-opened answer and steps the spotlight back to the question beat', () => {
    const block = makeListeningBlock();
    const onSpotlightJump = vi.fn();
    const { rerender } = renderTeachView(harness.adapter, { block, onSpotlightJump });
    rerender({ spotlight: spotlightOn(block, 'q1', 'answer') });
    expect(screen.getByTestId('listening-answer-q1')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('listening-reset'));

    expect(onSpotlightJump).toHaveBeenCalledWith('q1', 'question');
    expect(screen.queryByTestId('listening-answer-q1')).toBeNull();
    expect(screen.getByTestId('listening-question-q1')).toHaveAttribute('data-open', 'false');
    expect(screen.getByTestId('listening-answer-toggle-q1')).toHaveAttribute(
      'aria-expanded',
      'false',
    );

    rerender({ spotlight: idleSpotlight });
    expect(screen.queryByTestId('listening-answer-q1')).toBeNull();
    expectAllPanelsClosed(ALL_IDS);
  });
});
