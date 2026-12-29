/**
 * TeachSideDock & mode-separation tests: slim top bar + waist-height side dock
 * in teach mode, full two-row top bar in prep mode, left/right flip, collapse
 * to ear tab, block directory drawer, grouped tools drawer, backdrop dismiss,
 * and annotation/whiteboard mutual exclusion.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { useAppStore } from '../../../app/useAppStore';
import { registerCoreBlocks } from '../../../blocks';
import {
  BLOCK_A1,
  BLOCK_A2,
  disposeAdapters,
  renderStage,
  resetTeachState,
} from './teach-fixtures';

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

describe('TeachSideDock 上课态/备课态 UI 分离', () => {
  it('上课态挂载极简单行顶栏与侧边悬浮栏，备课态切回完整两行顶栏并卸载侧边栏', async () => {
    await renderStage();

    const topbar = screen.getByTestId('teach-topbar');
    expect(topbar).toHaveAttribute('data-stage-mode', 'teach');
    expect(within(topbar).queryByTestId('block-tabs')).toBeNull();
    expect(screen.getByTestId('teach-active-block-label')).toHaveTextContent('阅读理解 A1');
    expect(screen.getByTestId('teach-side-dock')).toHaveAttribute('data-dock-side', 'right');

    fireEvent.click(screen.getByTestId('stage-mode-toggle'));
    expect(screen.getByTestId('teach-topbar')).toHaveAttribute('data-stage-mode', 'prep');
    expect(screen.queryByTestId('teach-side-dock')).toBeNull();
    const prepTabs = within(screen.getByTestId('teach-topbar')).getByTestId('block-tabs');
    expect(prepTabs.className).toContain('overflow-x-auto');
    expect(prepTabs.className).toContain('whitespace-nowrap');
  });

  it('支持一键左右换边并同步到 store', async () => {
    await renderStage();
    const dock = screen.getByTestId('teach-side-dock');
    expect(dock).toHaveAttribute('data-dock-side', 'right');
    expect(useAppStore.getState().teachDockSide).toBe('right');

    fireEvent.click(screen.getByTestId('dock-flip-side'));
    expect(screen.getByTestId('teach-side-dock')).toHaveAttribute('data-dock-side', 'left');
    expect(useAppStore.getState().teachDockSide).toBe('left');

    fireEvent.click(screen.getByTestId('dock-flip-side'));
    expect(screen.getByTestId('teach-side-dock')).toHaveAttribute('data-dock-side', 'right');
    expect(useAppStore.getState().teachDockSide).toBe('right');
  });

  it('支持收起为贴边耳标并重新展开', async () => {
    await renderStage();
    expect(screen.getByTestId('teach-side-dock')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('dock-collapse'));
    expect(screen.queryByTestId('teach-side-dock')).toBeNull();
    const ear = screen.getByTestId('dock-expand');
    expect(ear).toHaveAttribute('data-dock-side', 'right');

    fireEvent.click(ear);
    expect(screen.queryByTestId('dock-expand')).toBeNull();
    expect(screen.getByTestId('teach-side-dock')).toBeInTheDocument();
  });

  it('题块目录抽屉以网格展示，切换题块后自动收起并更新顶栏徽标', async () => {
    await renderStage();
    fireEvent.click(screen.getByTestId('dock-tab-blocks'));

    const drawer = screen.getByTestId('dock-blocks-drawer');
    const tabs = within(drawer).getByTestId('block-tabs');
    expect(tabs.className).toContain('grid');
    expect(screen.getByTestId(`block-tab-${BLOCK_A1}`)).toHaveAttribute('data-active', 'true');

    fireEvent.click(screen.getByTestId(`block-tab-${BLOCK_A2}`));
    expect(screen.queryByTestId('dock-blocks-drawer')).toBeNull();
    expect(screen.getByTestId('teach-active-block-label')).toHaveTextContent('阅读理解 A2');
  });

  it('工具抽屉支持点击遮罩关闭，且可从抽屉切至备课态', async () => {
    await renderStage();
    fireEvent.click(screen.getByTestId('dock-tab-tools'));
    expect(screen.getByTestId('dock-tools-drawer')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('dock-backdrop'));
    expect(screen.queryByTestId('dock-tools-drawer')).toBeNull();

    fireEvent.click(screen.getByTestId('dock-tab-tools'));
    fireEvent.click(screen.getByTestId('dock-prep-mode'));
    expect(screen.getByTestId('teach-page')).toHaveAttribute('data-stage-mode', 'prep');
    expect(screen.queryByTestId('teach-side-dock')).toBeNull();
  });

  it('侧边栏可直接开关批注并展示腰部样式面板，且与板书互斥', async () => {
    await renderStage();

    fireEvent.click(screen.getByTestId('annotation-toggle'));
    expect(screen.getByTestId('annotation-toggle')).toHaveAttribute('aria-pressed', 'true');
    const controls = screen.getByTestId('annotation-controls');
    expect(within(controls).getByTestId('annotation-style-highlight')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('whiteboard-toggle'));
    expect(screen.getByTestId('whiteboard-canvas')).toBeInTheDocument();
    expect(screen.queryByTestId('annotation-controls')).toBeNull();
    expect(screen.getByTestId('annotation-toggle')).toHaveAttribute('aria-pressed', 'false');
  });
});
