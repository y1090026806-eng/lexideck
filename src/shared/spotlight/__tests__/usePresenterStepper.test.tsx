import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { usePresenterStepper } from '../usePresenterStepper';
import type { StepTarget } from '../stepper';

const TARGETS: StepTarget[] = [
  { questionId: 'q1', questionNumber: '1', evidenceAnchorId: 'anchor-1', paragraphId: 'p-1' },
  { questionId: 'q2', questionNumber: '2', evidenceAnchorId: 'anchor-2', paragraphId: 'p-2' },
  { questionId: 'q3', questionNumber: '3' },
];

interface HookProps {
  targets: readonly StepTarget[];
  enabled?: boolean;
}

function setup(initialProps: HookProps = { targets: TARGETS }) {
  return renderHook(
    ({ targets, enabled }: HookProps) => usePresenterStepper({ targets, enabled }),
    { initialProps },
  );
}

/** Dispatches a keydown; the returned boolean is false when preventDefault was called. */
function press(target: Window | HTMLElement, key: string, init: KeyboardEventInit = {}): boolean {
  return fireEvent.keyDown(target, { key, ...init });
}

function StepperHarness({ targets }: { targets: readonly StepTarget[] }) {
  const stepper = usePresenterStepper({ targets });
  const summary = `${stepper.state.phase}:${stepper.state.activeQuestionId ?? 'none'}:${stepper.state.activeIndex}:${stepper.state.activeAnchorId ?? 'none'}`;
  return (
    <div>
      <output data-testid="state">{summary}</output>
      <button type="button" onClick={() => stepper.jumpTo('q1')}>jump-q1</button>
      <button type="button" onClick={() => stepper.jumpTo('q2', 'evidence')}>jump-q2-evidence</button>
      <button type="button" onClick={() => stepper.jumpTo('q3', 'evidence')}>jump-q3-evidence</button>
      <button type="button" onClick={() => stepper.jumpTo('missing', 'answer')}>jump-missing</button>
      <button type="button" onClick={() => stepper.clearSpotlight()}>clear</button>
    </div>
  );
}

afterEach(cleanup);

describe('usePresenterStepper initial state and API surface', () => {
  it('starts idle with snapshot/spotlight aliases and shared action references', () => {
    const { result } = setup();
    expect(result.current.state).toMatchObject({ phase: 'idle', activeIndex: -1, activeQuestionId: null, activeAnchorId: null, activeParagraphId: null, totalTargets: 3 });
    expect(result.current.snapshot).toEqual({ activeIndex: -1, activeQuestionId: null, activeAnchorId: null, activeParagraphId: null, phase: 'idle', totalTargets: 3 });
    expect(result.current.spotlight).toBe(result.current.snapshot);
    expect(result.current.snapshot).not.toHaveProperty('targets');
    expect(result.current.targets).toEqual(TARGETS);
    expect(result.current.targets).toBe(result.current.state.targets);
    expect(result.current.next).toBe(result.current.stepNext);
    expect(result.current.prev).toBe(result.current.stepPrev);
    expect(result.current.clear).toBe(result.current.clearSpotlight);
    expect(result.current.jumpTo).toBe(result.current.jumpToTarget);
  });

  it('does not re-render or reset when given a fresh equal target array', () => {
    let renders = 0;
    const { result, rerender } = renderHook(() => {
      renders += 1;
      return usePresenterStepper({ targets: TARGETS.map((target) => ({ ...target })) });
    });
    expect(renders).toBe(1);
    expect(result.current.state).toMatchObject({ phase: 'idle', totalTargets: 3 });
    rerender();
    expect(renders).toBe(2);
    expect(result.current.state).toMatchObject({ phase: 'idle', totalTargets: 3 });
  });

  it('exposes programmatic actions with the same transitions and boolean results', () => {
    const { result } = setup();
    act(() => { expect(result.current.next()).toBe(true); });
    expect(result.current.state).toMatchObject({ phase: 'question', activeIndex: 0, activeQuestionId: 'q1' });
    act(() => { expect(result.current.jumpTo('q2', 'evidence')).toBe(true); });
    expect(result.current.snapshot).toMatchObject({ phase: 'evidence', activeQuestionId: 'q2', activeAnchorId: 'anchor-2', totalTargets: 3 });
    act(() => { expect(result.current.clearSpotlight()).toBe(true); });
    expect(result.current.spotlight).toMatchObject({ phase: 'idle', totalTargets: 3 });
    act(() => {
      expect(result.current.clear()).toBe(false);
      expect(result.current.prev()).toBe(false);
      expect(result.current.jumpTo('missing')).toBe(false);
      expect(result.current.next()).toBe(true);
    });
    expect(result.current.state.phase).toBe('question');
  });
});

