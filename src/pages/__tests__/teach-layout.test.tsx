/**
 * Task 06.2 teaching-stage layout + context-vocab highlight tests: full-width
 * classroom layout, two-row compact top bar with scrollable block tabs, and
 * the "重点标记" toggle that controls context-vocab underlines in passages.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { useAppStore } from '../../app/useAppStore';
import { registerCoreBlocks } from '../../blocks';
import {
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

describe('Task 06.2 讲评台大屏布局', () => {
  it('正文区取消窄居中限制并全宽铺满，底部保留悬浮胶囊空间', async () => {
    await renderStage();

    const content = screen.getByTestId('teach-content');
    expect(content.className).toContain('w-full');
    expect(content.className).toContain('max-w-none');
    expect(content.className).toContain('px-3');
    expect(content.className).toContain('lg:px-5');
    expect(content.className).toContain('pb-24');
    expect(content.className).not.toContain('max-w-5xl');

    const reader = screen.getByTestId('teach-reader');
    expect(reader.className).toContain('w-full');
    expect(reader.className).toContain('max-w-none');
    expect(reader.className).not.toContain('max-w-3xl');
  });

  it('上课态顶栏瘦身为单行状态条，侧边栏提供网格题块目录；备课态恢复紧凑两行横滚', async () => {
    await renderStage();

    const topbar = screen.getByTestId('teach-topbar');
    expect(topbar.className).toContain('sticky');
    expect(topbar.className).toContain('px-3');
    expect(topbar.className).toContain('py-1.5');
    expect(topbar).toHaveAttribute('data-stage-mode', 'teach');
    expect(screen.getByTestId('teach-bottom-dock')).toBeInTheDocument();
    expect(screen.queryByTestId('block-tabs')).toBeNull();

    // 上课态题块目录在主控坞抽屉内以触控网格展示。
    fireEvent.click(screen.getByTestId('dock-tab-blocks'));
    const dockTabs = screen.getByTestId('block-tabs');
    expect(dockTabs.className).toContain('grid');
    expect(screen.getByTestId('block-tab-b-a1')).toHaveAttribute('data-active', 'true');
    fireEvent.click(screen.getByTestId('dock-drawer-close'));

    // 切至备课态：顶栏恢复两行紧凑结构与单行横向滚动题块标签。
    fireEvent.click(screen.getByTestId('stage-mode-toggle'));
    expect(screen.getByTestId('teach-topbar')).toHaveAttribute('data-stage-mode', 'prep');
    expect(screen.queryByTestId('teach-bottom-dock')).toBeNull();

    const tabs = screen.getByTestId('block-tabs');
    expect(tabs.className).toContain('overflow-x-auto');
    expect(tabs.className).toContain('whitespace-nowrap');
    expect(tabs.className).not.toContain('flex-wrap');
    expect(tabs.parentElement).toBe(screen.getByTestId('teach-topbar'));

    const firstTab = screen.getByTestId('block-tab-b-a1');
    expect(firstTab.className).toContain('shrink-0');
  });
});

describe('Task 06.2 重点词原文标记开关', () => {
  it('默认高亮 contextVocab 命中词，切换顶部「重点标记」后取消并恢复', async () => {
    await renderStage();

    const findConfident = (): HTMLElement | undefined =>
      screen
        .getAllByTestId('word-token')
        .find((token) => token.textContent === 'confident');

    const highlighted = findConfident();
    expect(highlighted).toBeDefined();
    expect(highlighted).toHaveAttribute('data-context-vocab', 'true');
    expect(highlighted?.className).toContain('underline');

    fireEvent.click(screen.getByTestId('dock-tab-tools'));
    const toggle = screen.getByTestId('vocab-marks-toggle');
    expect(toggle).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(useAppStore.getState().showContextVocabMarks).toBe(false);
    expect(findConfident()).not.toHaveAttribute('data-context-vocab');
    expect(findConfident()?.className).not.toContain('underline');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(findConfident()).toHaveAttribute('data-context-vocab', 'true');
  });
});
