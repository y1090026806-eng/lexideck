import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useAppStore } from '../../../app/useAppStore';
import { registerCoreBlocks } from '../../../blocks';
import { blockRegistry } from '../../../core/registry';
import { MaterialSchema } from '../../../core/schema';
import { AI_JSON, AI_LISTENING_JSON } from './fixtures';
import {
  disposeAdapters,
  materialTitleInput,
  renderWorkbench,
  renderWorkbenchWithRouteHost,
  resetStore,
  submitAiRaw,
} from './harness';

async function openAiDraft(json: string = AI_JSON): Promise<void> {
  submitAiRaw(json);
  await waitFor(() => {
    expect(screen.getByTestId('quick-edit')).toBeTruthy();
  });
}

function warningTexts(): string[] {
  return screen.getAllByTestId(/^warning-\d+$/).map((node) => node.textContent ?? '');
}

function activeMaterialId(): string {
  const id = useAppStore.getState().activeMaterialId;
  if (id === null) {
    throw new Error('activeMaterialId should be set after opening a material');
  }
  return id;
}

beforeEach(() => {
  resetStore('ai');
});

afterEach(async () => {
  cleanup();
  resetStore('ai');
  await disposeAdapters();
});

describe('IngestWorkbench × 1 分钟快校台', () => {
  it('AI 草稿：展示 warnings，修订标题/标签/语境义后保存并开始讲评', async () => {
    const { storedMaterial } = renderWorkbench('ai');
    await openAiDraft();

    expect(warningTexts()).toHaveLength(2);
    expect(warningTexts().join('\n')).toContain('evidenceAnchorId "missing-anchor"');
    expect(warningTexts().join('\n')).toContain('七选五第 1 题（g1）的答案 "D" 不在选项 label 中');

    fireEvent.change(materialTitleInput(), { target: { value: '高三一模阅读与七选五（修订）' } });
    fireEvent.change(screen.getByTestId('material-tags'), { target: { value: '一模，阅读、七选五' } });
    expect(within(screen.getByTestId('material-tags-preview')).getByText('七选五')).toBeTruthy();
    fireEvent.change(screen.getByTestId('context-meaning-0'), {
      target: { value: '自信的；有把握的' },
    });

    fireEvent.click(screen.getByTestId('save-and-teach'));

    await waitFor(() => {
      expect(useAppStore.getState().route).toBe('teach');
    });
    const id = activeMaterialId();
    const stored = await storedMaterial(id);
    if (stored === undefined) {
      throw new Error('material should be persisted by save-and-teach');
    }
    expect(() => MaterialSchema.parse(stored)).not.toThrow();
    expect(stored.title).toBe('高三一模阅读与七选五（修订）');
    expect(stored.tags).toEqual(['一模', '阅读', '七选五']);
    expect(stored.contextVocab.map((item) => item.word)).toEqual(['confident', 'take on']);
    expect(stored.contextVocab[0]?.contextMeaning).toBe('自信的；有把握的');
    expect(stored.contextVocab[0]?.phonetic).toBe('/ˈkɒnfɪdənt/');
    expect(stored.blocks.map((block) => block.type)).toEqual(['reading_mcq', 'gap_matching']);
    expect(stored.updatedAt).toBeGreaterThan(stored.createdAt);

    const state = useAppStore.getState();
    expect(state.materials.find((material) => material.id === id)?.title).toBe(
      '高三一模阅读与七选五（修订）',
    );
    expect(state.activeBlockId).toBe(stored.blocks[0]?.id);
    expect(state.stageMode).toBe('teach');
    expect(screen.queryByTestId('quick-edit')).toBeNull();
  });

  it('保存前校验：空标题与空语境义被拦截，补齐后保存成功', async () => {
    const { storedMaterials } = renderWorkbench('ai');
    await openAiDraft();

    fireEvent.change(materialTitleInput(), { target: { value: '   ' } });
    fireEvent.click(screen.getByTestId('save-only'));
    await waitFor(() => {
      expect(screen.getByTestId('save-error').textContent).toContain('请填写材料标题');
    });
    await expect(storedMaterials()).resolves.toEqual([]);
    expect(screen.getByTestId('quick-edit')).toBeTruthy();

    fireEvent.change(materialTitleInput(), { target: { value: '补回标题' } });
    fireEvent.change(screen.getByTestId('context-meaning-0'), { target: { value: '' } });
    expect(screen.getByTestId('context-vocab-error-0').textContent).toContain('语境释义不能为空');
    fireEvent.click(screen.getByTestId('save-and-teach'));
    await waitFor(() => {
      expect(screen.getByTestId('save-error').textContent).toContain('语境释义不能为空');
    });
    expect(screen.getByTestId('save-error-item-0').textContent).toContain('confident');
    await expect(storedMaterials()).resolves.toEqual([]);
    expect(useAppStore.getState().route).toBe('ingest');

    fireEvent.change(screen.getByTestId('context-meaning-0'), { target: { value: '自信的' } });
    fireEvent.click(screen.getByTestId('save-and-teach'));
    await waitFor(() => {
      expect(useAppStore.getState().route).toBe('teach');
    });
    const [stored] = await storedMaterials();
    expect(stored?.title).toBe('补回标题');
  });

  it('语境词汇：删除词条、新增空词被拦截、补齐新词后保存', async () => {
    const { storedMaterial, storedMaterials } = renderWorkbench('ai');
    await openAiDraft();

    fireEvent.click(screen.getByTestId('remove-context-vocab-1'));
    expect(screen.queryByTestId('context-vocab-1')).toBeNull();
    expect(screen.getByTestId('context-vocab-0')).toBeTruthy();

    fireEvent.click(screen.getByTestId('add-context-vocab'));
    expect(screen.getByTestId('context-vocab-1')).toBeTruthy();
    expect(screen.getByTestId('context-vocab-error-1').textContent).toContain('单词不能为空');
    fireEvent.click(screen.getByTestId('save-only'));
    await waitFor(() => {
      expect(screen.getByTestId('save-error').textContent).toContain('第 2 个词条的单词不能为空');
    });
    await expect(storedMaterials()).resolves.toEqual([]);

    fireEvent.change(screen.getByTestId('context-word-1'), { target: { value: 'reflect' } });
    fireEvent.change(screen.getByTestId('context-meaning-1'), {
      target: { value: '反映；体现' },
    });
    fireEvent.click(screen.getByTestId('save-and-teach'));

    await waitFor(() => {
      expect(useAppStore.getState().route).toBe('teach');
    });
    const stored = await storedMaterial(activeMaterialId());
    if (stored === undefined) {
      throw new Error('material should be persisted by save-and-teach');
    }
    expect(stored.contextVocab.map((item) => item.word)).toEqual(['confident', 'reflect']);
    expect(stored.contextVocab[1]).toMatchObject({
      lemma: 'reflect',
      contextMeaning: '反映；体现',
      isFamiliarWordNewMeaning: false,
    });
    expect(stored.contextVocab[1]?.phonetic).toBeUndefined();
  });

  it('未注册题型：诚实只读占位，保存后积木原样保留', async () => {
    const { storedMaterial, storedMaterials } = renderWorkbench('ai');
    const unregistered = blockRegistry.unregister('listening_sync');
    try {
      await openAiDraft(AI_LISTENING_JSON);

      const notice = screen.getByTestId('unregistered-block-listening_sync');
      expect(notice.textContent).toContain('尚未注册');
      expect(notice.textContent).toContain('listening_sync');
      expect(screen.getByTestId('block-slot-0')).toBeTruthy();
      expect(screen.queryByTestId('reading-edit')).toBeNull();
      expect(screen.queryByTestId('gap-edit')).toBeNull();

      fireEvent.click(screen.getByTestId('save-and-teach'));

      await waitFor(() => {
        expect(useAppStore.getState().route).toBe('teach');
      });
      const stored = await storedMaterial(activeMaterialId());
      if (stored === undefined) {
        throw new Error('material should be persisted by save-and-teach');
      }
      expect(stored.blocks).toHaveLength(1);
      const block = stored.blocks[0];
      if (block?.type !== 'listening_sync') {
        throw new Error('listening_sync block should be preserved untouched');
      }
      expect(block.id).toBe('blk-listen');
      expect(block.title).toBe('听力细节捕捉');
      expect(block.segments).toEqual([]);
      await expect(storedMaterials()).resolves.toHaveLength(1);
    } finally {
      if (unregistered) {
        registerCoreBlocks();
      }
    }
  });

  it('插件动态渲染：临时注销 reading_mcq 显示只读占位，恢复注册后重新渲染', async () => {
    registerCoreBlocks();
    expect(blockRegistry.has('reading_mcq')).toBe(true);
    const { storedMaterials } = renderWorkbench('ai');
    let unregistered = false;
    try {
      unregistered = blockRegistry.unregister('reading_mcq');
      expect(unregistered).toBe(true);

      await openAiDraft();
      expect(screen.getByTestId('unregistered-block-reading_mcq')).toBeTruthy();
      expect(screen.queryByTestId('reading-edit')).toBeNull();
      expect(screen.getByTestId('gap-edit')).toBeTruthy();
    } finally {
      if (unregistered) {
        registerCoreBlocks();
      }
    }
    expect(blockRegistry.has('reading_mcq')).toBe(true);

    fireEvent.change(materialTitleInput(), { target: { value: '恢复注册后的标题' } });
    expect(screen.getByTestId('reading-edit')).toBeTruthy();
    expect(screen.queryByTestId('unregistered-block-reading_mcq')).toBeNull();
    await expect(storedMaterials()).resolves.toEqual([]);
  });

  it('取消不落库并返回资料库', async () => {
    const { storedMaterials } = renderWorkbenchWithRouteHost('ai');
    await openAiDraft();
    fireEvent.change(materialTitleInput(), { target: { value: '未保存的标题' } });

    fireEvent.click(screen.getByTestId('quick-cancel'));

    expect(useAppStore.getState().route).toBe('library');
    expect(window.location.hash).toBe('#/library');
    expect(screen.getByTestId('route-library-sentinel')).toBeTruthy();
    expect(screen.queryByTestId('quick-edit')).toBeNull();
    await expect(storedMaterials()).resolves.toEqual([]);
  });

  it('仅保存到资料库：落库成功并返回资料库', async () => {
    const { storedMaterials } = renderWorkbenchWithRouteHost('ai');
    await openAiDraft();

    fireEvent.click(screen.getByTestId('save-only'));

    await waitFor(() => {
      expect(useAppStore.getState().route).toBe('library');
    });
    expect(window.location.hash).toBe('#/library');
    expect(screen.getByTestId('route-library-sentinel')).toBeTruthy();
    expect(screen.queryByTestId('quick-edit')).toBeNull();
    const stored = await storedMaterials();
    expect(stored).toHaveLength(1);
    expect(stored[0]?.title).toBe('高三一模阅读与七选五');
  });
});
