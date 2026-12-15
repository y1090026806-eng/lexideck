import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { useAppStore } from '../../../app/useAppStore';
import { MaterialSchema } from '../../../core/schema';
import { disposeAdapters, materialTitleInput, renderWorkbench, renderWorkbenchWithRouteHost, resetStore } from './harness';

function pasteQuickForm(fields: {
  title?: string;
  source?: string;
  english?: string;
  chinese?: string;
}): void {
  if (fields.title !== undefined) {
    fireEvent.change(screen.getByTestId('quick-title'), { target: { value: fields.title } });
  }
  if (fields.source !== undefined) {
    fireEvent.change(screen.getByTestId('quick-source'), { target: { value: fields.source } });
  }
  if (fields.english !== undefined) {
    fireEvent.change(screen.getByTestId('quick-english'), { target: { value: fields.english } });
  }
  if (fields.chinese !== undefined) {
    fireEvent.change(screen.getByTestId('quick-chinese'), { target: { value: fields.chinese } });
  }
}

beforeEach(() => {
  resetStore('quick');
});

afterEach(async () => {
  cleanup();
  resetStore('quick');
  await disposeAdapters();
});

describe('IngestWorkbench × 极速贴文轨', () => {
  it('空标题提交：给出中文错误且不写库', async () => {
    const { storedMaterials } = renderWorkbench('quick');

    fireEvent.click(screen.getByTestId('quick-build'));

    await waitFor(() => {
      expect(screen.getByTestId('quick-error').textContent).toContain('请填写资料标题');
    });
    await expect(storedMaterials()).resolves.toEqual([]);
    expect(useAppStore.getState().route).toBe('ingest');
  });

  it('只有标题或只有空白正文：分别提示请粘贴英文正文 / 未解析到英文段落', async () => {
    const { storedMaterials } = renderWorkbench('quick');

    pasteQuickForm({ title: '只有标题' });
    fireEvent.click(screen.getByTestId('quick-build'));
    await waitFor(() => {
      expect(screen.getByTestId('quick-error').textContent).toContain('请粘贴英文正文');
    });

    pasteQuickForm({ english: '   \n\n  ' });
    fireEvent.click(screen.getByTestId('quick-build'));
    await waitFor(() => {
      expect(screen.getByTestId('quick-error').textContent).toContain('未解析到英文段落');
    });

    await expect(storedMaterials()).resolves.toEqual([]);
    expect(useAppStore.getState().route).toBe('ingest');
  });

  it('贴文直接开始讲评：真实落库并切换 route 到 teach', async () => {
    const { storedMaterial } = renderWorkbenchWithRouteHost('quick');
    pasteQuickForm({
      title: '2026 届高三一模阅读 A 篇',
      source: 'exam',
      english: 'First paragraph.\n\nSecond paragraph.',
      chinese: '第一段。\n\n第二段。',
    });

    fireEvent.click(screen.getByTestId('quick-build'));

    await waitFor(() => {
      expect(useAppStore.getState().route).toBe('teach');
    });
    const materialId = useAppStore.getState().activeMaterialId;
    expect(materialId).not.toBeNull();
    if (materialId === null) {
      throw new Error('activeMaterialId should be set after quick build');
    }
    const stored = await storedMaterial(materialId);
    if (stored === undefined) {
      throw new Error('material should be persisted by quick build');
    }
    expect(() => MaterialSchema.parse(stored)).not.toThrow();
    expect(stored.title).toBe('2026 届高三一模阅读 A 篇');
    expect(stored.sourceType).toBe('exam');
    expect(stored.tags).toEqual([]);
    expect(stored.blocks).toHaveLength(1);
    const block = stored.blocks[0];
    if (block === undefined || block.type !== 'reading_mcq') {
      throw new Error('quick paste should build a single reading_mcq block');
    }
    expect(block.title).toBe('原文精读');
    expect(block.subtitle).toBe('2026 届高三一模阅读 A 篇');
    expect(block.paragraphs.map((p) => p.en)).toEqual(['First paragraph.', 'Second paragraph.']);
    expect(block.paragraphs.map((p) => p.zh)).toEqual(['第一段。', '第二段。']);

    const state = useAppStore.getState();
    expect(state.materials.map((m) => m.id)).toContain(materialId);
    expect(state.activeBlockId).toBe(block.id);
    expect(state.stageMode).toBe('teach');
    expect(window.location.hash).toBe(`#/teach/${encodeURIComponent(materialId)}`);
    expect(screen.getByTestId('route-library-sentinel')).toBeTruthy();
    expect(screen.queryByTestId('ingest-page')).toBeNull();
  });

  it('贴文先快校：保存后进入快校台，题型编辑器由注册中心动态渲染', async () => {
    const { storedMaterials } = renderWorkbench('quick');
    pasteQuickForm({ title: '快校用贴文', english: 'One paragraph.\n\nSecond paragraph here.' });

    fireEvent.click(screen.getByTestId('quick-build-edit'));

    await waitFor(() => {
      expect(screen.getByTestId('quick-edit')).toBeTruthy();
    });
    expect(materialTitleInput().value).toBe('快校用贴文');
    expect(screen.getByTestId('quick-origin').textContent).toContain('极速贴文草稿');
    expect(screen.getByTestId('warnings-empty')).toBeTruthy();
    expect(screen.getByTestId('block-slot-0')).toBeTruthy();
    expect(screen.getByTestId('reading-edit')).toBeTruthy();
    expect(useAppStore.getState().route).toBe('ingest');

    const stored = await storedMaterials();
    expect(stored).toHaveLength(1);
    expect(stored[0]?.title).toBe('快校用贴文');
    expect(stored[0]?.blocks.map((b) => b.type)).toEqual(['reading_mcq']);
  });

  it('省略或空白中文译文：只生成英文段落，段内换行保留为同一段', async () => {
    const { storedMaterials } = renderWorkbench('quick');
    pasteQuickForm({
      title: '无译文贴文',
      english: 'Line one\nline two.\n\nSecond paragraph.',
      chinese: '  \n ',
    });

    fireEvent.click(screen.getByTestId('quick-build-edit'));

    await waitFor(() => {
      expect(screen.getByTestId('quick-edit')).toBeTruthy();
    });
    const [stored] = await storedMaterials();
    if (stored === undefined) {
      throw new Error('material should be persisted before entering quick edit');
    }
    const block = stored.blocks[0];
    if (block === undefined || block.type !== 'reading_mcq') {
      throw new Error('expected a reading_mcq block');
    }
    expect(block.paragraphs.map((p) => p.en)).toEqual(['Line one\nline two.', 'Second paragraph.']);
    expect(block.paragraphs.every((p) => p.zh === undefined)).toBe(true);
    expect(stored.sourceType).toBe('custom');
  });
});
