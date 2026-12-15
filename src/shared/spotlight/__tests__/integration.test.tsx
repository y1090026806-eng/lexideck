import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Paragraph } from '../../../core/schema';
import { createBlockRegistry } from '../../../core/registry';
import { readingBlock, readingPlugin } from '../../../core/registry/__tests__/fixtures';
import { SpotlightParagraph } from '../SpotlightParagraph';
import type { StepTarget } from '../stepper';
import { usePresenterStepper } from '../usePresenterStepper';

/**
 * End-to-end wiring check for the Task 04 pieces: a registry plugin produces
 * `StepTarget[]`, the presenter hook drives the state machine from real
 * keyboard events, and `SpotlightParagraph` renders the snapshot. The QA of
 * each unit lives in its own suite; this one guards the seams between them.
 */

afterEach(() => {
  cleanup();
});

const secondParagraph: Paragraph = {
  id: 'para-2',
  en: 'Students read every day.',
  anchors: [],
};

function Presentation({ targets }: { targets: StepTarget[] }) {
  const stepper = usePresenterStepper({ targets });
  return (
    <div>
      <div data-testid="phase">{stepper.state.phase}</div>
      <div data-testid="active-question">{stepper.state.activeQuestionId ?? 'none'}</div>
      {[...readingBlock.paragraphs, secondParagraph].map((paragraph) => (
        <SpotlightParagraph
          key={paragraph.id}
          paragraph={paragraph}
          spotlight={stepper.spotlight}
          showTranslation={false}
          blockId={readingBlock.id}
        />
      ))}
    </div>
  );
}

function buildTargets(): StepTarget[] {
  const registry = createBlockRegistry();
  registry.register(readingPlugin);
  const plugin = registry.get('reading_mcq');
  if (plugin === undefined) {
    throw new Error('reading_mcq plugin was not registered');
  }
  return plugin.getStepTargets(readingBlock, { onlyDifficult: false, questionResults: {} });
}

function phase(): string | null {
  return screen.getByTestId('phase').textContent;
}

function activeQuestion(): string | null {
  return screen.getByTestId('active-question').textContent;
}

function paragraphState(container: HTMLElement, id: string): string | null {
  return (
    container.querySelector(`[data-spotlight-paragraph="${id}"]`)?.getAttribute('data-spotlight-state') ??
    null
  );
}

function press(key: string): void {
  fireEvent.keyDown(window, { key });
}

