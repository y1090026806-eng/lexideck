/**
 * Prep-mode "重点词汇" persistence tests: real Dexie writes through the stage's
 * `saveMaterialEdit`, remount rehydration from IndexedDB, and honest storage
 * failure handling with retry.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StorageProvider } from '../../app/storage-context';
import { useAppStore } from '../../app/useAppStore';
import { registerCoreBlocks } from '../../blocks';
import type { ContextVocabItem, Material } from '../../core/schema';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import { TeachStagePage } from '../TeachStagePage';
import {
  MATERIAL_A,
  MATERIAL_B,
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
  vi.restoreAllMocks();
  cleanup();
  await disposeAdapters();
});

function openPrep(): void {
  fireEvent.click(screen.getByTestId('stage-mode-toggle'));
}

async function storedMaterial(adapter: DexieStorageAdapter): Promise<Material> {
  const stored = await adapter.getMaterial(MATERIAL_A);
  if (stored === undefined) throw new Error('MATERIAL_A missing from Dexie');
  return stored;
}

function storeMaterial(): Material | undefined {
  return useAppStore.getState().materials.find((item) => item.id === MATERIAL_A);
}

/** Rehydrate the store from Dexie only, then mount the stage again (no reseeding). */
async function remountStage(adapter: DexieStorageAdapter, materialId: string): Promise<void> {
  cleanup();
  resetTeachState();
  const classes = await adapter.listClasses();
  const materials = await adapter.listMaterials();
  useAppStore.getState().hydrate(classes, materials);
  useAppStore.getState().openMaterial(materialId);
  render(
    <StorageProvider storage={adapter}>
      <TeachStagePage />
    </StorageProvider>,
  );
  openPrep();
}

