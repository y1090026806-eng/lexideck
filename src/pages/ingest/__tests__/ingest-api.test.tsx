import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { useAppStore } from '../../../app/useAppStore';
import { clearByokConfig, loadByokConfig } from '../../../core/services/ai/byok-config';
import { disposeAdapters, renderWorkbench, resetStore } from './harness';

const VALID_MATERIAL = {
  title: 'API 直连测试资料',
  sourceType: 'exam',
  tags: ['API'],
  contextVocab: [],
  blocks: [{ id: 'blk-reading', type: 'reading_mcq', title: '阅读', paragraphs: [], questions: [] }],
};

function mockResponse(content: string): Response {
  const payload = JSON.stringify({ choices: [{ message: { role: 'assistant', content } }] });
  return {
    ok: true,
    status: 200,
    text: async () => payload,
  } as Response;
}

function chooseFile(input: HTMLInputElement, files: File[]): void {
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  fireEvent.change(input);
}

beforeEach(() => {
  resetStore('api');
  clearByokConfig();
});

afterEach(async () => {
  cleanup();
  resetStore('api');
  clearByokConfig();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await disposeAdapters();
});

describe('IngestWorkbench × API 直连轨', () => {
  it('未配置 API Key 时只展示配置与切回免费轨引导，不发起网络请求', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    renderWorkbench('api');

    expect(screen.getByTestId('api-unconfigured')).toBeTruthy();
    expect(screen.getByTestId('api-unconfigured-message').textContent).toContain('API Key');
    expect(screen.getByTestId('api-open-settings').textContent).toContain('配置 API Key');
    expect(screen.getByTestId('api-go-ai').textContent).toContain('切回免费 AI 粘贴轨');
    expect(document.querySelectorAll('input[type="file"]')).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('api-go-ai'));
    expect(useAppStore.getState().ingestTab).toBe('ai');
    expect(screen.getByTestId('ingest-panel-ai')).toBeTruthy();
  });

  it('配置 API Key 后上传图片，经 mock 模型解析成功进入快校台', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(mockResponse(JSON.stringify(VALID_MATERIAL)));
    vi.stubGlobal('fetch', fetchMock);
    renderWorkbench('api');

    fireEvent.click(screen.getByTestId('api-open-settings'));
    expect(screen.getByTestId('api-settings-modal')).toBeTruthy();
    expect((screen.getByTestId('api-base-url') as HTMLInputElement).value).toBe(
      'https://api.deepseek.com/v1',
    );
    expect((screen.getByTestId('api-model') as HTMLInputElement).value).toBe('deepseek-chat');
    fireEvent.click(screen.getByTestId('api-preset-qwen'));
    expect((screen.getByTestId('api-model') as HTMLInputElement).value).toBe('qwen-vl-max');
    fireEvent.click(screen.getByTestId('api-preset-deepseek'));
    fireEvent.change(screen.getByTestId('api-api-key'), { target: { value: 'sk-test-key' } });
    fireEvent.click(screen.getByTestId('api-settings-save'));

    await waitFor(() => {
      expect(screen.getByTestId('api-configured')).toBeTruthy();
    });
    expect(loadByokConfig()?.apiKey).toBe('sk-test-key');
    expect(fetchMock).not.toHaveBeenCalled();

    const image = new File([new Uint8Array([137, 80, 78, 71])], 'paper.png', {
      type: 'image/png',
    });
    chooseFile(screen.getByTestId('api-file-input'), [image]);
    expect(screen.getByTestId('api-file-item-0').textContent).toContain('paper.png');

    fireEvent.click(screen.getByTestId('api-prompt-preset-reading'));
    fireEvent.click(screen.getByTestId('api-start'));

    await waitFor(
      () => {
        expect(screen.getByTestId('quick-edit')).toBeTruthy();
      },
      { timeout: 3000 },
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const call = fetchMock.mock.calls[0];
    if (call === undefined) throw new Error('缺少 fetch 调用');
    expect(call[0]).toBe('https://api.deepseek.com/v1/chat/completions');
    const body = JSON.parse(String(call[1]?.body)) as {
      messages: { content: unknown }[];
    };
    const content = body.messages[1]?.content;
    expect(Array.isArray(content)).toBe(true);
    if (Array.isArray(content)) {
      expect(content[0]).toMatchObject({ type: 'text' });
      expect(content[1]).toMatchObject({
        type: 'image_url',
        image_url: { url: expect.stringContaining('data:image/png;base64,') as string },
      });
    }
  });
});