describe('spotlight integration (registry → stepper → paragraphs)', () => {
  it('walks q1 (evidence) and q2 (no evidence) with the four phases', () => {
    const targets = buildTargets();
    expect(targets.map((target) => target.questionId)).toEqual(['q-1', 'q-2']);

    const { container } = render(<Presentation targets={targets} />);

    // idle: nothing highlighted, nothing dimmed.
    expect(phase()).toBe('idle');
    expect(activeQuestion()).toBe('none');
    expect(screen.queryByTestId('spotlight-anchor-mark')).toBeNull();
    expect(paragraphState(container, 'para-1')).toBe('normal');
    expect(paragraphState(container, 'para-2')).toBe('normal');

    // First beat: question card only, still no dimming.
    press('PageDown');
    expect(phase()).toBe('question');
    expect(activeQuestion()).toBe('q-1');
    expect(paragraphState(container, 'para-1')).toBe('normal');
    expect(paragraphState(container, 'para-2')).toBe('normal');

    // Evidence: quote marked, anchor paragraph active, the other paragraph dim.
    press('PageDown');
    expect(phase()).toBe('evidence');
    expect(activeQuestion()).toBe('q-1');
    const mark = screen.getByTestId('spotlight-anchor-mark');
    expect(mark.textContent).toBe('opens at nine');
    expect(mark.getAttribute('data-spotlight-anchor')).toBe('anchor-1');
    expect(screen.getByTestId('anchor-badge').textContent).toBe('依据');
    expect(paragraphState(container, 'para-1')).toBe('active');
    expect(paragraphState(container, 'para-2')).toBe('dim');

    // Answer: evidence stays on screen.
    press('PageDown');
    expect(phase()).toBe('answer');
    expect(screen.getByTestId('spotlight-anchor-mark').textContent).toBe('opens at nine');
    expect(paragraphState(container, 'para-1')).toBe('active');
    expect(paragraphState(container, 'para-2')).toBe('dim');

    // Next question: clean slate (question phase, no marks, no dimming).
    press('PageDown');
    expect(phase()).toBe('question');
    expect(activeQuestion()).toBe('q-2');
    expect(screen.queryByTestId('spotlight-anchor-mark')).toBeNull();
    expect(paragraphState(container, 'para-1')).toBe('normal');
    expect(paragraphState(container, 'para-2')).toBe('normal');

    // q2 has no evidence anchor: question → answer skips the evidence beat.
    press('PageDown');
    expect(phase()).toBe('answer');
    expect(activeQuestion()).toBe('q-2');
    expect(screen.queryByTestId('spotlight-anchor-mark')).toBeNull();
    // With no active anchor/paragraph, paragraphs must stay readable, not dim.
    expect(paragraphState(container, 'para-1')).toBe('normal');
    expect(paragraphState(container, 'para-2')).toBe('normal');

    // Last target's answer: next is a no-op (no wrap-around).
    press('PageDown');
    expect(phase()).toBe('answer');
    expect(activeQuestion()).toBe('q-2');
  });

  it('steps backwards symmetrically from the last target', () => {
    const { container } = render(<Presentation targets={buildTargets()} />);

    // q1 question → q1 evidence → q1 answer → q2 question.
    press('ArrowRight');
    press('ArrowRight');
    press('ArrowRight');
    press('ArrowRight');
    expect(phase()).toBe('question');
    expect(activeQuestion()).toBe('q-2');

    // Back to q1's answer beat: evidence is highlighted again.
    press('PageUp');
    expect(phase()).toBe('answer');
    expect(activeQuestion()).toBe('q-1');
    expect(screen.getByTestId('spotlight-anchor-mark').textContent).toBe('opens at nine');
    expect(paragraphState(container, 'para-1')).toBe('active');
    expect(paragraphState(container, 'para-2')).toBe('dim');

    press('PageUp');
    expect(phase()).toBe('evidence');
    press('PageUp');
    expect(phase()).toBe('question');
    press('PageUp');
    expect(phase()).toBe('idle');
    expect(screen.queryByTestId('spotlight-anchor-mark')).toBeNull();
    expect(paragraphState(container, 'para-1')).toBe('normal');
    expect(paragraphState(container, 'para-2')).toBe('normal');
  });

  it('reconciles targets when the only-difficult filter shrinks the list', () => {
    const targets = buildTargets();
    const difficultOnly = targets.filter((target) => target.questionId === 'q-1');
    const { container, rerender } = render(<Presentation targets={targets} />);

    press('PageDown');
    press('PageDown');
    expect(phase()).toBe('evidence');
    expect(activeQuestion()).toBe('q-1');

    // q1 survives the filter: keep the beat and its highlight.
    rerender(<Presentation targets={difficultOnly} />);
    expect(phase()).toBe('evidence');
    expect(activeQuestion()).toBe('q-1');
    expect(screen.getByTestId('spotlight-anchor-mark').textContent).toBe('opens at nine');
    expect(paragraphState(container, 'para-1')).toBe('active');

    // Dropping the active target resets to idle and clears all decoration.
    rerender(<Presentation targets={[]} />);
    expect(phase()).toBe('idle');
    expect(activeQuestion()).toBe('none');
    expect(screen.queryByTestId('spotlight-anchor-mark')).toBeNull();
    expect(paragraphState(container, 'para-1')).toBe('normal');
  });
});
