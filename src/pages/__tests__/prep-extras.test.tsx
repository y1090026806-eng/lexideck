/**
 * Prep-mode "短语与结构" tab tests: add / edit / remove / reorder the current
 * block's `keyExpressions` and `structureNodes`, save through the real stage
 * (`saveBlockEdit`), remount rehydration from Dexie, validation and failures.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StorageProvider } from '../../app/storage-context';
import { useAppStore } from '../../app/useAppStore';
import { registerCoreBlocks } from '../../blocks';
import type { Block, Material } from '../../core/schema';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import { TeachStagePage } from '../TeachStagePage';
import {
  BLOCK_A1,
  BLOCK_B1,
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

function openExpressions(): void {
  fireEvent.click(screen.getByTestId('stage-mode-toggle'));
  fireEvent.click(screen.getByTestId('prep-tab-expressions'));
}

async function storedBlock(
  adapter: DexieStorageAdapter,
  materialId: string,
  blockId: string,
): Promise<Block> {
  const material = await adapter.getMaterial(materialId);
  const block = material?.blocks.find((item) => item.id === blockId);
  if (block === undefined) throw new Error(`block ${blockId} missing from Dexie`);
  return block;
}

function storeMaterial(id: string = MATERIAL_A): Material | undefined {
  return useAppStore.getState().materials.find((item) => item.id === id);
}

function fillExpression(index: number, en: string, zh: string, usage?: string): void {
  const set = (field: string, value: string): void => {
    fireEvent.change(screen.getByTestId(`key-expression-${field}-${index}`), {
      target: { value },
    });
  };
  set('en', en);
  set('zh', zh);
  if (usage !== undefined) set('usage', usage);
}

function fillStructure(index: number, label: string, summary: string, quote?: string): void {
  const set = (field: string, value: string): void => {
    fireEvent.change(screen.getByTestId(`structure-node-${field}-${index}`), {
      target: { value },
    });
  };
  set('label', label);
  set('summary', summary);
  if (quote !== undefined) set('quote', quote);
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
  openExpressions();
}

describe('备课态短语与结构', () => {
  it('增改删与上/下排序后保存：真实写入 Dexie，只替换两个列表，store 同步', async () => {
    const adapter = await renderStage();
    const before = await storedBlock(adapter, MATERIAL_A, BLOCK_A1);
    openExpressions();
    expect(screen.getByTestId('prep-tab-expressions')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('prep-panel-expressions')).toBeInTheDocument();
    expect(screen.getByTestId('key-expressions-empty')).toBeInTheDocument();
    expect(screen.getByTestId('structure-nodes-empty')).toBeInTheDocument();

    // 新增 3 条短语；首尾空格在保存时裁剪。
    fireEvent.click(screen.getByTestId('add-key-expression'));
    fireEvent.click(screen.getByTestId('add-key-expression'));
    fireEvent.click(screen.getByTestId('add-key-expression'));
    fillExpression(0, '  be confident about  ', '对……有信心', 'be confident about sth.');
    fillExpression(1, 'rely on', '依靠');
    fillExpression(2, 'practise every day', '每天练习');
    expect(screen.queryByTestId('key-expressions-empty')).not.toBeInTheDocument();

    // 下移/上移：把第 3 条上移一位 → [be confident, practise, rely]。
    fireEvent.click(screen.getByTestId('key-expression-up-2'));
    expect(screen.getByTestId('key-expression-en-1')).toHaveValue('practise every day');
    expect(screen.getByTestId('key-expression-en-2')).toHaveValue('rely on');

    // 改第 1 条英文，再把它下移 → [practise, feel confident, rely]。
    fireEvent.change(screen.getByTestId('key-expression-en-0'), {
      target: { value: 'feel confident about' },
    });
    fireEvent.click(screen.getByTestId('key-expression-down-0'));
    expect(screen.getByTestId('key-expression-en-0')).toHaveValue('practise every day');
    expect(screen.getByTestId('key-expression-en-1')).toHaveValue('feel confident about');
    expect(screen.getByTestId('key-expression-zh-1')).toHaveValue('对……有信心');
    expect(screen.getByTestId('key-expression-usage-1')).toHaveValue('be confident about sth.');

    // 删除第 3 条 → [practise, feel confident]。
    fireEvent.click(screen.getByTestId('remove-key-expression-2'));
    expect(screen.queryByTestId('key-expression-2')).not.toBeInTheDocument();

    // 新增 2 个结构节点并上移 → [例证, 引入]。
    fireEvent.click(screen.getByTestId('add-structure-node'));
    fireEvent.click(screen.getByTestId('add-structure-node'));
    fillStructure(0, '引入', '提出问题', 'Many students feel nervous.');
    fillStructure(1, '例证', '举例说明');
    fireEvent.click(screen.getByTestId('structure-node-up-1'));
    expect(screen.getByTestId('structure-node-label-0')).toHaveValue('例证');
    expect(screen.getByTestId('structure-node-label-1')).toHaveValue('引入');
    expect(screen.getByTestId('structure-node-quote-1')).toHaveValue('Many students feel nervous.');
    // 边界上移：第 1 条已到顶，仍是副本、顺序不变。
    fireEvent.click(screen.getByTestId('structure-node-up-0'));
    expect(screen.getByTestId('structure-node-label-0')).toHaveValue('例证');

    // 保存前 Dexie 与 store 仍是旧数据。
    expect((await storedBlock(adapter, MATERIAL_A, BLOCK_A1)).keyExpressions).toEqual([]);
    expect((await storedBlock(adapter, MATERIAL_A, BLOCK_A1)).structureNodes).toEqual([]);

    fireEvent.click(screen.getByTestId('save-block-extras'));
    expect(await screen.findByTestId('block-extras-save-feedback')).toHaveTextContent('已保存修改');
    expect(screen.queryByTestId('block-extras-save-error')).not.toBeInTheDocument();

    const expectedExpressions = [
      { en: 'practise every day', zh: '每天练习' },
      { en: 'feel confident about', zh: '对……有信心', usage: 'be confident about sth.' },
    ];
    const expectedStructures = [
      { label: '例证', summary: '举例说明' },
      { label: '引入', summary: '提出问题', quote: 'Many students feel nervous.' },
    ];
    const stored = await storedBlock(adapter, MATERIAL_A, BLOCK_A1);
    expect(stored.keyExpressions).toEqual(expectedExpressions);
    expect(stored.structureNodes).toEqual(expectedStructures);
    const synced = storeMaterial()?.blocks.find((item) => item.id === BLOCK_A1);
    expect(synced?.keyExpressions).toEqual(expectedExpressions);
    // 题块其它字段与资料其它部分保持不变。
    expect(stored.id).toBe(BLOCK_A1);
    expect(stored.title).toBe(before.title);
    if (stored.type !== 'reading_mcq' || before.type !== 'reading_mcq') throw new Error('unexpected block type');
    expect(stored.paragraphs).toEqual(before.paragraphs);
    expect(stored.questions).toEqual(before.questions);
    const material = await adapter.getMaterial(MATERIAL_A);
    expect(material?.contextVocab).toEqual(TEACH_MATERIAL_A.contextVocab);
    expect(material?.blocks).toHaveLength(TEACH_MATERIAL_A.blocks.length);
    expect(material?.blocks[1]).toEqual(TEACH_MATERIAL_A.blocks[1]);
    expect(material?.updatedAt).toBeGreaterThan(TEACH_MATERIAL_A.updatedAt);
    expect(material?.title).toBe(TEACH_MATERIAL_A.title);
  });

  it('前端空值校验：空英文/中文/标签/概述全部提示且不写库；补全后可保存（空可选字段省略）', async () => {
    const adapter = await renderStage();
    openExpressions();

    fireEvent.click(screen.getByTestId('add-key-expression'));
    fireEvent.click(screen.getByTestId('add-structure-node'));
    fireEvent.click(screen.getByTestId('save-block-extras'));
    const error = await screen.findByTestId('block-extras-save-error');
    expect(error).toHaveAttribute('role', 'alert');
    expect(error).toHaveTextContent('保存失败');
    expect(error).toHaveTextContent('第 1 条重点短语的英文不能为空');
    expect(error).toHaveTextContent('第 1 条重点短语的中文不能为空');
    expect(error).toHaveTextContent('第 1 个语篇结构的标签不能为空');
    expect(error).toHaveTextContent('第 1 个语篇结构的概述不能为空');
    expect(screen.queryByTestId('block-extras-save-feedback')).not.toBeInTheDocument();
    expect((await storedBlock(adapter, MATERIAL_A, BLOCK_A1)).keyExpressions).toEqual([]);
    expect((await storedBlock(adapter, MATERIAL_A, BLOCK_A1)).structureNodes).toEqual([]);
    expect(storeMaterial()?.blocks.find((item) => item.id === BLOCK_A1)?.keyExpressions).toEqual([]);

    // 只补英文与标签：错误提示先清空；再次保存仍拦截未补全的项。
    fillExpression(0, 'rely on', '');
    fillStructure(0, '引入', '');
    expect(screen.queryByTestId('block-extras-save-error')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('save-block-extras'));
    const secondError = await screen.findByTestId('block-extras-save-error');
    expect(secondError).toHaveTextContent('第 1 条重点短语的中文不能为空');
    expect(secondError).toHaveTextContent('第 1 个语篇结构的概述不能为空');
    expect(secondError).not.toHaveTextContent('英文不能为空');
    expect(secondError).not.toHaveTextContent('标签不能为空');
    expect((await storedBlock(adapter, MATERIAL_A, BLOCK_A1)).keyExpressions).toEqual([]);

    // 补全必填项，保留 usage/quote 为空：保存成功且空可选字段被省略。
    fireEvent.change(screen.getByTestId('key-expression-zh-0'), { target: { value: '依靠' } });
    fireEvent.change(screen.getByTestId('structure-node-summary-0'), {
      target: { value: '举例说明' },
    });
    fireEvent.click(screen.getByTestId('save-block-extras'));
    expect(await screen.findByTestId('block-extras-save-feedback')).toHaveTextContent('已保存修改');

    const stored = await storedBlock(adapter, MATERIAL_A, BLOCK_A1);
    expect(stored.keyExpressions).toEqual([{ en: 'rely on', zh: '依靠' }]);
    expect(stored.structureNodes).toEqual([{ label: '引入', summary: '举例说明' }]);
    expect('usage' in stored.keyExpressions[0]!).toBe(false);
    expect('quote' in stored.structureNodes[0]!).toBe(false);
  });

  it('存储失败时保留草稿并显示错误；重试成功后真实落库', async () => {
    const adapter = await renderStage();
    openExpressions();

    fireEvent.click(screen.getByTestId('add-key-expression'));
    fillExpression(0, 'be confident about', '对……有信心', 'be confident about sth.');

    const saveSpy = vi
      .spyOn(adapter, 'saveMaterial')
      .mockRejectedValueOnce(new Error('磁盘写入失败'));
    fireEvent.click(screen.getByTestId('save-block-extras'));
    const error = await screen.findByTestId('block-extras-save-error');
    expect(error).toHaveAttribute('role', 'alert');
    expect(error).toHaveTextContent('保存失败');
    expect(error).toHaveTextContent('磁盘写入失败');
    expect(screen.queryByTestId('block-extras-save-feedback')).not.toBeInTheDocument();
    expect((await storedBlock(adapter, MATERIAL_A, BLOCK_A1)).keyExpressions).toEqual([]);
    expect(storeMaterial()?.blocks.find((item) => item.id === BLOCK_A1)?.keyExpressions).toEqual(
      [],
    );
    // 草稿不丢，可直接重试。
    expect(screen.getByTestId('key-expression-en-0')).toHaveValue('be confident about');
    expect(screen.getByTestId('key-expression-zh-0')).toHaveValue('对……有信心');
    expect(saveSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('save-block-extras'));
    expect(await screen.findByTestId('block-extras-save-feedback')).toHaveTextContent('已保存修改');
    expect((await storedBlock(adapter, MATERIAL_A, BLOCK_A1)).keyExpressions).toEqual([
      { en: 'be confident about', zh: '对……有信心', usage: 'be confident about sth.' },
    ]);
    expect(storeMaterial()?.blocks.find((item) => item.id === BLOCK_A1)?.keyExpressions).toEqual([
      { en: 'be confident about', zh: '对……有信心', usage: 'be confident about sth.' },
    ]);
  });

  it('保存后清空 store 并从 Dexie 重挂载，短语与结构仍完整读回', async () => {
    const adapter = await renderStage({ materialId: MATERIAL_B });
    openExpressions();
    fireEvent.click(screen.getByTestId('add-key-expression'));
    fireEvent.click(screen.getByTestId('add-structure-node'));
    fillExpression(0, '  rely on  ', ' 依靠 ', ' rely on sb. ');
    fillStructure(0, ' 引入 ', ' 提出话题 ', '  Many students feel nervous.  ');
    fireEvent.click(screen.getByTestId('save-block-extras'));
    expect(await screen.findByTestId('block-extras-save-feedback')).toHaveTextContent('已保存修改');
    expect((await storedBlock(adapter, MATERIAL_B, BLOCK_B1)).keyExpressions).toEqual([
      { en: 'rely on', zh: '依靠', usage: 'rely on sb.' },
    ]);

    await remountStage(adapter, MATERIAL_B);
    expect(screen.getByTestId('key-expression-0')).toBeInTheDocument();
    expect(screen.queryByTestId('key-expression-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('key-expression-en-0')).toHaveValue('rely on');
    expect(screen.getByTestId('key-expression-zh-0')).toHaveValue('依靠');
    expect(screen.getByTestId('key-expression-usage-0')).toHaveValue('rely on sb.');
    expect(screen.getByTestId('structure-node-0')).toBeInTheDocument();
    expect(screen.getByTestId('structure-node-label-0')).toHaveValue('引入');
    expect(screen.getByTestId('structure-node-summary-0')).toHaveValue('提出话题');
    expect(screen.getByTestId('structure-node-quote-0')).toHaveValue(
      'Many students feel nervous.',
    );
    // 重挂载后仍是原资料，没有被重新播种覆盖，也没有改到第二个题块。
    expect(useAppStore.getState().activeMaterialId).toBe(MATERIAL_B);
    expect(storeMaterial(MATERIAL_B)?.blocks.find((item) => item.id === BLOCK_B1)?.title).toBe(
      '阅读理解 B1',
    );
    expect((await storedBlock(adapter, MATERIAL_A, BLOCK_A1)).title).toBe('阅读理解 A1');
  });
});