describe('usePresenterStepper keyboard', () => {
  it('maps all five keys identically on window and body', () => {
    const { result } = setup();
    for (const target of [window, document.body] as const) {
      expect(press(target, 'PageDown')).toBe(false);
      expect(result.current.state).toMatchObject({ phase: 'question', activeIndex: 0, activeQuestionId: 'q1', activeAnchorId: null });
      expect(press(target, 'ArrowRight')).toBe(false);
      expect(result.current.state).toMatchObject({ phase: 'evidence', activeIndex: 0, activeQuestionId: 'q1', activeAnchorId: 'anchor-1', activeParagraphId: 'p-1' });
      expect(result.current.snapshot).toMatchObject({ phase: 'evidence', activeAnchorId: 'anchor-1' });
      expect(press(target, 'PageDown')).toBe(false);
      expect(result.current.state).toMatchObject({ phase: 'answer', activeIndex: 0, activeQuestionId: 'q1' });
      expect(press(target, 'PageUp')).toBe(false);
      expect(result.current.state).toMatchObject({ phase: 'evidence', activeIndex: 0, activeQuestionId: 'q1' });
      expect(press(target, 'ArrowLeft')).toBe(false);
      expect(result.current.state).toMatchObject({ phase: 'question', activeIndex: 0, activeQuestionId: 'q1', activeAnchorId: null, activeParagraphId: null });
      expect(press(target, 'ArrowLeft')).toBe(false);
      expect(result.current.state).toMatchObject({ phase: 'idle', activeIndex: -1, activeQuestionId: null, activeAnchorId: null });
      expect(press(target, 'Escape')).toBe(true);
      expect(result.current.state.phase).toBe('idle');
    }
  });

  it('ignores every key when the target list is empty', () => {
    const { result } = setup({ targets: [] });
    for (const key of ['PageDown', 'ArrowRight', 'PageUp', 'ArrowLeft', 'Escape']) {
      expect(press(window, key)).toBe(true);
      expect(press(document.body, key)).toBe(true);
    }
    expect(result.current.state).toMatchObject({ phase: 'idle', activeIndex: -1, activeQuestionId: null, activeAnchorId: null, activeParagraphId: null, totalTargets: 0 });
    expect(result.current.snapshot).toMatchObject({ phase: 'idle', totalTargets: 0 });
  });

  it('only consumes Escape when the spotlight is not idle', () => {
    const { result } = setup();
    expect(press(window, 'Escape')).toBe(true);
    expect(press(document.body, 'Escape')).toBe(true);
    expect(result.current.state.phase).toBe('idle');
    expect(press(window, 'PageDown')).toBe(false);
    expect(result.current.state).toMatchObject({ phase: 'question', activeQuestionId: 'q1' });
    expect(press(document.body, 'Escape')).toBe(false);
    expect(result.current.state).toMatchObject({ phase: 'idle', activeIndex: -1, activeQuestionId: null, activeAnchorId: null, activeParagraphId: null, totalTargets: 3 });
    expect(press(window, 'Escape')).toBe(true);
  });

  it('skips evidence without anchors and does not consume no-op keys at the edges', () => {
    const { result } = setup();
    expect(press(window, 'PageUp')).toBe(true);
    expect(press(window, 'ArrowLeft')).toBe(true);
    expect(result.current.state.phase).toBe('idle');
    act(() => { result.current.jumpTo('q3'); });
    expect(result.current.state).toMatchObject({ phase: 'question', activeIndex: 2, activeQuestionId: 'q3' });
    expect(press(window, 'ArrowRight')).toBe(false);
    expect(result.current.state).toMatchObject({ phase: 'answer', activeIndex: 2, activeQuestionId: 'q3', activeAnchorId: null, activeParagraphId: null });
    const last = result.current.state;
    expect(press(window, 'PageDown')).toBe(true);
    expect(press(document.body, 'ArrowRight')).toBe(true);
    expect(result.current.state).toBe(last);
    expect(press(document.body, 'ArrowLeft')).toBe(false);
    expect(result.current.state).toMatchObject({ phase: 'question', activeIndex: 2, activeQuestionId: 'q3' });
    expect(press(window, 'ArrowLeft')).toBe(false);
    expect(result.current.state).toMatchObject({ phase: 'answer', activeIndex: 1, activeQuestionId: 'q2', activeAnchorId: 'anchor-2', activeParagraphId: 'p-2' });
  });

  it('ignores keydowns from editable controls and their descendants', () => {
    const { result } = setup();
    press(window, 'PageDown');
    expect(result.current.state).toMatchObject({ phase: 'question', activeQuestionId: 'q1' });
    const before = result.current.state;
    const container = document.createElement('div');
    container.innerHTML =
      '<input><textarea></textarea><select><option>a</option></select>' +
      '<div contenteditable="true"><p><span>inner</span></p></div>';
    const plain = document.createElement('div');
    container.appendChild(plain);
    document.body.appendChild(container);
    try {
      const controls = Array.from(container.querySelectorAll<HTMLElement>('input, textarea, select, option, [contenteditable="true"], [contenteditable="true"] p, [contenteditable="true"] span'));
      expect(controls).toHaveLength(7);
      for (const control of controls) {
        expect(press(control, 'PageDown')).toBe(true);
        expect(press(control, 'ArrowRight')).toBe(true);
        expect(press(control, 'Escape')).toBe(true);
        expect(press(control, 'ArrowLeft')).toBe(true);
      }
      expect(result.current.state).toBe(before);
      // A plain, non-editable element is not protected: the key is consumed.
      expect(press(plain, 'ArrowRight')).toBe(false);
      expect(result.current.state).toMatchObject({ phase: 'evidence', activeQuestionId: 'q1', activeAnchorId: 'anchor-1' });
    } finally {
      container.remove();
    }
  });

  it('passes through keys held with ctrl, meta or alt', () => {
    const { result } = setup();
    press(window, 'PageDown');
    expect(result.current.state).toMatchObject({ phase: 'question', activeQuestionId: 'q1' });
    const modifiers: KeyboardEventInit[] = [{ ctrlKey: true }, { metaKey: true }, { altKey: true }];
    for (const modifier of modifiers) {
      expect(press(window, 'PageDown', modifier)).toBe(true);
      expect(press(document.body, 'ArrowRight', modifier)).toBe(true);
      expect(press(document.body, 'ArrowLeft', modifier)).toBe(true);
      expect(press(document.body, 'Escape', modifier)).toBe(true);
      expect(result.current.state).toMatchObject({ phase: 'question', activeQuestionId: 'q1', activeAnchorId: null });
    }
    expect(press(window, 'ArrowRight')).toBe(false);
    expect(result.current.state).toMatchObject({ phase: 'evidence', activeQuestionId: 'q1', activeAnchorId: 'anchor-1' });
  });

  it('ignores keys while disabled and resumes consuming them when re-enabled', () => {
    const { result, rerender } = setup({ targets: TARGETS, enabled: false });
    for (const key of ['PageDown', 'ArrowRight', 'PageUp', 'ArrowLeft', 'Escape']) {
      expect(press(window, key)).toBe(true);
      expect(press(document.body, key)).toBe(true);
    }
    expect(result.current.state).toMatchObject({ phase: 'idle', activeIndex: -1, totalTargets: 3 });
    rerender({ targets: TARGETS, enabled: true });
    expect(press(window, 'PageDown')).toBe(false);
    expect(result.current.state).toMatchObject({ phase: 'question', activeIndex: 0, activeQuestionId: 'q1' });
    rerender({ targets: TARGETS, enabled: false });
    const frozen = result.current.state;
    expect(press(window, 'PageDown')).toBe(true);
    expect(press(document.body, 'ArrowRight')).toBe(true);
    expect(press(document.body, 'Escape')).toBe(true);
    expect(result.current.state).toBe(frozen);
    rerender({ targets: TARGETS, enabled: true });
    expect(press(document.body, 'ArrowRight')).toBe(false);
    expect(result.current.state).toMatchObject({ phase: 'evidence', activeQuestionId: 'q1', activeAnchorId: 'anchor-1' });
    expect(press(document.body, 'Escape')).toBe(false);
    expect(result.current.state).toMatchObject({ phase: 'idle', totalTargets: 3 });
  });

  it('removes the window listener on unmount', () => {
    const { result, unmount } = setup();
    press(window, 'PageDown');
    expect(result.current.state).toMatchObject({ phase: 'question', activeQuestionId: 'q1' });
    unmount();
    expect(press(window, 'PageDown')).toBe(true);
    expect(press(document.body, 'ArrowRight')).toBe(true);
    expect(press(window, 'Escape')).toBe(true);
  });
});

