/**
 * E2E 06.2-A：讲评台满宽布局 + 双轨字号（真实 App + 真实 Dexie）。
 *
 * 覆盖任务书 A 项：满宽拓扑 class、题块标签单行滚动、备课台不再 `max-w-3xl`、
 * 双轨字号独立调节/边界 disabled/CSS 变量、备课往返保持、辅助 meta 不随字号放大。
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { material, MATERIAL_ID } from '../../blocks/__tests__/fixtures';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import { useAppStore } from '../useAppStore';
import {
  createE2EAdapter,
  paragraphOf,
  renderE2EApp,
  resetE2EState,
  teardownE2E,
  waitForLibrary,
  waitForTeach,
} from './e2e-harness';
import { E2E_CLASS_ID, openPrepMode, openPrepTab, seedE2EClass } from './e2e-062-harness';

const PASSAGE_CLASS = 'text-[length:var(--lexi-passage-fs,20px)]';
const QUESTION_CLASS = 'text-[length:var(--lexi-question-fs,18px)]';
const BLOCK_IDS = ['reading-block-1', 'gap-block-1', 'choice-block-1', 'fill-block-1'];

let adapter: DexieStorageAdapter | null = null;

async function openFourBlockTeach(): Promise<void> {
  const db = createE2EAdapter();
  adapter = db;
  await db.saveMaterial(material);
  await seedE2EClass(db);
  resetE2EState('/#/library');
  renderE2EApp(db);
  await waitForLibrary();
  fireEvent.click(screen.getByTestId(`start-teach-${MATERIAL_ID}`));
  await waitForTeach(MATERIAL_ID);
  expect(screen.getByTestId('teach-page')).toHaveAttribute('data-class-id', E2E_CLASS_ID);
}

function hasClass(element: Element, token: string): boolean {
  return element.classList.contains(token);
}

function fontValue(kind: 'passage' | 'question'): string {
  return screen.getByTestId(`${kind}-font-value`).textContent ?? '';
}

/** Click `testId` until the control reports disabled (bounded, real state-driven). */
function clickToBound(testId: string): HTMLElement {
  const control = screen.getByTestId(testId);
  for (let index = 0; index < 30 && !control.hasAttribute('disabled'); index += 1) {
    fireEvent.click(control);
  }
  return control;
}

beforeEach(() => {
  resetE2EState('/#/library');
});

afterEach(async () => {
  await teardownE2E(adapter);
  adapter = null;
});

