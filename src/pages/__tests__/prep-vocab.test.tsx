/**
 * Prep-mode "重点词汇" editor tests: default tab, contextVocab round-trip,
 * front-end validation and tab-switch draft retention. Real Dexie persistence
 * and remount rehydration live in `prep-vocab-persist.test.tsx`.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { useAppStore } from '../../app/useAppStore';
import { registerCoreBlocks } from '../../blocks';
import type { Material } from '../../core/schema';
import {
  BLOCK_A1,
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
  cleanup();
  await disposeAdapters();
});

function openPrep(): void {
  fireEvent.click(screen.getByTestId('stage-mode-toggle'));
}

function storeMaterial(): Material | undefined {
  return useAppStore.getState().materials.find((item) => item.id === MATERIAL_A);
}

describe('备课态重点词汇（编辑器）', () => {
  it('默认停留在正文与题目编辑标签；切到重点词汇可增改删并同步 store', async () => {
    await renderStage();
    openPrep();

    // 默认标签 = 正文与题目编辑，旧版快校入口仍立即可用。
    expect(screen.getByTestId('prep-tab-edit')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('prep-panel-edit')).toBeInTheDocument();
    expect(screen.getByTestId('edit-block-button')).toBeInTheDocument();
    expect(screen.queryByTestId('context-vocab-editor')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('prep-tab-vocab'));
    expect(screen.getByTestId('prep-tab-vocab')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('prep-panel-vocab')).toBeInTheDocument();
    expect(screen.queryByTestId('prep-edit-section')).not.toBeInTheDocument();

    // 现有词条回填。
    expect(screen.getByTestId('context-vocab-0')).toBeInTheDocument();
    expect(screen.getByTestId('context-word-0')).toHaveValue('confident');
    expect(screen.getByTestId('context-lemma-0')).toHaveValue('confident');
    expect(screen.getByTestId('context-phonetic-0')).toHaveValue('/ˈkɒnfɪdənt/');
    expect(screen.getByTestId('context-pos-0')).toHaveValue('adj.');
    expect(screen.getByTestId('context-meaning-0')).toHaveValue('自信的');
    expect(screen.getByTestId('context-note-0')).toHaveValue('');
    expect(screen.getByTestId('context-familiar-0')).not.toBeChecked();

    // 改：语境义 + 备注。
    fireEvent.change(screen.getByTestId('context-meaning-0'), {
      target: { value: '自信的；有把握的' },
    });
    fireEvent.change(screen.getByTestId('context-note-0'), {
      target: { value: '易与 confidence 混淆' },
    });

    // 增：第二行；改 word 时 lemma 自动跟随小写。
    fireEvent.click(screen.getByTestId('add-context-vocab'));
    expect(screen.getByTestId('context-vocab-1')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('context-word-1'), { target: { value: 'Reliable' } });
    expect(screen.getByTestId('context-lemma-1')).toHaveValue('reliable');
    fireEvent.change(screen.getByTestId('context-meaning-1'), { target: { value: '可靠的' } });
    fireEvent.change(screen.getByTestId('context-phonetic-1'), {
      target: { value: '/rɪˈlaɪəbl/' },
    });
    fireEvent.change(screen.getByTestId('context-pos-1'), { target: { value: 'adj.' } });
    fireEvent.change(screen.getByTestId('context-note-1'), {
      target: { value: 'be reliable to do' },
    });
    fireEvent.click(screen.getByTestId('context-familiar-1'));

    // 删：第三行新增后删除。
    fireEvent.click(screen.getByTestId('add-context-vocab'));
    expect(screen.getByTestId('context-vocab-2')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('remove-context-vocab-2'));
    expect(screen.queryByTestId('context-vocab-2')).not.toBeInTheDocument();

    // 点击保存前不写 store。
    expect(storeMaterial()?.contextVocab).toEqual(TEACH_MATERIAL_A.contextVocab);

    fireEvent.click(screen.getByTestId('save-context-vocab'));
    expect(await screen.findByTestId('context-vocab-save-feedback')).toHaveTextContent(
      '已保存修改',
    );
    expect(screen.queryByTestId('context-vocab-save-error')).not.toBeInTheDocument();

    const synced = storeMaterial()?.contextVocab ?? [];
    expect(synced).toHaveLength(2);
    expect(synced[0]).toMatchObject({
      word: 'confident',
      lemma: 'confident',
      contextMeaning: '自信的；有把握的',
      note: '易与 confidence 混淆',
      isFamiliarWordNewMeaning: false,
    });
    expect(synced[1]).toEqual({
      word: 'Reliable',
      lemma: 'reliable',
      phonetic: '/rɪˈlaɪəbl/',
      pos: 'adj.',
      contextMeaning: '可靠的',
      note: 'be reliable to do',
      isFamiliarWordNewMeaning: true,
    });
  });

  it('空词汇资料显示空状态；新增后空状态消失且保存写入 store', async () => {
    const adapter = await renderStage({ materialId: MATERIAL_B });
    openPrep();
    fireEvent.click(screen.getByTestId('prep-tab-vocab'));

    expect(screen.getByTestId('context-vocab-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('context-vocab-0')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('add-context-vocab'));
    expect(screen.queryByTestId('context-vocab-empty')).not.toBeInTheDocument();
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
  });

  it('空单词或空语境义在前端被拦截且不写库；补全后可保存', async () => {
    const adapter = await renderStage();
    openPrep();
    fireEvent.click(screen.getByTestId('prep-tab-vocab'));

    fireEvent.click(screen.getByTestId('add-context-vocab'));
    fireEvent.click(screen.getByTestId('save-context-vocab'));
    const error = await screen.findByTestId('context-vocab-save-error');
    expect(error).toHaveAttribute('role', 'alert');
    expect(error).toHaveTextContent('第 2 个词条的单词不能为空');
    expect(error).toHaveTextContent('第 2 个词条的语境义不能为空');
    expect(screen.queryByTestId('context-vocab-save-feedback')).not.toBeInTheDocument();
    expect((await adapter.getMaterial(MATERIAL_A))?.contextVocab).toHaveLength(1);
    expect(storeMaterial()?.contextVocab).toHaveLength(1);

    // 只补单词：错误提示先清空，保存时仍拦截语境义。
    fireEvent.change(screen.getByTestId('context-word-1'), { target: { value: 'focus' } });
    expect(screen.queryByTestId('context-vocab-save-error')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('save-context-vocab'));
    const secondError = await screen.findByTestId('context-vocab-save-error');
    expect(secondError).toHaveTextContent('第 2 个词条的语境义不能为空');
    expect(secondError).not.toHaveTextContent('单词不能为空');
    expect((await adapter.getMaterial(MATERIAL_A))?.contextVocab).toHaveLength(1);
    expect(storeMaterial()?.contextVocab).toHaveLength(1);

    fireEvent.change(screen.getByTestId('context-meaning-1'), {
      target: { value: '集中注意力' },
    });
    fireEvent.click(screen.getByTestId('save-context-vocab'));
    expect(await screen.findByTestId('context-vocab-save-feedback')).toHaveTextContent(
      '已保存修改',
    );
    const stored = await adapter.getMaterial(MATERIAL_A);
    expect(stored?.contextVocab).toHaveLength(2);
    expect(stored?.contextVocab[1]).toEqual({
      word: 'focus',
      lemma: 'focus',
      contextMeaning: '集中注意力',
      isFamiliarWordNewMeaning: false,
    });
  });

  it('标签切换不丢失得分率草稿与正在编辑的题块草稿', async () => {
    await renderStage();
    openPrep();

    // 得分率草稿。
    fireEvent.click(screen.getByTestId('prep-tab-accuracy'));
    fireEvent.change(screen.getByTestId('accuracy-input'), {
      target: { value: '21 82%\n22 45%' },
    });
    expect(screen.getByTestId('accuracy-input')).toHaveValue('21 82%\n22 45%');

    // 题块编辑草稿。
    fireEvent.click(screen.getByTestId('prep-tab-edit'));
    fireEvent.click(screen.getByTestId('edit-block-button'));
    expect(screen.getByTestId('block-edit-panel')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('edit-title'), {
      target: { value: '阅读理解 A1（草稿）' },
    });

    // 切到重点词汇再切回：两份草稿都还在。
    fireEvent.click(screen.getByTestId('prep-tab-vocab'));
    expect(screen.getByTestId('context-vocab-editor')).toBeInTheDocument();
    expect(screen.queryByTestId('accuracy-input')).not.toBeInTheDocument();
    expect(screen.queryByTestId('block-edit-panel')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('prep-tab-accuracy'));
    expect(screen.getByTestId('accuracy-input')).toHaveValue('21 82%\n22 45%');

    fireEvent.click(screen.getByTestId('prep-tab-edit'));
    expect(screen.getByTestId('block-edit-panel')).toBeInTheDocument();
    expect(screen.getByTestId('edit-title')).toHaveValue('阅读理解 A1（草稿）');
    // 草稿未保存，资料库与 store 仍是原值。
    expect(storeMaterial()?.blocks.find((block) => block.id === BLOCK_A1)?.title).toBe(
      '阅读理解 A1',
    );
  });
});