describe('usePresenterStepper jumpTo via card clicks', () => {
  it('handles jumpTo clicks, missing ids, evidence fallback and clear', () => {
    render(<StepperHarness targets={TARGETS} />);
    const state = screen.getByTestId('state');
    expect(state).toHaveTextContent('idle:none:-1:none');
    fireEvent.click(screen.getByRole('button', { name: 'jump-q1' }));
    expect(state).toHaveTextContent('question:q1:0:none');
    fireEvent.click(screen.getByRole('button', { name: 'jump-q2-evidence' }));
    expect(state).toHaveTextContent('evidence:q2:1:anchor-2');
    fireEvent.click(screen.getByRole('button', { name: 'jump-q3-evidence' }));
    expect(state).toHaveTextContent('answer:q3:2:none');
    // A missing id reconciles safely and keeps the current target.
    fireEvent.click(screen.getByRole('button', { name: 'jump-missing' }));
    expect(state).toHaveTextContent('answer:q3:2:none');
    fireEvent.click(screen.getByRole('button', { name: 'clear' }));
    expect(state).toHaveTextContent('idle:none:-1:none');
    // From idle, a missing id leaves the state idle.
    fireEvent.click(screen.getByRole('button', { name: 'jump-missing' }));
    expect(state).toHaveTextContent('idle:none:-1:none');
  });
});

