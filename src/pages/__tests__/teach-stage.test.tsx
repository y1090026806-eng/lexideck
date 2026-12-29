/**
 * TeachStagePage shell tests: minimal top bar, empty / unregistered
 * protection, reader font sizing, translation, fullscreen and block tabs.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { useAppStore } from '../../app/useAppStore';
import { registerCoreBlocks } from '../../blocks';
import { blockRegistry } from '../../core/registry';
import {
  BLOCK_A1,
  BLOCK_A2,
  MATERIAL_A,
  MATERIAL_EMPTY,
  MATERIAL_PURE,
  Q1,
  Q2,
  disposeAdapters,
  renderEmptyStage,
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

function restoreProperty(
  target: object,
  key: string,
  descriptor: PropertyDescriptor | undefined,
): void {
  if (descriptor === undefined) {
    Reflect.deleteProperty(target, key);
    return;
  }
  Object.defineProperty(target, key, descriptor);
}

describe('TeachStagePage 外壳与顶栏', () => {
  it('默认进入纯净上课态：顶栏、阅读区、翻页笔胶囊与返回入口', async () => {
    await renderStage();

    expect(screen.getByTestId('teach-page')).toHaveAttribute('data-material-id', MATERIAL_A);
    expect(screen.getByTestId('teach-page')).toHaveAttribute('data-stage-mode', 'teach');
    expect(screen.getByTestId('teach-topbar')).toBeInTheDocument();
    expect(screen.getByTestId('material-title')).toHaveTextContent('讲评资料 A：阅读专项');
    expect(screen.getByTestId('class-select')).toHaveValue('class-teach-a');
    expect(screen.getByTestId('teach-active-block-label')).toHaveTextContent('阅读理解 A1');
    fireEvent.click(screen.getByTestId('dock-tab-blocks'));
    expect(screen.getByTestId('block-tab-b-a1')).toHaveAttribute('data-block-type', 'reading_mcq');
    expect(screen.getByTestId('block-tab-b-a1')).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('block-tab-b-a2')).toHaveAttribute('data-active', 'false');
    fireEvent.click(screen.getByTestId('dock-tab-tools'));
    expect(screen.getByTestId('only-difficult-toggle')).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByTestId('dock-drawer-close'));
    expect(screen.queryByTestId('prep-toolbar')).not.toBeInTheDocument();

    const reader = screen.getByTestId('teach-reader');
    expect(reader).toHaveAttribute('data-font-size', '18');
    expect(reader).toHaveAttribute('data-passage-font-size', '20');
    expect(reader).toHaveAttribute('data-question-font-size', '18');
    expect(reader).toHaveAttribute('data-stage-mode', 'teach');
    expect(reader).toHaveAttribute('data-show-translation', 'false');
    expect(reader.style.getPropertyValue('--lexi-passage-fs')).toBe('20px');
    expect(reader.style.getPropertyValue('--lexi-question-fs')).toBe('18px');
    expect(screen.getByTestId('reading-teach')).toHaveAttribute('data-mode', 'teach');
    expect(screen.getByTestId(`reading-question-${Q1}`)).toBeInTheDocument();
    expect(screen.getByTestId(`reading-question-${Q2}`)).toBeInTheDocument();

    const capsule = screen.getByTestId('stepper-capsule');
    expect(capsule).toHaveAttribute('data-phase', 'idle');
    expect(capsule).toHaveAttribute('data-step-count', '2');
    expect(capsule).toHaveAttribute('data-step-index', '-1');
    expect(screen.getByTestId('stepper-progress')).toHaveTextContent('待命（共 2 题）');
    expect(screen.getByTestId('stepper-prev')).toBeDisabled();
    expect(screen.getByTestId('stepper-next')).toBeEnabled();
    expect(screen.getByTestId('stepper-clear')).toBeDisabled();

    fireEvent.click(screen.getByTestId('teach-back'));
    expect(useAppStore.getState().route).toBe('library');
  });

  it('无资料时渲染 teach-empty，返回按钮可回到资料库', async () => {
    await renderEmptyStage();

    expect(screen.getByTestId('teach-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('teach-topbar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('teach-reader')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('teach-back'));
    expect(useAppStore.getState().route).toBe('library');
  });

  it('未注册题型渲染友好占位，备课态禁用编辑并诚实提示', async () => {
    // v0.3 registers every schema block type, so this test temporarily
    // unregisters one to keep covering the unknown-plugin fallback path.
    blockRegistry.unregister('pure_reading');
    try {
      await renderStage({ materialId: MATERIAL_PURE });

      const fallback = screen.getByTestId('unregistered-block-pure_reading');
      expect(fallback).toHaveAttribute('data-block-type', 'pure_reading');
      expect(screen.queryByTestId('reading-teach')).not.toBeInTheDocument();
      expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-step-count', '0');
      expect(screen.getByTestId('stepper-next')).toBeDisabled();

      fireEvent.click(screen.getByTestId('stage-mode-toggle'));
      expect(screen.getByTestId('prep-toolbar')).toBeInTheDocument();
      expect(screen.getByTestId('block-edit-unavailable')).toHaveTextContent('尚未注册编辑插件');
      expect(screen.queryByTestId('edit-block-button')).not.toBeInTheDocument();
    } finally {
      registerCoreBlocks();
    }
  });

  it('空题块资料渲染 teach-no-block，备课态提示无需快校', async () => {
    await renderStage({ materialId: MATERIAL_EMPTY });

    expect(screen.getByTestId('teach-no-block')).toBeInTheDocument();
    expect(screen.queryByTestId('stepper-capsule')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('stage-mode-toggle'));
    expect(screen.getByTestId('prep-toolbar')).toBeInTheDocument();
    expect(screen.getByTestId('prep-empty')).toBeInTheDocument();
  });

  it('题块切换更新当前积木并重置聚焦', async () => {
    await renderStage();

    fireEvent.keyDown(window, { key: 'PageDown' });
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-phase', 'question');
    expect(screen.getByTestId(`reading-question-${Q1}`)).toHaveAttribute('data-active', 'true');

    fireEvent.click(screen.getByTestId('dock-tab-blocks'));
    fireEvent.click(screen.getByTestId(`block-tab-${BLOCK_A2}`));

    expect(screen.getByTestId('teach-active-block-label')).toHaveTextContent('阅读理解 A2');
    fireEvent.click(screen.getByTestId('dock-tab-blocks'));
    expect(screen.getByTestId(`block-tab-${BLOCK_A2}`)).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId(`block-tab-${BLOCK_A1}`)).toHaveAttribute('data-active', 'false');
    fireEvent.click(screen.getByTestId('dock-drawer-close'));
    expect(screen.getByTestId('teach-reader')).toHaveTextContent('阅读理解 A2');
    expect(screen.queryByTestId(`reading-question-${Q1}`)).not.toBeInTheDocument();
    expect(screen.getByTestId('reading-question-b-a2-q1')).toBeInTheDocument();
    expect(screen.getByTestId('reading-question-b-a2-q2')).toBeInTheDocument();
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-phase', 'idle');
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-step-count', '2');
  });

  it('原文与题目字号独立调节并真实注入阅读区 CSS 变量', async () => {
    await renderStage();
    const reader = (): HTMLElement => screen.getByTestId('teach-reader');
    const topbar = (): HTMLElement => screen.getByTestId('teach-topbar');

    expect(reader().style.getPropertyValue('--lexi-passage-fs')).toBe('20px');
    expect(reader().style.getPropertyValue('--lexi-question-fs')).toBe('18px');
    fireEvent.click(screen.getByTestId('dock-tab-tools'));
    expect(screen.getByTestId('passage-font-value')).toHaveTextContent('20px');
    expect(screen.getByTestId('question-font-value')).toHaveTextContent('18px');

    fireEvent.click(screen.getByTestId('question-font-increase'));
    expect(reader()).toHaveAttribute('data-font-size', '22');
    expect(reader()).toHaveAttribute('data-question-font-size', '22');
    expect(reader()).toHaveAttribute('data-passage-font-size', '20');
    expect(reader().style.getPropertyValue('--lexi-question-fs')).toBe('22px');
    expect(reader().style.getPropertyValue('--lexi-passage-fs')).toBe('20px');
    expect(reader().style.getPropertyValue('--lexi-scale')).toBe('1.22');
    expect(screen.getByTestId('question-font-value')).toHaveTextContent('22px');
    expect(screen.getByTestId('passage-font-value')).toHaveTextContent('20px');

    fireEvent.click(screen.getByTestId('passage-font-increase'));
    expect(reader()).toHaveAttribute('data-passage-font-size', '24');
    expect(reader()).toHaveAttribute('data-question-font-size', '22');
    expect(reader().style.getPropertyValue('--lexi-passage-fs')).toBe('24px');
    expect(reader().style.getPropertyValue('--lexi-question-fs')).toBe('22px');
    expect(topbar()).toHaveAttribute('data-font-passage', '24');
    expect(topbar()).toHaveAttribute('data-font-question', '22');

    for (let step = 0; step < 10; step += 1) {
      fireEvent.click(screen.getByTestId('question-font-increase'));
    }
    expect(reader()).toHaveAttribute('data-question-font-size', '40');
    expect(reader().style.getPropertyValue('--lexi-question-fs')).toBe('40px');
    expect(screen.getByTestId('question-font-increase')).toBeDisabled();
    expect(screen.getByTestId('question-font-decrease')).toBeEnabled();
    expect(screen.getByTestId('passage-font-increase')).toBeEnabled();

    for (let step = 0; step < 10; step += 1) {
      fireEvent.click(screen.getByTestId('passage-font-increase'));
    }
    expect(reader()).toHaveAttribute('data-passage-font-size', '48');
    expect(screen.getByTestId('passage-font-increase')).toBeDisabled();

    for (let step = 0; step < 12; step += 1) {
      fireEvent.click(screen.getByTestId('passage-font-decrease'));
    }
    expect(reader()).toHaveAttribute('data-passage-font-size', '16');
    expect(reader().style.getPropertyValue('--lexi-passage-fs')).toBe('16px');
    expect(screen.getByTestId('passage-font-decrease')).toBeDisabled();
    expect(screen.getByTestId('passage-font-increase')).toBeEnabled();

    for (let step = 0; step < 12; step += 1) {
      fireEvent.click(screen.getByTestId('question-font-decrease'));
    }
    expect(reader()).toHaveAttribute('data-question-font-size', '14');
    expect(reader().style.getPropertyValue('--lexi-question-fs')).toBe('14px');
    expect(screen.getByTestId('question-font-decrease')).toBeDisabled();
    expect(screen.getByTestId('question-font-increase')).toBeEnabled();
  });

  it('中译开关控制阅读区译文显示', async () => {
    await renderStage();
    expect(screen.queryByTestId('paragraph-translation')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('translation-toggle'));
    expect(screen.getByTestId('teach-reader')).toHaveAttribute('data-show-translation', 'true');
    expect(screen.getByTestId('translation-toggle')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByTestId('paragraph-translation')).toHaveLength(2);
    expect(screen.getAllByTestId('paragraph-translation')[0]).toHaveTextContent(
      '当学生每天练习时，他们会感到自信。',
    );

    fireEvent.click(screen.getByTestId('translation-toggle'));
    expect(screen.getByTestId('teach-reader')).toHaveAttribute('data-show-translation', 'false');
    expect(screen.queryByTestId('paragraph-translation')).not.toBeInTheDocument();
  });

  it('全屏按钮在 jsdom 中不崩溃，并在 API 可用时跟随状态', async () => {
    await renderStage();
    fireEvent.click(screen.getByTestId('dock-tab-tools'));
    const toggle = screen.getByTestId('fullscreen-toggle');
    expect(toggle).toHaveTextContent('全屏');

    expect(() => fireEvent.click(toggle)).not.toThrow();
    expect(toggle).toHaveTextContent('全屏');

    const root = document.documentElement as HTMLElement & {
      requestFullscreen?: () => Promise<void>;
    };
    const requestDesc = Object.getOwnPropertyDescriptor(root, 'requestFullscreen');
    const exitDesc = Object.getOwnPropertyDescriptor(document, 'exitFullscreen');
    const elementDesc = Object.getOwnPropertyDescriptor(document, 'fullscreenElement');
    let current: Element | null = null;
    const request = vi.fn(async () => {
      current = document.documentElement;
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    const exit = vi.fn(async () => {
      current = null;
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    Object.defineProperty(root, 'requestFullscreen', { configurable: true, value: request });
    Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exit });
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => current,
    });
    try {
      fireEvent.click(toggle);
      await waitFor(() => expect(toggle).toHaveTextContent('退出全屏'));
      expect(request).toHaveBeenCalledTimes(1);
      expect(toggle).toHaveAttribute('aria-pressed', 'true');

      fireEvent.click(toggle);
      await waitFor(() => expect(toggle).toHaveTextContent('全屏'));
      expect(exit).toHaveBeenCalledTimes(1);
      expect(toggle).toHaveAttribute('aria-pressed', 'false');
    } finally {
      restoreProperty(root, 'requestFullscreen', requestDesc);
      restoreProperty(document, 'exitFullscreen', exitDesc);
      restoreProperty(document, 'fullscreenElement', elementDesc);
    }
  });
});
