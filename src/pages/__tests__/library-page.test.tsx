import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { useAppStore } from '../../app/useAppStore';
import { registerCoreBlocks } from '../../blocks';
import { blockRegistry } from '../../core/registry';
import { SEED_CLASS_ID, SEED_MATERIAL_ID } from '../../core/storage/seed';
import {
  CUSTOM_MATERIAL,
  LIBRARY,
  UNREGISTERED_MATERIAL,
  disposeAdapters,
  renderLibrary,
  renderSeededLibrary,
  resetLibraryState,
  visibleCards,
} from '../library/__tests__/library-fixtures';

beforeAll(() => {
  registerCoreBlocks();
});

beforeEach(() => {
  resetLibraryState();
});

afterEach(async () => {
  cleanup();
  await disposeAdapters();
});

describe('LibraryPage', () => {
  it('渲染示例资料卡片、顶栏入口与关键字段', async () => {
    await renderSeededLibrary();

    expect(screen.getByTestId('library-page')).toBeInTheDocument();
    expect(screen.getByText('LexiDeck')).toBeInTheDocument();
    expect(screen.getByTestId('open-quick-paste')).toHaveTextContent('极速贴文上课 (30s)');
    expect(screen.getByTestId('open-ai-ingest')).toHaveTextContent('免费 AI 精讲导入');
    expect(screen.getByTestId('class-select')).toHaveValue(SEED_CLASS_ID);
    expect(screen.getByRole('option', { name: '高一(1)班' })).toBeInTheDocument();
    expect(screen.getByTestId('library-count')).toHaveTextContent('共 1 份资料');

    const card = screen.getByTestId(`material-card-${SEED_MATERIAL_ID}`);
    expect(within(card).getByText('晨读十分钟：一个小习惯带来的改变')).toBeInTheDocument();
    expect(within(card).getByTestId(`material-source-${SEED_MATERIAL_ID}`)).toHaveTextContent('自定义');
    expect(within(card).getByTestId(`material-blocks-${SEED_MATERIAL_ID}`)).toHaveTextContent('阅读理解');
    expect(within(card).getByTestId(`material-updated-${SEED_MATERIAL_ID}`)).toHaveTextContent(
      /^更新于 \d{4}-\d{2}-\d{2} \d{2}:\d{2}$/,
    );
    expect(within(card).getByTestId(`start-teach-${SEED_MATERIAL_ID}`)).toHaveTextContent('开始讲评');
    expect(within(card).getByTestId(`delete-material-${SEED_MATERIAL_ID}`)).toHaveTextContent('删除');
  });

  it('未注册题型回退显示原始 type，不静默隐藏积木', async () => {
    // v0.3 registers every schema block type, so this test temporarily
    // unregisters one to keep covering the unknown-plugin fallback path.
    blockRegistry.unregister('pure_reading');
    try {
      await renderLibrary([UNREGISTERED_MATERIAL]);
      expect(screen.getByTestId('material-blocks-mat-pure')).toHaveTextContent('pure_reading');
    } finally {
      registerCoreBlocks();
    }
  });

  it('按来源筛选资料并同步计数与来源标签', async () => {
    await renderLibrary(LIBRARY);
    expect(visibleCards()).toHaveLength(4);
    expect(screen.getByTestId('library-count')).toHaveTextContent('共 4 份资料');
    expect(screen.getByTestId('material-source-mat-custom')).toHaveTextContent('自定义');
    expect(screen.getByTestId('material-source-mat-exam')).toHaveTextContent('试卷');
    expect(screen.getByTestId('material-source-mat-workbook')).toHaveTextContent('练习册');
    expect(screen.getByTestId('material-source-mat-newspaper')).toHaveTextContent('报纸');

    fireEvent.change(screen.getByTestId('source-filter'), { target: { value: 'exam' } });
    expect(visibleCards()).toHaveLength(1);
    expect(screen.getByTestId('material-card-mat-exam')).toBeInTheDocument();
    expect(screen.queryByTestId('material-card-mat-custom')).not.toBeInTheDocument();
    expect(screen.getByTestId('library-count')).toHaveTextContent('筛选出 1 / 4 份资料');

    fireEvent.change(screen.getByTestId('source-filter'), { target: { value: 'workbook' } });
    expect(visibleCards()).toHaveLength(1);
    expect(screen.getByTestId('material-card-mat-workbook')).toBeInTheDocument();
    expect(screen.queryByTestId('material-card-mat-exam')).not.toBeInTheDocument();

    fireEvent.change(screen.getByTestId('source-filter'), { target: { value: 'all' } });
    expect(visibleCards()).toHaveLength(4);
    expect(screen.getByTestId('library-count')).toHaveTextContent('共 4 份资料');
  });

  it('按标题或标签搜索，空结果可一键清除筛选', async () => {
    await renderLibrary(LIBRARY);
    const search = screen.getByTestId('library-search');

    fireEvent.change(search, { target: { value: '晨读' } });
    expect(visibleCards()).toHaveLength(1);
    expect(screen.getByTestId('material-card-mat-custom')).toBeInTheDocument();

    fireEvent.change(search, { target: { value: '阅读理解' } });
    expect(visibleCards()).toHaveLength(1);
    expect(screen.getByTestId('material-card-mat-exam')).toBeInTheDocument();

    fireEvent.change(search, { target: { value: '  china daily  ' } });
    expect(visibleCards()).toHaveLength(1);
    expect(screen.getByTestId('material-card-mat-newspaper')).toBeInTheDocument();

    fireEvent.change(search, { target: { value: '不存在的关键词' } });
    expect(visibleCards()).toHaveLength(0);
    expect(screen.getByTestId('library-no-results')).toBeInTheDocument();
    expect(screen.queryByTestId('material-grid')).not.toBeInTheDocument();
    expect(screen.getByTestId('library-count')).toHaveTextContent('筛选出 0 / 4 份资料');

    fireEvent.click(screen.getByTestId('clear-filters'));
    expect(visibleCards()).toHaveLength(4);
    expect(search).toHaveValue('');
    expect(screen.getByTestId('source-filter')).toHaveValue('all');
    expect(screen.getByTestId('library-count')).toHaveTextContent('共 4 份资料');
  });

  it('资料库为空时显示引导，入口进入导入台', async () => {
    await renderLibrary([]);
    expect(screen.getByTestId('library-empty')).toBeInTheDocument();
    expect(visibleCards()).toHaveLength(0);
    expect(screen.queryByTestId('material-grid')).not.toBeInTheDocument();
    expect(screen.getByTestId('library-count')).toHaveTextContent('还没有资料');

    fireEvent.click(screen.getByTestId('library-empty-quick'));
    expect(useAppStore.getState().route).toBe('ingest');
    expect(useAppStore.getState().ingestTab).toBe('quick');

    fireEvent.click(screen.getByTestId('library-empty-ai'));
    expect(useAppStore.getState().route).toBe('ingest');
    expect(useAppStore.getState().ingestTab).toBe('ai');
    expect(window.location.hash).toBe('#/ingest');
  });

  it('顶栏入口进入导入台，开始讲评打开第一块积木', async () => {
    await renderLibrary([CUSTOM_MATERIAL]);

    fireEvent.click(screen.getByTestId('start-teach-mat-custom'));
    expect(useAppStore.getState().route).toBe('teach');
    expect(useAppStore.getState().activeMaterialId).toBe('mat-custom');
    expect(useAppStore.getState().activeBlockId).toBe('b-custom');
    expect(window.location.hash).toBe('#/teach/mat-custom');

    fireEvent.click(screen.getByTestId('open-quick-paste'));
    expect(useAppStore.getState().route).toBe('ingest');
    expect(useAppStore.getState().ingestTab).toBe('quick');

    fireEvent.click(screen.getByTestId('open-ai-ingest'));
    expect(useAppStore.getState().ingestTab).toBe('ai');
  });

  it('新建班级写入存储并切换为当前班级', async () => {
    const adapter = await renderLibrary([]);
    fireEvent.click(screen.getByTestId('new-class-button'));
    fireEvent.change(screen.getByTestId('new-class-name'), { target: { value: '高二(3)班' } });
    fireEvent.change(screen.getByTestId('new-class-grade'), { target: { value: '高二' } });
    fireEvent.click(screen.getByTestId('new-class-submit'));

    const option = await screen.findByRole('option', { name: '高二(3)班' });
    expect(option).toBeInTheDocument();
    const created = (await adapter.listClasses()).find((item) => item.name === '高二(3)班');
    expect(created).toBeDefined();
    expect(created?.grade).toBe('高二');
    expect(useAppStore.getState().currentClassId).toBe(created?.id);
    expect(screen.getByTestId('class-select')).toHaveValue(created?.id ?? '');
    expect(screen.queryByTestId('new-class-form')).not.toBeInTheDocument();
  });
});