describe('usePresenterStepper target reconciliation', () => {
  it('preserves the active question by id, follows reorders, and falls back to idle', () => {
    const { result, rerender } = setup();
    press(window, 'PageDown');
    press(window, 'ArrowRight');
    expect(result.current.state).toMatchObject({ phase: 'evidence', activeIndex: 0, activeQuestionId: 'q1', activeAnchorId: 'anchor-1', totalTargets: 3 });

    // "Only difficult questions": q1 stays active even though the list shrinks.
    rerender({ targets: TARGETS.slice(0, 1) });
    expect(result.current.state).toMatchObject({ phase: 'evidence', activeIndex: 0, activeQuestionId: 'q1', activeAnchorId: 'anchor-1', totalTargets: 1 });
    expect(result.current.snapshot).toMatchObject({ phase: 'evidence', activeQuestionId: 'q1', totalTargets: 1 });

    // Reordering keeps q1 active but tracks its new index.
    rerender({ targets: TARGETS.slice(2, 3).concat(TARGETS.slice(0, 1)) });
    expect(result.current.state).toMatchObject({ phase: 'evidence', activeIndex: 1, activeQuestionId: 'q1', totalTargets: 2 });

    // A target variant without evidence downgrades the evidence beat to answer.
    rerender({ targets: [{ questionId: 'q1', questionNumber: '1' }] });
    expect(result.current.state).toMatchObject({ phase: 'answer', activeIndex: 0, activeQuestionId: 'q1', activeAnchorId: null, activeParagraphId: null, totalTargets: 1 });

    // Removing the active question clears the spotlight.
    rerender({ targets: [{ questionId: 'q2', questionNumber: '2' }] });
    expect(result.current.state).toMatchObject({ phase: 'idle', activeIndex: -1, activeQuestionId: null, activeAnchorId: null, activeParagraphId: null, totalTargets: 1 });
  });

  it('reconciles idle state and uses the latest targets for the next keypress', () => {
    const { result, rerender } = setup();
    rerender({ targets: TARGETS.slice(1, 3) });
    expect(result.current.state).toMatchObject({ phase: 'idle', activeIndex: -1, activeQuestionId: null, totalTargets: 2 });
    expect(result.current.targets).toEqual(TARGETS.slice(1, 3));
    expect(press(window, 'PageDown')).toBe(false);
    expect(result.current.state).toMatchObject({ phase: 'question', activeIndex: 0, activeQuestionId: 'q2', totalTargets: 2 });
    expect(press(document.body, 'ArrowRight')).toBe(false);
    expect(result.current.state).toMatchObject({ phase: 'evidence', activeIndex: 0, activeQuestionId: 'q2', activeAnchorId: 'anchor-2', activeParagraphId: 'p-2' });
  });
});
