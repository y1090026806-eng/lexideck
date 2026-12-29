/**
 * TeachBottomDock & mode-separation tests: slim top bar + unified bottom dock
 * in teach mode, full two-row top bar in prep mode, dual-entry block switcher
 * (topbar pill + bottom dock button), unified column view controls, direct
 * question navigation with on-demand locate/answer, backdrop dismiss, no
 * duplicate controls, and whiteboard drawer handling.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { registerCoreBlocks } from '../../../blocks';
import {
  BLOCK_A1,
  BLOCK_A2,
  MATERIAL_PURE,
  Q1,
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

describe('TeachBottomDock 天地两栏与模式分离', () => {
  it('上课态挂载极简单行顶栏与底部主控坞，备课态切回完整两行顶栏并卸载主控坞', async () => {
    await renderStage();

    const topbar = screen.getByTestId('teach-topbar');
    expect(topbar).toHaveAttribute('data-stage-mode', 'teach');
    expect(within(topbar).queryByTestId('block-tabs')).toBeNull();
    expect(screen.getByTestId('teach-active-block-label')).toHaveTextContent('阅读理解 A1');
    expect(screen.getByTestId('teach-bottom-dock')).toBeInTheDocument();
    expect(screen.queryByTestId('teach-side-dock')).toBeNull();

    fireEvent.click(screen.getByTestId('stage-mode-toggle'));
    expect(screen.getByTestId('teach-topbar')).toHaveAttribute('data-stage-mode', 'prep');
    expect(screen.queryByTestId('teach-bottom-dock')).toBeNull();
    const prepTabs = within(screen.getByTestId('teach-topbar')).getByTestId('block-tabs');
    expect(prepTabs.className).toContain('overflow-x-auto');
    expect(prepTabs.className).toContain('whitespace-nowrap');
  });

  it('顶栏题块胶囊与底部题块按钮均可打开题块目录，切换后自动收起并更新徽标', async () => {
    await renderStage();

    fireEvent.click(screen.getByTestId('teach-active-block-label'));
    const drawer = screen.getByTestId('dock-blocks-drawer');
    const tabs = within(drawer).getByTestId('block-tabs');
    expect(tabs.className).toContain('grid');
    expect(screen.getByTestId(`block-tab-${BLOCK_A1}`)).toHaveAttribute('data-active', 'true');

    fireEvent.click(screen.getByTestId(`block-tab-${BLOCK_A2}`));
    expect(screen.queryByTestId('dock-blocks-drawer')).toBeNull();
    expect(screen.getByTestId('teach-active-block-label')).toHaveTextContent('阅读理解 A2');

    fireEvent.click(screen.getByTestId('dock-tab-blocks'));
    expect(screen.getByTestId('dock-blocks-drawer')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId(`block-tab-${BLOCK_A1}`));
    expect(screen.getByTestId('teach-active-block-label')).toHaveTextContent('阅读理解 A1');
  });

  it('双栏题型在底部统一提供 双栏/只看原文/只看题目，定位依据在只看题目下自动切回双栏', async () => {
    await renderStage();
    const dock = screen.getByTestId('teach-bottom-dock');
    const reading = screen.getByTestId('reading-teach');
    expect(within(dock).getByTestId('view-both')).toHaveAttribute('aria-pressed', 'true');
    expect(within(reading).queryByTestId('view-both')).toBeNull();

    fireEvent.click(within(dock).getByTestId('view-questions'));
    expect(reading).toHaveAttribute('data-view', 'questions');
    expect(screen.queryByTestId('reading-passage')).toBeNull();
    expect(screen.getByTestId('reading-questions')).toBeInTheDocument();

    fireEvent.click(within(dock).getByTestId('stepper-locate'));
    expect(reading).toHaveAttribute('data-view', 'both');
    expect(screen.getByTestId('reading-passage')).toBeInTheDocument();
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-phase', 'evidence');
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-active-question-id', Q1);
  });

  it('纯阅读等单栏题型不显示底部视图切换器', async () => {
    await renderStage({ materialId: MATERIAL_PURE });
    const dock = screen.getByTestId('teach-bottom-dock');
    expect(within(dock).queryByTestId('view-both')).toBeNull();
    expect(within(dock).queryByTestId('view-passage')).toBeNull();
    expect(within(dock).queryByTestId('view-questions')).toBeNull();
  });

  it('更多设置抽屉零重复入口，支持点击遮罩关闭', async () => {
    await renderStage();
    fireEvent.click(screen.getByTestId('dock-tab-tools'));
    const drawer = screen.getByTestId('dock-tools-drawer');
    expect(within(drawer).getByTestId('only-difficult-toggle')).toBeInTheDocument();
    expect(within(drawer).getByTestId('big-screen-font-toggle')).toBeInTheDocument();
    expect(within(drawer).getByTestId('review-handout-open')).toBeInTheDocument();
    expect(within(drawer).getByTestId('fullscreen-toggle')).toBeInTheDocument();
    expect(within(drawer).queryByTestId('dock-prep-mode')).toBeNull();
    expect(within(drawer).queryByTestId('dock-back')).toBeNull();
    expect(within(drawer).queryByTestId('dock-class-select')).toBeNull();

    fireEvent.click(screen.getByTestId('dock-backdrop'));
    expect(screen.queryByTestId('dock-tools-drawer')).toBeNull();
  });

  it('不再渲染批注入口，且开启板书时会自动收起已打开的抽屉', async () => {
    await renderStage();

    expect(screen.queryByTestId('annotation-toggle')).toBeNull();
    expect(screen.queryByTestId('annotation-controls')).toBeNull();

    fireEvent.click(screen.getByTestId('dock-tab-tools'));
    expect(screen.getByTestId('dock-tools-drawer')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('whiteboard-toggle'));
    expect(screen.getByTestId('whiteboard-canvas')).toBeInTheDocument();
    expect(screen.queryByTestId('dock-tools-drawer')).toBeNull();
    expect(screen.getByTestId('whiteboard-toggle')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByTestId('whiteboard-toggle'));
    expect(screen.queryByTestId('whiteboard-canvas')).toBeNull();
    expect(screen.getByTestId('whiteboard-toggle')).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByTestId('stage-mode-toggle'));
    expect(screen.queryByTestId('annotation-toggle')).toBeNull();
    expect(screen.queryByTestId('annotation-controls')).toBeNull();
  });
});
