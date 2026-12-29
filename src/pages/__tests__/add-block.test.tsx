import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StorageProvider } from '../../app/storage-context';
import { useAppStore } from '../../app/useAppStore';
import { registerCoreBlocks } from '../../blocks';
import { blockRegistry } from '../../core/registry';
import { BlockSchema, CURRENT_SCHEMA_VERSION } from '../../core/schema';
import type { BlockType, Material } from '../../core/schema';
import type { IStorageAdapter } from '../../core/storage/adapter';
import { QuickEditWorkbench } from '../ingest/QuickEditWorkbench';
import { PrepPanel } from '../teach/PrepPanel';

const ALL_BLOCK_TYPES: readonly BlockType[] = [
  'reading_mcq',
  'gap_matching',
  'inline_choice',
  'inline_fill',
  'listening_sync',
  'pure_reading',
  'sentence_drill',
  'writing_lab',
];

function createSampleMaterial(): Material {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: 'mat-reading-only',
    title: '仅含阅读的试卷',
    sourceType: 'exam',
    tags: [],
    contextVocab: [],
    blocks: [
      {
        id: 'block-reading-1',
        type: 'reading_mcq',
        title: '阅读理解 A 篇',
        structureNodes: [],
        keyExpressions: [],
        paragraphs: [{ id: 'p1', en: 'Hello world.', zh: '你好世界。', anchors: [] }],
        questions: [],
      },
    ],
    createdAt: 1000,
    updatedAt: 1000,
  };
}

function createFakeStorage(savedMaterials: Material[]): IStorageAdapter {
  return {
    saveMaterial: vi.fn(async (material: Material) => {
      savedMaterials.push(material);
    }),
  } as unknown as IStorageAdapter;
}

beforeEach(() => {
  registerCoreBlocks(blockRegistry);
  useAppStore.setState({
    materials: [],
    activeMaterialId: null,
    activeBlockId: null,
  });
});

afterEach(() => {
  cleanup();
});

describe('新增/插入题型模块', () => {
  it('全部 8 种核心题型均注册了 createDefaultBlock 且产物通过 BlockSchema 校验', () => {
    for (const type of ALL_BLOCK_TYPES) {
      const plugin = blockRegistry.get(type);
      expect(plugin, `缺少插件 ${type}`).toBeDefined();
      expect(plugin?.createDefaultBlock, `插件 ${type} 缺少 createDefaultBlock`).toBeTypeOf('function');
      const block = plugin?.createDefaultBlock?.(`test-${type}`);
      const parsed = BlockSchema.safeParse(block);
      expect(parsed.success, `默认块 ${type} 未通过校验`).toBe(true);
    }
  });

  it('快校台支持插到开头、上下移动、删除并保存含听力模块的资料', async () => {
    const saved: Material[] = [];
    const storage = createFakeStorage(saved);
    const onFinished = vi.fn();

    render(
      <StorageProvider storage={storage}>
        <QuickEditWorkbench
          initialMaterial={createSampleMaterial()}
          warnings={[]}
          origin="ai"
          onFinished={onFinished}
        />
      </StorageProvider>,
    );

    const select = screen.getByTestId('add-block-type-select') as HTMLSelectElement;
    expect(select.value).toBe('listening_sync');

    fireEvent.click(screen.getByTestId('add-block-button'));
    expect(screen.getByTestId('block-slot-0').textContent).toContain('听力分段精讲');
    expect(screen.getByTestId('block-slot-1').textContent).toContain('阅读理解 A 篇');

    // 下移听力模块到末尾，再上移回开头
    fireEvent.click(screen.getByTestId('block-slot-down-0'));
    expect(screen.getByTestId('block-slot-0').textContent).toContain('阅读理解 A 篇');
    expect(screen.getByTestId('block-slot-1').textContent).toContain('听力分段精讲');

    fireEvent.click(screen.getByTestId('block-slot-up-1'));
    expect(screen.getByTestId('block-slot-0').textContent).toContain('听力分段精讲');

    // 保存并校验持久化结果
    fireEvent.click(screen.getByTestId('save-only'));
    await waitFor(() => {
      expect(saved).toHaveLength(1);
    });
    expect(saved[0]?.blocks.map((block) => block.type)).toEqual(['listening_sync', 'reading_mcq']);
    expect(onFinished).toHaveBeenCalledTimes(1);

    // 再删掉刚插入的听力模块并验证数量变化
    fireEvent.click(screen.getByTestId('block-slot-remove-0'));
    expect(screen.queryByTestId('block-slot-1')).toBeNull();
    expect(screen.getByTestId('block-slot-0').textContent).toContain('阅读理解 A 篇');
  });

  it('备课态 PrepPanel 插入听力模块后保存并自动切换到新听力块', async () => {
    const material = createSampleMaterial();
    const onSaveMaterial = vi.fn(async (next: Material) => {
      expect(next.blocks).toHaveLength(2);
      expect(next.blocks[0]?.type).toBe('listening_sync');
      return { ok: true, message: '已保存修改' };
    });
    const onSelectBlock = vi.fn();

    const block = material.blocks[0];
    const plugin = block === undefined ? undefined : blockRegistry.get(block.type);

    render(
      <PrepPanel
        material={material}
        block={block}
        plugin={plugin}
        onSaveBlock={vi.fn(async () => ({ ok: true, message: 'ok' }))}
        onSaveMaterial={onSaveMaterial}
        onApplyAccuracy={vi.fn(async () => ({ ok: true, message: 'ok', matched: 0, unmatched: [] }))}
        onSelectBlock={onSelectBlock}
      />,
    );

    fireEvent.click(screen.getByTestId('add-block-button'));

    await waitFor(() => {
      expect(screen.getByTestId('prep-add-block-feedback').textContent).toContain('已插入');
    });
    expect(onSaveMaterial).toHaveBeenCalledTimes(1);
    const savedMaterial = onSaveMaterial.mock.calls[0]?.[0];
    expect(savedMaterial?.blocks[0]?.type).toBe('listening_sync');
    expect(onSelectBlock).toHaveBeenCalledWith(savedMaterial?.blocks[0]?.id);
  });
});