describe('E2E 06.2-A 讲评台满宽与双轨字号', () => {
  it('讲评台全宽铺满、题块标签单行滚动，备课台四标签且不再 max-w-3xl', async () => {
    await openFourBlockTeach();

    const page = screen.getByTestId('teach-page');
    expect(page).toHaveAttribute('data-stage-mode', 'teach');
    expect(screen.queryByTestId('prep-toolbar')).toBeNull();

    const content = screen.getByTestId('teach-content');
    for (const token of ['w-full', 'max-w-none', 'px-3', 'lg:px-5', 'pb-24']) {
      expect(hasClass(content, token)).toBe(true);
    }
    expect(hasClass(content, 'max-w-5xl')).toBe(false);
    expect(hasClass(content, 'max-w-3xl')).toBe(false);

    // 上课态：题块目录收纳在底部主控坞抽屉中。
    expect(screen.getByTestId('teach-bottom-dock')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('dock-tab-blocks'));
    const dockBlockTabs = screen.getByTestId('block-tabs');
    for (const blockId of BLOCK_IDS) {
      const tab = screen.getByTestId(`block-tab-${blockId}`);
      expect(tab.closest('[data-testid="block-tabs"]')).toBe(dockBlockTabs);
    }
    expect(screen.getByTestId('block-tab-reading-block-1')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByTestId('dock-drawer-close'));

    // 备课态：工具条满宽、四个标签、默认编辑标签，且顶栏题块标签一行横排滚动。
    const toolbar = openPrepMode();
    expect(screen.queryByTestId('teach-bottom-dock')).toBeNull();
    const blockTabs = screen.getByTestId('block-tabs');
    for (const token of ['flex', 'overflow-x-auto', 'whitespace-nowrap']) {
      expect(hasClass(blockTabs, token)).toBe(true);
    }
    expect(hasClass(blockTabs, 'flex-wrap')).toBe(false);
    for (const blockId of BLOCK_IDS) {
      const tab = screen.getByTestId(`block-tab-${blockId}`);
      expect(hasClass(tab, 'shrink-0')).toBe(true);
      expect(tab.closest('[data-testid="block-tabs"]')).toBe(blockTabs);
    }
    expect(hasClass(toolbar, 'w-full')).toBe(true);
    expect(hasClass(toolbar, 'max-w-none')).toBe(true);
    expect(hasClass(toolbar, 'max-w-3xl')).toBe(false);
    expect(hasClass(toolbar, 'max-w-5xl')).toBe(false);
    expect(hasClass(content, 'max-w-3xl')).toBe(false);

    const tabIds = ['vocab', 'expressions', 'edit', 'accuracy'];
    for (const tabId of tabIds) {
      const tab = screen.getByTestId(`prep-tab-${tabId}`);
      expect(tab).toHaveAttribute('role', 'tab');
      expect(tab).toHaveAttribute('aria-controls', `prep-panel-${tabId}`);
    }
    expect(screen.getByTestId('prep-tab-edit')).toHaveAttribute('aria-selected', 'true');
    expect(within(openPrepTab('edit')).getByTestId('prep-edit-section')).toBeInTheDocument();
    expect(
      within(openPrepTab('vocab')).getByTestId('context-vocab-editor'),
    ).toBeInTheDocument();
    expect(
      within(openPrepTab('expressions')).getByTestId('block-extras-editor'),
    ).toBeInTheDocument();
    expect(within(openPrepTab('accuracy')).getByTestId('accuracy-section')).toBeInTheDocument();
  });

  it('双轨字号独立调节、边界禁用、CSS 变量落盘到 reader，辅助 meta 随统一缩放同步放大', async () => {
    await openFourBlockTeach();

    const reader = screen.getByTestId('teach-reader');
    expect(reader).toHaveAttribute('data-passage-font-size', '20');
    expect(reader).toHaveAttribute('data-question-font-size', '18');
    expect(reader.style.getPropertyValue('--lexi-passage-fs')).toBe('20px');
    expect(reader.style.getPropertyValue('--lexi-question-fs')).toBe('18px');
    expect(hasClass(paragraphOf('p-1'), PASSAGE_CLASS)).toBe(true);
    expect(hasClass(screen.getByTestId('stem-q-1'), QUESTION_CLASS)).toBe(true);

    // 只动原文：20 → 24，题目保持 18（上课态字号控件在侧边工具抽屉内）。
    fireEvent.click(screen.getByTestId('dock-tab-tools'));
    fireEvent.click(screen.getByTestId('passage-font-increase'));
    expect(fontValue('passage')).toBe('24px');
    expect(fontValue('question')).toBe('18px');
    expect(reader.style.getPropertyValue('--lexi-passage-fs')).toBe('24px');
    expect(reader.style.getPropertyValue('--lexi-question-fs')).toBe('18px');
    expect(useAppStore.getState().passageFontSize).toBe(24);
    expect(useAppStore.getState().questionFontSize).toBe(18);

    // 只动题目：18 → 14，原文保持 24。
    fireEvent.click(screen.getByTestId('question-font-decrease'));
    expect(fontValue('question')).toBe('14px');
    expect(fontValue('passage')).toBe('24px');
    expect(reader.style.getPropertyValue('--lexi-question-fs')).toBe('14px');
    expect(useAppStore.getState().questionFontSize).toBe(14);
    expect(useAppStore.getState().passageFontSize).toBe(24);

    // 辅助 meta（知识点标签、定位、答案开关、题数）不再固定字号：它们位于
    // `.lexi-scaled` 阅读区内，由 `--lexi-scale` 统一缩放（CSS 契约见 index.css）。
    expect(reader).toHaveClass('lexi-scaled');
    expect(reader.style.getPropertyValue('--lexi-scale')).toBe('0.78');
    const count = screen.getByText(/共 4 \/ 4 题/);
    for (const meta of [
      screen.getByTestId('knowledge-tag-q-1'),
      screen.getByTestId('locate-q-1'),
      screen.getByTestId('answer-toggle-q-1'),
      count,
    ]) {
      expect(meta.className).toContain('text-xs');
      expect(meta.closest('.lexi-scaled')).toBe(reader);
    }

    // 原文上界 48：达到后增大按钮 disabled，再点不越界。
    const passageUp = clickToBound('passage-font-increase');
    expect(passageUp).toBeDisabled();
    expect(fontValue('passage')).toBe('48px');
    fireEvent.click(passageUp);
    expect(fontValue('passage')).toBe('48px');
    expect(useAppStore.getState().passageFontSize).toBe(48);

    // 原文下界 16。
    const passageDown = clickToBound('passage-font-decrease');
    expect(passageDown).toBeDisabled();
    expect(fontValue('passage')).toBe('16px');
    fireEvent.click(passageDown);
    expect(fontValue('passage')).toBe('16px');
    expect(useAppStore.getState().passageFontSize).toBe(16);

    // 题目下界 14。
    const questionDown = clickToBound('question-font-decrease');
    expect(questionDown).toBeDisabled();
    expect(fontValue('question')).toBe('14px');
    fireEvent.click(questionDown);
    expect(fontValue('question')).toBe('14px');
    expect(useAppStore.getState().questionFontSize).toBe(14);

    // 题目上界 40。
    const questionUp = clickToBound('question-font-increase');
    expect(questionUp).toBeDisabled();
    expect(fontValue('question')).toBe('40px');
    fireEvent.click(questionUp);
    expect(fontValue('question')).toBe('40px');
    expect(useAppStore.getState().questionFontSize).toBe(40);

    // 取一组非默认字号，验证进备课再回上课仍保持。
    fireEvent.click(screen.getByTestId('passage-font-increase'));
    fireEvent.click(screen.getByTestId('question-font-decrease'));
    expect(fontValue('passage')).toBe('20px');
    expect(fontValue('question')).toBe('36px');

    openPrepMode();
    expect(screen.getByTestId('teach-reader').style.getPropertyValue('--lexi-passage-fs')).toBe(
      '20px',
    );
    expect(screen.getByTestId('teach-reader').style.getPropertyValue('--lexi-question-fs')).toBe(
      '36px',
    );

    fireEvent.click(screen.getByTestId('stage-mode-toggle'));
    expect(screen.getByTestId('teach-page')).toHaveAttribute('data-stage-mode', 'teach');
    fireEvent.click(screen.getByTestId('dock-tab-tools'));
    const readerAfter = screen.getByTestId('teach-reader');
    expect(readerAfter).toHaveAttribute('data-passage-font-size', '20');
    expect(readerAfter).toHaveAttribute('data-question-font-size', '36');
    expect(readerAfter.style.getPropertyValue('--lexi-passage-fs')).toBe('20px');
    expect(readerAfter.style.getPropertyValue('--lexi-question-fs')).toBe('36px');
    expect(useAppStore.getState().passageFontSize).toBe(20);
    expect(useAppStore.getState().questionFontSize).toBe(36);
  });
});
