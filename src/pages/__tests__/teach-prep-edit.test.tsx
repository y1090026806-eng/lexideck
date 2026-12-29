/**
 * Prep-mode quick edit tests: real Dexie persistence, cancel, schema-invalid
 * drafts and the honest "no edit plugin" / no-block states.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { useAppStore } from '../../app/useAppStore';
import { registerCoreBlocks } from '../../blocks';
import { blockRegistry } from '../../core/registry';
import type { BlockEditProps, BlockPlugin } from '../../core/registry/block-plugin';
import {
  BLOCK_A1,
  MATERIAL_A,
  MATERIAL_PURE,
  Q1,
  TEACH_MATERIAL_A,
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
  blockRegistry.unregister('pure_reading');
  await disposeAdapters();
});

function PureReadingStubEdit({ block, onChange }: BlockEditProps<'pure_reading'>) {
  return (
    <button
      type="button"
      data-testid="stub-corrupt-title"
      onClick={() => onChange({ ...block, title: 123 as unknown as string })}
    >
      注入无效标题
    </button>
  );
}

const PURE_READING_STUB: BlockPlugin<'pure_reading'> = {
  type: 'pure_reading',
  displayName: '纯阅读（测试桩）',
  getStepTargets: () => [],
  TeachView: () => null,
  QuickEditView: PureReadingStubEdit,
  PrintView: () => null,
};

function openPrep(): void {
  fireEvent.click(screen.getByTestId('stage-mode-toggle'));
}

function materialTitle(): string | undefined {
  return useAppStore
    .getState()
    .materials.find((item) => item.id === MATERIAL_A)
    ?.blocks.find((block) => block.id === BLOCK_A1)?.title;
}

describe('备课态文字快校', () => {
  it('进入备课态后编辑当前块：保存真实写入 Dexie，store 与阅读区同步', async () => {
    const adapter = await renderStage();
    openPrep();

    expect(screen.getByTestId('teach-page')).toHaveAttribute('data-stage-mode', 'prep');
    expect(screen.getByTestId('prep-toolbar')).toHaveAttribute('data-block-id', BLOCK_A1);
    expect(screen.queryByTestId('stepper-capsule')).not.toBeInTheDocument();
    expect(screen.getByTestId('reading-teach')).toHaveAttribute('data-mode', 'prep');

    fireEvent.click(screen.getByTestId('edit-block-button'));
    expect(screen.getByTestId('block-edit-panel')).toBeInTheDocument();
    expect(screen.getByTestId('reading-edit')).toBeInTheDocument();

    const titleInput = screen.getByTestId('edit-title') as HTMLInputElement;
    expect(titleInput.value).toBe('阅读理解 A1');
    fireEvent.change(titleInput, { target: { value: '阅读理解 A1（修订）' } });
    fireEvent.change(screen.getByTestId(`edit-stem-${Q1}`), {
      target: { value: 'Why do students feel confident?' },
    });

    fireEvent.click(screen.getByTestId('save-block-edit'));
    await waitFor(() =>
      expect(screen.queryByTestId('block-edit-panel')).not.toBeInTheDocument(),
    );

    const stored = await adapter.getMaterial(MATERIAL_A);
    expect(stored).toBeDefined();
    expect(stored?.blocks[0]?.title).toBe('阅读理解 A1（修订）');
    expect(stored?.blocks[0]?.type).toBe('reading_mcq');
    if (stored?.blocks[0]?.type === 'reading_mcq') {
      expect(stored.blocks[0].questions[0]?.stem).toBe('Why do students feel confident?');
    }
    expect(stored?.updatedAt).toBeGreaterThan(TEACH_MATERIAL_A.updatedAt);
    expect(materialTitle()).toBe('阅读理解 A1（修订）');

    expect(screen.getByTestId('block-tab-b-a1')).toHaveTextContent('阅读理解 A1（修订）');
    expect(screen.getByTestId('reading-teach')).toHaveTextContent('阅读理解 A1（修订）');
    expect(screen.getByTestId(`stem-${Q1}`)).toHaveTextContent('Why do students feel confident?');
  });

  it('取消编辑不落盘，也不改动阅读区与 store', async () => {
    const adapter = await renderStage();
    openPrep();

    fireEvent.click(screen.getByTestId('edit-block-button'));
    fireEvent.change(screen.getByTestId('edit-title'), { target: { value: '临时标题' } });
    fireEvent.click(screen.getByTestId('cancel-block-edit'));

    expect(screen.queryByTestId('block-edit-panel')).not.toBeInTheDocument();
    expect(screen.getByTestId('block-tab-b-a1')).toHaveTextContent('阅读理解 A1');
    expect(materialTitle()).toBe('阅读理解 A1');
    const stored = await adapter.getMaterial(MATERIAL_A);
    expect(stored?.blocks[0]?.title).toBe('阅读理解 A1');

    fireEvent.click(screen.getByTestId('edit-block-button'));
    expect((screen.getByTestId('edit-title') as HTMLInputElement).value).toBe('阅读理解 A1');
  });

  it('草稿不合法时由 MaterialSchema 拦截：给出错误、保留面板、DB 不变', async () => {
    blockRegistry.register(PURE_READING_STUB);
    const adapter = await renderStage({ materialId: MATERIAL_PURE });
    openPrep();

    const before = await adapter.getMaterial(MATERIAL_PURE);
    expect(before?.blocks[0]?.type).toBe('pure_reading');

    fireEvent.click(screen.getByTestId('edit-block-button'));
    expect(screen.getByTestId('block-edit-panel')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('stub-corrupt-title'));
    fireEvent.click(screen.getByTestId('save-block-edit'));

    const error = await screen.findByTestId('block-edit-error');
    expect(error).toHaveTextContent('保存失败');
    expect(error).toHaveTextContent('title');
    expect(screen.getByTestId('block-edit-panel')).toBeInTheDocument();

    const after = await adapter.getMaterial(MATERIAL_PURE);
    expect(after).toEqual(before);
    expect(useAppStore.getState().materials.find((item) => item.id === MATERIAL_PURE)).toEqual(
      before,
    );
  });

  it('未注册题型在备课态禁用编辑并诚实提示，不渲染编辑入口', async () => {
    await renderStage({ materialId: MATERIAL_PURE });
    openPrep();

    expect(screen.getByTestId('prep-toolbar')).toHaveAttribute('data-block-id', 'b-pure');
    expect(screen.getByTestId('block-edit-unavailable')).toHaveTextContent('尚未注册编辑插件');
    expect(screen.queryByTestId('edit-block-button')).not.toBeInTheDocument();
  });

  it('切至备课态后翻页笔不再步进；切回上课态保持原聚焦', async () => {
    await renderStage();
    fireEvent.keyDown(window, { key: 'PageDown' });
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-phase', 'question');
    expect(screen.getByTestId(`reading-question-${Q1}`)).toHaveAttribute('data-active', 'true');

    openPrep();
    expect(screen.getByTestId('reading-teach')).toHaveAttribute('data-mode', 'prep');
    fireEvent.keyDown(window, { key: 'PageDown' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByTestId(`reading-question-${Q1}`)).toHaveAttribute('data-active', 'true');

    fireEvent.click(screen.getByTestId('stage-mode-toggle'));
    expect(screen.getByTestId('teach-page')).toHaveAttribute('data-stage-mode', 'teach');
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-phase', 'question');
    expect(screen.getByTestId(`reading-question-${Q1}`)).toHaveAttribute('data-active', 'true');

    fireEvent.keyDown(window, { key: 'PageDown' });
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-phase', 'question');
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-step-index', '1');
  });
});
