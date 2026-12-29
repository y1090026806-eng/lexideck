/**
 * Presenter stepper + spotlight tests on the real reading block: keyboard
 * beats, evidence anchoring / dimming, locate & card jumps, manual answer
 * toggles, editable-target guards and block switch focus reset.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { useAppStore } from '../../app/useAppStore';
import { registerCoreBlocks } from '../../blocks';
import {
  BLOCK_A2,
  Q1,
  Q2,
  disposeAdapters,
  renderStage,
  resetTeachState,
} from '../teach/__tests__/teach-fixtures';

beforeAll(() => {
  registerCoreBlocks();
});

beforeEach(() => {
  resetTeachState();
});

afterEach(async () => {
  cleanup();
  await disposeAdapters();
});

function capsule(): HTMLElement {
  return screen.getByTestId('stepper-capsule');
}

function para(paragraphId: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(
    `[data-spotlight-paragraph="${paragraphId}"]`,
  );
  if (found === null) {
    throw new Error(`missing spotlight paragraph ${paragraphId}`);
  }
  return found;
}

function card(questionId: string): HTMLElement {
  return screen.getByTestId(`reading-question-${questionId}`);
}

function press(key: string, init: KeyboardEventInit = {}): void {
  fireEvent.keyDown(window, { key, ...init });
}

describe('翻页笔三拍与聚光灯', () => {
  it('PageDown 走完「题目 → 原文依据 → 答案」：题卡高亮、段落暗化、锚点标记与解析自动展开', async () => {
    await renderStage();

    press('PageDown');
    expect(capsule()).toHaveAttribute('data-phase', 'question');
    expect(capsule()).toHaveAttribute('data-step-index', '0');
    expect(capsule()).toHaveAttribute('data-active-question-id', Q1);
    expect(screen.getByTestId('stepper-progress')).toHaveTextContent('第 1/2 题 · 题目');
    expect(card(Q1)).toHaveAttribute('data-active', 'true');
    expect(card(Q2)).toHaveAttribute('data-active', 'false');
    expect(card(Q1)).toHaveAttribute('data-open', 'false');
    expect(para('b-a1-p1')).toHaveAttribute('data-spotlight-state', 'normal');
    expect(para('b-a1-p2')).toHaveAttribute('data-spotlight-state', 'normal');
    expect(screen.queryByTestId('spotlight-anchor-mark')).not.toBeInTheDocument();

    press('PageDown');
    expect(capsule()).toHaveAttribute('data-phase', 'evidence');
    expect(screen.getByTestId('stepper-progress')).toHaveTextContent('第 1/2 题 · 原文依据');
    expect(para('b-a1-p1')).toHaveAttribute('data-spotlight-state', 'active');
    expect(para('b-a1-p2')).toHaveAttribute('data-spotlight-state', 'dim');
    expect(screen.getByTestId('spotlight-anchor-mark')).toHaveAttribute(
      'data-spotlight-anchor',
      'b-a1-anchor-1',
    );
    expect(screen.getByTestId('spotlight-anchor-mark')).toHaveTextContent(
      'Students feel confident',
    );
    expect(screen.getByTestId('anchor-badge')).toHaveTextContent('依据');
    expect(card(Q1)).toHaveAttribute('data-open', 'false');

    press('PageDown');
    expect(capsule()).toHaveAttribute('data-phase', 'answer');
    expect(screen.getByTestId('stepper-progress')).toHaveTextContent('第 1/2 题 · 答案');
    expect(para('b-a1-p1')).toHaveAttribute('data-spotlight-state', 'active');
    expect(para('b-a1-p2')).toHaveAttribute('data-spotlight-state', 'dim');
    expect(card(Q1)).toHaveAttribute('data-open', 'true');
    expect(screen.getByTestId(`answer-${Q1}`)).toBeInTheDocument();
    expect(screen.getByTestId(`answer-label-${Q1}`)).toHaveTextContent('A');

    press('PageDown');
    expect(capsule()).toHaveAttribute('data-phase', 'question');
    expect(capsule()).toHaveAttribute('data-step-index', '1');
    expect(capsule()).toHaveAttribute('data-active-question-id', Q2);
    expect(screen.getByTestId('stepper-progress')).toHaveTextContent('第 2/2 题 · 题目');
    expect(card(Q2)).toHaveAttribute('data-active', 'true');
    expect(card(Q1)).toHaveAttribute('data-active', 'false');
    expect(card(Q1)).toHaveAttribute('data-open', 'false');
    expect(para('b-a1-p1')).toHaveAttribute('data-spotlight-state', 'normal');
    expect(para('b-a1-p2')).toHaveAttribute('data-spotlight-state', 'normal');
    expect(screen.queryByTestId('spotlight-anchor-mark')).not.toBeInTheDocument();
  });

  it('最后一题答案处下一步被夹具夹住；上一步与清除按钮/方向键可用', async () => {
    await renderStage();
    const next = screen.getByTestId('stepper-next');
    const prev = screen.getByTestId('stepper-prev');
    const clear = screen.getByTestId('stepper-clear');

    expect(prev).toBeDisabled();
    expect(clear).toBeDisabled();
    expect(next).toBeEnabled();

    fireEvent.click(next);
    expect(capsule()).toHaveAttribute('data-phase', 'question');
    expect(capsule()).toHaveAttribute('data-step-index', '0');
    expect(prev).toBeEnabled();
    expect(clear).toBeEnabled();

    press('ArrowLeft');
    expect(capsule()).toHaveAttribute('data-phase', 'idle');
    expect(prev).toBeDisabled();
    expect(clear).toBeDisabled();

    press('ArrowRight');
    press('ArrowRight');
    expect(capsule()).toHaveAttribute('data-phase', 'evidence');
    press('ArrowLeft');
    expect(capsule()).toHaveAttribute('data-phase', 'question');

    press('ArrowRight');
    press('Escape');
    expect(capsule()).toHaveAttribute('data-phase', 'idle');
    expect(para('b-a1-p1')).toHaveAttribute('data-spotlight-state', 'normal');
    expect(para('b-a1-p2')).toHaveAttribute('data-spotlight-state', 'normal');
    expect(screen.queryByTestId('spotlight-anchor-mark')).not.toBeInTheDocument();

    fireEvent.click(next);
    fireEvent.click(next);
    fireEvent.click(next);
    expect(capsule()).toHaveAttribute('data-phase', 'answer');
    expect(capsule()).toHaveAttribute('data-step-index', '0');

    fireEvent.click(next);
    fireEvent.click(next);
    fireEvent.click(next);
    expect(capsule()).toHaveAttribute('data-phase', 'answer');
    expect(capsule()).toHaveAttribute('data-step-index', '1');
    expect(next).toBeDisabled();
    expect(card(Q2)).toHaveAttribute('data-open', 'true');

    press('PageDown');
    expect(capsule()).toHaveAttribute('data-phase', 'answer');
    expect(capsule()).toHaveAttribute('data-step-index', '1');

    fireEvent.click(clear);
    expect(capsule()).toHaveAttribute('data-phase', 'idle');
    expect(capsule()).toHaveAttribute('data-step-index', '-1');
    expect(capsule()).toHaveAttribute('data-active-question-id', '');
    expect(screen.getByTestId('stepper-progress')).toHaveTextContent('待命（共 2 题）');
  });

  it('定位原文、点击题卡与手动展开解析互不误触发', async () => {
    await renderStage();

    fireEvent.click(screen.getByTestId(`locate-${Q1}`));
    expect(capsule()).toHaveAttribute('data-phase', 'evidence');
    expect(capsule()).toHaveAttribute('data-step-index', '0');
    expect(capsule()).toHaveAttribute('data-active-question-id', Q1);
    expect(para('b-a1-p1')).toHaveAttribute('data-spotlight-state', 'active');
    expect(para('b-a1-p2')).toHaveAttribute('data-spotlight-state', 'dim');
    expect(card(Q1)).toHaveAttribute('data-open', 'false');

    fireEvent.click(screen.getByTestId(`stem-${Q2}`));
    expect(capsule()).toHaveAttribute('data-phase', 'question');
    expect(capsule()).toHaveAttribute('data-step-index', '1');
    expect(capsule()).toHaveAttribute('data-active-question-id', Q2);
    expect(card(Q2)).toHaveAttribute('data-active', 'true');
    expect(para('b-a1-p1')).toHaveAttribute('data-spotlight-state', 'normal');

    fireEvent.click(screen.getByTestId(`answer-toggle-${Q2}`));
    expect(capsule()).toHaveAttribute('data-phase', 'question');
    expect(card(Q2)).toHaveAttribute('data-open', 'true');
    expect(screen.getByTestId(`answer-${Q2}`)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId(`answer-toggle-${Q2}`));
    expect(card(Q2)).toHaveAttribute('data-open', 'false');
    expect(screen.queryByTestId(`answer-${Q2}`)).not.toBeInTheDocument();

    fireEvent.click(card(Q1));
    expect(capsule()).toHaveAttribute('data-active-question-id', Q1);
    expect(capsule()).toHaveAttribute('data-step-index', '0');
    expect(card(Q1)).toHaveAttribute('data-active', 'true');
    expect(card(Q2)).toHaveAttribute('data-active', 'false');
    expect(within(card(Q1)).getByTestId('difficulty-rater')).toBeInTheDocument();
  });

  it('在输入控件、可编辑元素与组合键下不步进；普通按键才生效', async () => {
    await renderStage();

    fireEvent.keyDown(screen.getByTestId('class-select'), { key: 'PageDown' });
    expect(capsule()).toHaveAttribute('data-phase', 'idle');

    const input = document.createElement('input');
    input.setAttribute('data-testid', 'stepper-test-input');
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    editable.setAttribute('data-testid', 'stepper-test-editable');
    document.body.append(input, editable);
    try {
      fireEvent.keyDown(input, { key: 'PageDown' });
      fireEvent.keyDown(editable, { key: 'ArrowRight' });
      expect(capsule()).toHaveAttribute('data-phase', 'idle');

      press('PageDown', { ctrlKey: true });
      press('ArrowRight', { metaKey: true });
      press('PageDown', { altKey: true });
      press('Escape');
      expect(capsule()).toHaveAttribute('data-phase', 'idle');

      press('PageDown');
      expect(capsule()).toHaveAttribute('data-phase', 'question');
    } finally {
      input.remove();
      editable.remove();
    }
  });

  it('切换题块清空当前聚焦与锚点；外部 store 换块同样清空', async () => {
    await renderStage();
    press('PageDown');
    press('PageDown');
    expect(capsule()).toHaveAttribute('data-phase', 'evidence');
    expect(capsule()).toHaveAttribute('data-active-question-id', Q1);
    expect(para('b-a1-p1')).toHaveAttribute('data-spotlight-state', 'active');
    expect(screen.getByTestId('spotlight-anchor-mark')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('dock-tab-blocks'));
    fireEvent.click(screen.getByTestId(`block-tab-${BLOCK_A2}`));
    expect(capsule()).toHaveAttribute('data-phase', 'idle');
    expect(capsule()).toHaveAttribute('data-step-index', '-1');
    expect(capsule()).toHaveAttribute('data-active-question-id', '');
    expect(capsule()).toHaveAttribute('data-step-count', '2');
    expect(screen.getByTestId('stepper-progress')).toHaveTextContent('待命（共 2 题）');
    expect(screen.queryByTestId('spotlight-anchor-mark')).not.toBeInTheDocument();
    expect(para('b-a2-p1')).toHaveAttribute('data-spotlight-state', 'normal');
    expect(para('b-a2-p2')).toHaveAttribute('data-spotlight-state', 'normal');

    press('PageDown');
    expect(capsule()).toHaveAttribute('data-active-question-id', 'b-a2-q1');
    expect(card('b-a2-q1')).toHaveAttribute('data-active', 'true');

    act(() => {
      useAppStore.getState().setActiveBlockId('b-a1');
    });
    expect(capsule()).toHaveAttribute('data-phase', 'idle');
    expect(card(Q1)).toHaveAttribute('data-active', 'false');
    expect(card(Q1)).toHaveAttribute('data-open', 'false');
  });
});
