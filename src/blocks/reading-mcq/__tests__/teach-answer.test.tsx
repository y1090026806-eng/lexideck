import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BlockTeachProps } from '../../../core/registry/block-plugin';
import type { StepPhase } from '../../../core/registry/step-types';
import { ReadingTeachView } from '../TeachView';
import {
  answerSpotlight,
  questionSpotlight,
  readingBlock,
  teachProps,
} from './fixtures';

afterEach(cleanup);

type Overrides = Partial<BlockTeachProps<'reading_mcq'>>;

function card(questionId: string): HTMLElement {
  return screen.getByTestId(`reading-question-${questionId}`);
}

function renderTeach(overrides: Overrides = {}) {
  const base = teachProps(overrides);
  const view = render(<ReadingTeachView {...base} />);
  const rerenderWith = (next: Overrides): void => {
    view.rerender(<ReadingTeachView {...base} {...next} />);
  };
  return { rerenderWith, base };
}

describe('ReadingTeachView · answer auto-open', () => {
  it('auto-opens the active answer on the answer beat and highlights its evidence paragraph', () => {
    const { rerenderWith } = renderTeach();
    expect(screen.queryByTestId('answer-q-1')).not.toBeInTheDocument();

    rerenderWith({ spotlight: answerSpotlight('q-1') });
    expect(screen.getByTestId('answer-q-1')).toBeInTheDocument();
    expect(screen.queryByTestId('answer-q-2')).not.toBeInTheDocument();
    expect(card('q-1')).toHaveAttribute('data-active', 'true');
    expect(card('q-1')).toHaveAttribute('data-open', 'true');
    expect(card('q-2')).toHaveAttribute('data-active', 'false');
    expect(screen.getByTestId('answer-toggle-q-1')).toHaveTextContent('收起解析');
    expect(screen.getByTestId('answer-toggle-q-1')).toHaveAttribute('aria-expanded', 'true');

    const paragraphs = within(screen.getByTestId('reading-passage')).getAllByTestId(
      'spotlight-paragraph',
    );
    expect(paragraphs).toHaveLength(3);
    expect(paragraphs[0]).toHaveAttribute('data-spotlight-state', 'active');
    expect(paragraphs[1]).toHaveAttribute('data-spotlight-state', 'dim');
    expect(paragraphs[2]).toHaveAttribute('data-spotlight-state', 'dim');
    expect(within(paragraphs[0] as HTMLElement).getByTestId('spotlight-anchor-mark')).toHaveTextContent(
      'plant vegetables in the school garden',
    );
  });

  it('respects a manual collapse during the answer beat and does not reopen on rerender', () => {
    const { rerenderWith } = renderTeach({ spotlight: answerSpotlight('q-1') });
    expect(screen.getByTestId('answer-q-1')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('answer-toggle-q-1'));
    expect(screen.queryByTestId('answer-q-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('answer-toggle-q-1')).toHaveTextContent('查看解析');

    // Same active question + phase: the auto-open effect must not fire again.
    rerenderWith({ spotlight: answerSpotlight('q-1') });
    expect(screen.queryByTestId('answer-q-1')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('answer-toggle-q-1'));
    expect(screen.getByTestId('answer-q-1')).toBeInTheDocument();
    expect(screen.getByTestId('answer-toggle-q-1')).toHaveTextContent('收起解析');
  });

  it('lets the teacher open any card manually and only auto-closes the auto-opened card', () => {
    const { rerenderWith } = renderTeach();
    fireEvent.click(screen.getByTestId('answer-toggle-q-2'));
    expect(screen.getByTestId('answer-q-2')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('answer-toggle-q-2'));
    expect(screen.queryByTestId('answer-q-2')).not.toBeInTheDocument();

    rerenderWith({ spotlight: answerSpotlight('q-1') });
    expect(screen.getByTestId('answer-q-1')).toBeInTheDocument();
    // Teacher opens q-3 manually while q-1 is auto-open.
    fireEvent.click(screen.getByTestId('answer-toggle-q-3'));
    expect(screen.getByTestId('answer-q-3')).toBeInTheDocument();
    expect(screen.getByTestId('answer-q-1')).toBeInTheDocument();

    // Question beat for the next question: auto q-1 closes, manual q-3 stays.
    rerenderWith({ spotlight: questionSpotlight('q-2') });
    expect(screen.queryByTestId('answer-q-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('answer-q-3')).toBeInTheDocument();
    expect(card('q-3')).toHaveAttribute('data-open', 'true');

    // Answer beat for q-2 auto-opens q-2 while manual q-3 remains open.
    rerenderWith({ spotlight: answerSpotlight('q-2') });
    expect(screen.getByTestId('answer-q-2')).toBeInTheDocument();
    expect(screen.getByTestId('answer-q-3')).toBeInTheDocument();

    // Leaving q-2's answer beat closes q-2 (now auto) but keeps manual q-3.
    rerenderWith({ spotlight: questionSpotlight('q-2') });
    expect(screen.queryByTestId('answer-q-2')).not.toBeInTheDocument();
    expect(screen.getByTestId('answer-q-3')).toBeInTheDocument();
  });
});

describe('ReadingTeachView · analysis tabs', () => {
  it('switches 正确理由 / 干扰项拆解 / 解题规律 in place without triggering the card jump', () => {
    const onSpotlightJump = vi.fn<(questionId: string, phase?: StepPhase) => void>();
    renderTeach({ spotlight: answerSpotlight('q-1'), onSpotlightJump });
    const answer = screen.getByTestId('answer-q-1');
    const q1 = readingBlock.questions[0]!;

    expect(within(answer).getByTestId('answer-label-q-1')).toHaveTextContent('A');
    expect(within(answer).getAllByTestId('clickable-text')[0]?.textContent).toBe(
      q1.options[0]?.text,
    );

    const whyTab = within(answer).getByRole('tab', { name: '正确理由' });
    const distractorsTab = within(answer).getByRole('tab', { name: '干扰项拆解' });
    const takeawayTab = within(answer).getByRole('tab', { name: '解题规律' });
    const panel = within(answer).getByTestId('analysis-panel-q-1');

    expect(whyTab).toHaveAttribute('aria-selected', 'true');
    expect(distractorsTab).toHaveAttribute('aria-selected', 'false');
    expect(within(panel).getByTestId('clickable-text').textContent).toBe(q1.analysis.whyCorrect);

    fireEvent.click(distractorsTab);
    expect(distractorsTab).toHaveAttribute('aria-selected', 'true');
    expect(whyTab).toHaveAttribute('aria-selected', 'false');
    const list = within(panel).getByTestId('distractors-q-1');
    expect(list.textContent).toContain('B');
    expect(list.textContent).toContain('The passage never mentions selling vegetables at the market.');
    expect(list.textContent).toContain('C');
    expect(list.textContent).toContain('No farm outside the city is mentioned in the passage.');
    expect(within(panel).getAllByTestId('clickable-text').map((node) => node.textContent)).toEqual(
      q1.analysis.distractors.map((item) => item.reason),
    );

    fireEvent.click(takeawayTab);
    expect(takeawayTab).toHaveAttribute('aria-selected', 'true');
    expect(within(panel).getByTestId('clickable-text').textContent).toBe(q1.analysis.takeaway);

    // Tab clicks are an interactive island: the stepper stays on the answer beat.
    expect(onSpotlightJump).not.toHaveBeenCalled();
    expect(card('q-1')).toHaveAttribute('data-active', 'true');
    expect(card('q-1')).toHaveAttribute('data-open', 'true');
  });

  it('shows friendly placeholders for empty analysis content', () => {
    renderTeach({ spotlight: answerSpotlight('q-4') });
    const answer = screen.getByTestId('answer-q-4');
    const panel = within(answer).getByTestId('analysis-panel-q-4');
    expect(within(panel).getByTestId('clickable-text').textContent).toBe(
      readingBlock.questions[3]!.analysis.whyCorrect,
    );

    fireEvent.click(within(answer).getByRole('tab', { name: '干扰项拆解' }));
    const list = within(panel).getByTestId('distractors-q-4');
    expect(list.textContent).toContain('B');
    expect(list.textContent).toContain('They record their growth carefully, so they are not careless.');

    fireEvent.click(within(answer).getByRole('tab', { name: '解题规律' }));
    expect(within(panel).getByText('暂无解题规律。')).toBeInTheDocument();

    cleanup();
    renderTeach();
    fireEvent.click(screen.getByTestId('answer-toggle-q-3'));
    const q3Answer = screen.getByTestId('answer-q-3');
    const q3Panel = within(q3Answer).getByTestId('analysis-panel-q-3');
    fireEvent.click(within(q3Answer).getByRole('tab', { name: '干扰项拆解' }));
    expect(within(q3Panel).getByText('暂无干扰项拆解。')).toBeInTheDocument();
    fireEvent.click(within(q3Answer).getByRole('tab', { name: '解题规律' }));
    expect(within(q3Panel).getByTestId('clickable-text').textContent).toBe(
      readingBlock.questions[2]!.analysis.takeaway,
    );
  });
});

describe('ReadingTeachView · click isolation inside an open card', () => {
  it('never fires the card jump from the answer panel, but keeps body and locate clicks working', () => {
    const onSpotlightJump = vi.fn<(questionId: string, phase?: StepPhase) => void>();
    renderTeach({ spotlight: answerSpotlight('q-1'), onSpotlightJump });
    const answer = screen.getByTestId('answer-q-1');

    fireEvent.click(answer);
    fireEvent.click(within(answer).getByRole('button', { name: 'paragraph' }));
    fireEvent.click(within(answer).getByText('正确答案：'));
    fireEvent.click(screen.getByTestId('answer-toggle-q-1'));
    expect(onSpotlightJump).not.toHaveBeenCalled();

    fireEvent.click(within(card('q-1')).getByTestId('stem-q-1'));
    expect(onSpotlightJump).toHaveBeenLastCalledWith('q-1', 'question');
    fireEvent.click(screen.getByTestId('locate-q-1'));
    expect(onSpotlightJump).toHaveBeenLastCalledWith('q-1', 'evidence');
  });
});