describe('备课态重点词汇（真实落库）', () => {
  it('保存时把整个 material 写入 Dexie：contextVocab 更新、其它字段不变、store 同步', async () => {
    const adapter = await renderStage();
    openPrep();
    fireEvent.click(screen.getByTestId('prep-tab-vocab'));

    fireEvent.change(screen.getByTestId('context-meaning-0'), {
      target: { value: '自信的；有把握的' },
    });
    fireEvent.change(screen.getByTestId('context-note-0'), {
      target: { value: '易与 confidence 混淆' },
    });
    fireEvent.click(screen.getByTestId('add-context-vocab'));
    fireEvent.change(screen.getByTestId('context-word-1'), { target: { value: 'Reliable' } });
    fireEvent.change(screen.getByTestId('context-meaning-1'), { target: { value: '可靠的' } });
    fireEvent.change(screen.getByTestId('context-phonetic-1'), {
      target: { value: '/rɪˈlaɪəbl/' },
    });
    fireEvent.change(screen.getByTestId('context-pos-1'), { target: { value: 'adj.' } });
    fireEvent.change(screen.getByTestId('context-note-1'), {
      target: { value: 'be reliable to do' },
    });
    fireEvent.click(screen.getByTestId('context-familiar-1'));

    // 保存前 Dexie 仍是旧数据。
    expect((await storedMaterial(adapter)).contextVocab).toEqual(TEACH_MATERIAL_A.contextVocab);

    fireEvent.click(screen.getByTestId('save-context-vocab'));
    expect(await screen.findByTestId('context-vocab-save-feedback')).toHaveTextContent(
      '已保存修改',
    );

    const expected: ContextVocabItem[] = [
      {
        word: 'confident',
        lemma: 'confident',
        phonetic: '/ˈkɒnfɪdənt/',
        pos: 'adj.',
        contextMeaning: '自信的；有把握的',
        note: '易与 confidence 混淆',
        isFamiliarWordNewMeaning: false,
      },
      {
        word: 'Reliable',
        lemma: 'reliable',
        phonetic: '/rɪˈlaɪəbl/',
        pos: 'adj.',
        contextMeaning: '可靠的',
        note: 'be reliable to do',
        isFamiliarWordNewMeaning: true,
      },
    ];
    const stored = await storedMaterial(adapter);
    expect(stored.contextVocab).toEqual(expected);
    expect(storeMaterial()?.contextVocab).toEqual(expected);
    expect(stored.updatedAt).toBeGreaterThan(TEACH_MATERIAL_A.updatedAt);
    // 其它字段原样保留。
    expect(stored.id).toBe(TEACH_MATERIAL_A.id);
    expect(stored.title).toBe(TEACH_MATERIAL_A.title);
    expect(stored.blocks).toEqual(TEACH_MATERIAL_A.blocks);
    expect(stored.schemaVersion).toBe(TEACH_MATERIAL_A.schemaVersion);
  });

  it('保存后清空 store 并从 Dexie 重挂载，重点词汇仍完整读回', async () => {
    const adapter = await renderStage({ materialId: MATERIAL_B });
    openPrep();
    fireEvent.click(screen.getByTestId('prep-tab-vocab'));

    fireEvent.click(screen.getByTestId('add-context-vocab'));
    // 首尾空格在保存时被裁剪，lemma 默认取小写单词。
    fireEvent.change(screen.getByTestId('context-word-0'), {
      target: { value: '  approach  ' },
    });
    fireEvent.change(screen.getByTestId('context-meaning-0'), {
      target: { value: '方法；途径' },
    });
    fireEvent.click(screen.getByTestId('save-context-vocab'));
    expect(await screen.findByTestId('context-vocab-save-feedback')).toHaveTextContent(
      '已保存修改',
    );
    const saved = await adapter.getMaterial(MATERIAL_B);
    expect(saved?.contextVocab).toEqual([
      {
        word: 'approach',
        lemma: 'approach',
        contextMeaning: '方法；途径',
        isFamiliarWordNewMeaning: false,
      },
    ]);

    await remountStage(adapter, MATERIAL_B);
    fireEvent.click(screen.getByTestId('prep-tab-vocab'));
    expect(screen.getByTestId('context-vocab-0')).toBeInTheDocument();
    expect(screen.queryByTestId('context-vocab-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('context-word-0')).toHaveValue('approach');
    expect(screen.getByTestId('context-lemma-0')).toHaveValue('approach');
    expect(screen.getByTestId('context-meaning-0')).toHaveValue('方法；途径');
    expect(screen.getByTestId('context-familiar-0')).not.toBeChecked();
    // 重挂载后仍是原资料，没有被重新播种覆盖。
    expect(useAppStore.getState().activeMaterialId).toBe(MATERIAL_B);
  });

  it('存储失败时保留草稿并显示错误；重试成功后真实落库', async () => {
    const adapter = await renderStage();
    openPrep();
    fireEvent.click(screen.getByTestId('prep-tab-vocab'));
    fireEvent.change(screen.getByTestId('context-meaning-0'), {
      target: { value: '自信的（修订）' },
    });

    const saveSpy = vi
      .spyOn(adapter, 'saveMaterial')
      .mockRejectedValueOnce(new Error('磁盘写入失败'));
    fireEvent.click(screen.getByTestId('save-context-vocab'));
    const error = await screen.findByTestId('context-vocab-save-error');
    expect(error).toHaveAttribute('role', 'alert');
    expect(error).toHaveTextContent('保存失败');
    expect(error).toHaveTextContent('磁盘写入失败');
    expect(screen.queryByTestId('context-vocab-save-feedback')).not.toBeInTheDocument();
    expect((await storedMaterial(adapter)).contextVocab[0]?.contextMeaning).toBe('自信的');
    expect(storeMaterial()?.contextVocab[0]?.contextMeaning).toBe('自信的');
    // 草稿不丢，可直接重试。
    expect(screen.getByTestId('context-meaning-0')).toHaveValue('自信的（修订）');
    expect(saveSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('save-context-vocab'));
    expect(await screen.findByTestId('context-vocab-save-feedback')).toHaveTextContent(
      '已保存修改',
    );
    expect((await storedMaterial(adapter)).contextVocab[0]?.contextMeaning).toBe('自信的（修订）');
    expect(storeMaterial()?.contextVocab[0]?.contextMeaning).toBe('自信的（修订）');
  });
});
