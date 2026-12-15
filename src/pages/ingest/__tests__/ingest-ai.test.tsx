import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { useAppStore } from '../../../app/useAppStore';
import { PROMPT_PRESETS, buildPrompt } from '../../../core/services/ingest/prompt-builder';
import { buildParseError } from '../AiImportPanel';
import {
  disposeAdapters,
  renderWorkbench,
  renderWorkbenchWithRouteHost,
  resetStore,
  submitAiRaw,
} from './harness';

function stubClipboard(writeText?: (text: string) => Promise<void>): void {
  Object.defineProperty(window.navigator, 'clipboard', {
    value: writeText === undefined ? undefined : { writeText },
    configurable: true,
  });
}

beforeEach(() => {
  resetStore('ai');
});

afterEach(async () => {
  cleanup();
  resetStore('ai');
  Reflect.deleteProperty(window.navigator, 'clipboard');
  Reflect.deleteProperty(document, 'execCommand');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await disposeAdapters();
});

describe('IngestWorkbench × AI 粘贴轨', () => {
  it('默认落在 AI 粘贴轨，预设按钮与提示词预览一致', () => {
    renderWorkbench();

    expect(screen.getByTestId('ingest-tab-ai').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('ingest-panel-ai')).toBeTruthy();
    expect(screen.queryByTestId('ingest-panel-quick')).toBeNull();
    for (const preset of PROMPT_PRESETS) {
      expect(screen.getByTestId(`prompt-preset-${preset.id}`)).toBeTruthy();
    }
    expect(screen.getByTestId('prompt-preview').textContent).toBe(buildPrompt('mixed'));

    fireEvent.click(screen.getByTestId('prompt-preset-reading'));
    expect(screen.getByTestId('prompt-preset-reading').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('prompt-preview').textContent).toBe(buildPrompt('reading'));
  });

  it('剪贴板可用时复制提示词，并给出已复制提示', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
    stubClipboard(writeText);
    renderWorkbench();

    fireEvent.click(screen.getByTestId('copy-prompt'));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(buildPrompt('mixed'));
    });
    await waitFor(() => {
      expect(screen.getByTestId('copy-status').textContent).toContain('已复制提示词');
    });
  });

  it('剪贴板不可用时降级为手动复制提示，不抛错', async () => {
    stubClipboard(undefined);
    Object.defineProperty(document, 'execCommand', {
      value: vi.fn(() => false),
      configurable: true,
    });
    renderWorkbench();

    fireEvent.click(screen.getByTestId('copy-prompt'));

    await waitFor(() => {
      expect(screen.getByTestId('copy-status').textContent).toContain('自动复制失败');
    });
    expect(document.execCommand).toHaveBeenCalledWith('copy');
  });

  it('损坏的 JSON：展示语法错误，不进入快校台也不写库', async () => {
    const { storedMaterials } = renderWorkbench();
    submitAiRaw('{ 这不是合法的 JSON');

    await waitFor(() => {
      expect(screen.getByTestId('parse-error')).toBeTruthy();
    });
    expect(screen.getByTestId('parse-error').textContent).toContain('JSON 语法错误');
    expect(screen.queryByTestId('parse-error-item-0')).toBeNull();
    expect(screen.queryByTestId('quick-edit')).toBeNull();
    await expect(storedMaterials()).resolves.toEqual([]);
  });

  it('字段缺失：列出 fieldErrors 明细且停留在 AI 轨', async () => {
    renderWorkbench();
    submitAiRaw('{"title":"缺少 blocks"}');

    await waitFor(() => {
      expect(screen.getByTestId('parse-error')).toBeTruthy();
    });
    expect(screen.getByTestId('parse-error-summary').textContent).toBe(
      '校验失败：共 1 处字段不符合格式',
    );
    const items = screen.getAllByTestId(/^parse-error-item-\d+$/);
    expect(items).toHaveLength(1);
    expect(items.map((item) => item.textContent).join(' ')).toContain('blocks');
    expect(screen.queryByTestId('parse-error-toggle')).toBeNull();
    expect(screen.queryByTestId('quick-edit')).toBeNull();
  });

  it('buildParseError 去重字段错误并生成简洁摘要，语法错误保持原文', () => {
    expect(buildParseError('校验失败：a；a；b', ['a', 'a', 'b'])).toEqual({
      summary: '校验失败：共 2 处字段不符合格式',
      items: ['a', 'b'],
    });
    expect(buildParseError('JSON 语法错误：意外字符', [])).toEqual({
      summary: 'JSON 语法错误：意外字符',
      items: [],
    });
  });

  it('超过 10 处字段错误时折叠列表，可展开全部与再次收起', async () => {
    renderWorkbench();
    const raw = JSON.stringify({
      title: '多错误',
      sourceType: 'exam',
      blocks: [
        {
          id: 'b',
          type: 'reading_mcq',
          title: '阅读',
          paragraphs: [{ id: 'p1', en: 'A small habit can change a day.' }],
          questions: Array.from({ length: 4 }, (_, index) => ({ id: `q${index}` })),
        },
      ],
    });
    submitAiRaw(raw);

    await waitFor(() => {
      expect(screen.getByTestId('parse-error')).toBeTruthy();
    });
    expect(screen.getByTestId('parse-error-summary').textContent).toBe(
      '校验失败：共 20 处字段不符合格式',
    );
    expect(screen.getAllByTestId(/^parse-error-item-\d+$/)).toHaveLength(10);
    const toggle = screen.getByTestId('parse-error-toggle');
    expect(toggle.textContent).toBe('展开全部 20 条错误');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(toggle);
    expect(screen.getAllByTestId(/^parse-error-item-\d+$/)).toHaveLength(20);
    expect(screen.getByTestId('parse-error-toggle').textContent).toBe('收起错误明细');
    expect(screen.getByTestId('parse-error-toggle').getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(screen.getByTestId('parse-error-toggle'));
    expect(screen.getAllByTestId(/^parse-error-item-\d+$/)).toHaveLength(10);
    expect(screen.queryByTestId('quick-edit')).toBeNull();
  });

  it('展开错误明细后再次解析，列表自动复位为折叠态', async () => {
    renderWorkbench();
    const raw = JSON.stringify({
      title: '复位检查',
      sourceType: 'exam',
      blocks: [
        {
          id: 'b',
          type: 'reading_mcq',
          title: '阅读',
          paragraphs: [{ id: 'p1', en: 'A small habit can change a day.' }],
          questions: Array.from({ length: 3 }, (_, index) => ({ id: `q${index}` })),
        },
      ],
    });
    submitAiRaw(raw);
    await waitFor(() => {
      expect(screen.getByTestId('parse-error')).toBeTruthy();
    });
    expect(screen.getByTestId('parse-error-summary').textContent).toBe(
      '校验失败：共 15 处字段不符合格式',
    );
    fireEvent.click(screen.getByTestId('parse-error-toggle'));
    expect(screen.getAllByTestId(/^parse-error-item-\d+$/)).toHaveLength(15);
    expect(screen.getByTestId('parse-error-toggle').getAttribute('aria-expanded')).toBe('true');

    submitAiRaw(raw);
    await waitFor(() => {
      expect(screen.getByTestId('parse-error-summary').textContent).toBe(
        '校验失败：共 15 处字段不符合格式',
      );
    });
    expect(screen.getAllByTestId(/^parse-error-item-\d+$/)).toHaveLength(10);
    expect(screen.getByTestId('parse-error-toggle').textContent).toBe('展开全部 15 条错误');
    expect(screen.getByTestId('parse-error-toggle').getAttribute('aria-expanded')).toBe('false');
  });

  it('恰好 10 处字段错误时全部展示，不出现折叠开关', async () => {
    renderWorkbench();
    const raw = JSON.stringify({
      title: '十处错误',
      sourceType: 'exam',
      blocks: [
        {
          id: 'b',
          type: 'reading_mcq',
          title: '阅读',
          paragraphs: [{ id: 'p1', en: 'A small habit can change a day.' }],
          questions: Array.from({ length: 2 }, (_, index) => ({ id: `q${index}` })),
        },
      ],
    });
    submitAiRaw(raw);
    await waitFor(() => {
      expect(screen.getByTestId('parse-error')).toBeTruthy();
    });
    expect(screen.getByTestId('parse-error-summary').textContent).toBe(
      '校验失败：共 10 处字段不符合格式',
    );
    expect(screen.getAllByTestId(/^parse-error-item-\d+$/)).toHaveLength(10);
    expect(screen.queryByTestId('parse-error-toggle')).toBeNull();
  });

  it('解析成功后进入快校台并展示 warnings', async () => {
    renderWorkbench();
    submitAiRaw(
      '```json\n{"title":"仅占位资料","blocks":[{"id":"blk-reading","type":"reading_mcq","title":"阅读","paragraphs":[],"questions":[]}]}\n```',
    );

    await waitFor(() => {
      expect(screen.getByTestId('quick-edit')).toBeTruthy();
    });
    expect(screen.queryByTestId('parse-error')).toBeNull();
    expect(screen.getByTestId('quick-origin').textContent).toContain('AI 解析草稿');
  });

  it('Tab C 未配置 API Key 时诚实引导：无文件选择、无假进度、无网络请求', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    renderWorkbench();

    fireEvent.click(screen.getByTestId('ingest-tab-api'));

    expect(screen.getByTestId('ingest-panel-api')).toBeTruthy();
    expect(screen.getByTestId('api-unconfigured-message').textContent).toContain('API Key');
    expect(screen.getByTestId('api-unconfigured-message').textContent).toContain('免费 AI 粘贴轨');
    expect(screen.getByTestId('api-open-settings')).toBeTruthy();
    expect(screen.getByTestId('api-go-ai')).toBeTruthy();
    expect(document.querySelectorAll('input[type="file"]')).toHaveLength(0);
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByTestId('quick-edit')).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(useAppStore.getState().ingestTab).toBe('api');
  });

  it('Tab 切换写入全局 store；初始 tab 取自 store；返回资料库走 openLibrary', () => {
    renderWorkbenchWithRouteHost('quick');

    expect(screen.getByTestId('ingest-tab-quick').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('ingest-panel-quick')).toBeTruthy();

    fireEvent.click(screen.getByTestId('ingest-tab-ai'));
    expect(useAppStore.getState().ingestTab).toBe('ai');
    expect(screen.getByTestId('ingest-panel-ai')).toBeTruthy();

    fireEvent.click(screen.getByTestId('ingest-back'));
    expect(useAppStore.getState().route).toBe('library');
    expect(window.location.hash).toBe('#/library');
    expect(screen.getByTestId('route-library-sentinel')).toBeTruthy();
    expect(screen.queryByTestId('ingest-page')).toBeNull();
  });
});
