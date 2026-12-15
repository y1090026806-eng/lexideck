import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BYOK_STORAGE_KEY,
  clearByokConfig,
  defaultByokConfig,
  findByokPreset,
  isByokConfigured,
  loadByokConfig,
  saveByokConfig,
} from '../byok-config';
import type { ByokConfig } from '../byok-config';
import { ByokError, parseByokMaterial } from '../byok-client';
import type { ByokStage } from '../byok-client';
import { parsePageRange, validateImageSelection } from '../../ingest/media-extract';

const VALID_MATERIAL = {
  title: '测试资料',
  sourceType: 'exam',
  tags: ['测试'],
  contextVocab: [],
  blocks: [{ id: 'blk-reading', type: 'reading_mcq', title: '阅读', paragraphs: [], questions: [] }],
};

const CONFIG: ByokConfig = {
  presetId: 'deepseek',
  baseUrl: 'https://api.deepseek.com/v1/',
  apiKey: ' sk-test ',
  model: 'deepseek-chat',
};

function mockResponse(status: number, body: unknown): Response {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => text,
  } as Response;
}

function completion(content: string): unknown {
  return { choices: [{ message: { role: 'assistant', content } }] };
}

async function expectByokError(
  promise: Promise<unknown>,
  code: string,
  message: RegExp,
): Promise<void> {
  let caught: unknown;
  try {
    await promise;
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ByokError);
  if (caught instanceof ByokError) {
    expect(caught.code).toBe(code);
    expect(caught.message).toMatch(message);
  }
}

afterEach(() => {
  clearByokConfig();
  vi.restoreAllMocks();
});

describe('byok-config', () => {
  it('内置预设的 Base URL 与模型名正确，保存/读取/清空往返一致', () => {
    expect(findByokPreset('deepseek')).toMatchObject({
      baseUrl: 'https://api.deepseek.com/v1',
      model: 'deepseek-chat',
    });
    expect(findByokPreset('doubao')).toMatchObject({
      baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
      model: '',
    });
    expect(findByokPreset('qwen')).toMatchObject({
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      model: 'qwen-vl-max',
    });
    expect(defaultByokConfig('doubao').apiKey).toBe('');

    saveByokConfig(CONFIG);
    let stored: string | null = null;
    try {
      stored = window.localStorage?.getItem(BYOK_STORAGE_KEY) ?? null;
    } catch {
      stored = null;
    }
    if (stored !== null) expect(stored).toContain('sk-test');
    expect(loadByokConfig()).toEqual({
      presetId: 'deepseek',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: 'sk-test',
      model: 'deepseek-chat',
    });
    expect(isByokConfigured(loadByokConfig())).toBe(true);

    clearByokConfig();
    expect(loadByokConfig()).toBeNull();
    expect(isByokConfigured(null)).toBe(false);
  });

  it('localStorage 抛错时走内存兜底', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage denied');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('storage denied');
    });

    saveByokConfig({ ...CONFIG, apiKey: 'sk-memory' });
    expect(loadByokConfig()?.apiKey).toBe('sk-memory');
    clearByokConfig();
    expect(loadByokConfig()).toBeNull();
  });
});

describe('byok-client × parseByokMaterial', () => {
  it('纯文本请求：复用 prompt-builder、阶段回调为 requesting → parsing，并产出合法 Material', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(mockResponse(200, completion(`\`\`\`json\n${JSON.stringify(VALID_MATERIAL)}\n\`\`\``)));
    const stages: ByokStage[] = [];

    const result = await parseByokMaterial(
      CONFIG,
      { presetId: 'reading', text: 'Passage text here.' },
      { fetchImpl: fetchMock, onStage: (stage) => stages.push(stage) },
    );

    expect(result.material.title).toBe('测试资料');
    expect(result.material.blocks).toHaveLength(1);
    expect(Array.isArray(result.warnings)).toBe(true);
    expect(stages).toEqual(['requesting', 'parsing']);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const call = fetchMock.mock.calls[0];
    if (call === undefined) throw new Error('缺少 fetch 调用');
    const [url, init] = call;
    expect(url).toBe('https://api.deepseek.com/v1/chat/completions');
    expect(init?.method).toBe('POST');
    const headers = init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer sk-test');

    const body = JSON.parse(String(init?.body)) as {
      model: string;
      stream: boolean;
      messages: { role: string; content: unknown }[];
    };
    expect(body.model).toBe('deepseek-chat');
    expect(body.stream).toBe(false);
    expect(body.messages[0]?.role).toBe('system');
    expect(String(body.messages[0]?.content)).toContain('阅读理解');
    expect(body.messages[1]?.role).toBe('user');
    expect(body.messages[1]?.content).toBe('以下是需要解析的原始练习内容：\n---\nPassage text here.');
  });

  it('多模态请求：图片以 image_url 数组随文本一起提交', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(mockResponse(200, completion(JSON.stringify(VALID_MATERIAL))));

    await parseByokMaterial(
      CONFIG,
      {
        presetId: 'mixed',
        text: '试卷照片',
        images: ['data:image/jpeg;base64,AAA', 'data:image/png;base64,BBB'],
      },
      { fetchImpl: fetchMock },
    );

    const call = fetchMock.mock.calls[0];
    if (call === undefined) throw new Error('缺少 fetch 调用');
    const body = JSON.parse(String(call[1]?.body)) as {
      messages: { role: string; content: unknown }[];
    };
    const content = body.messages[1]?.content;
    expect(Array.isArray(content)).toBe(true);
    if (!Array.isArray(content)) return;
    expect(content).toHaveLength(3);
    expect(content[0]).toEqual({
      type: 'text',
      text: '以下是需要解析的原始练习内容：\n---\n试卷照片',
    });
    expect(content[1]).toEqual({
      type: 'image_url',
      image_url: { url: 'data:image/jpeg;base64,AAA' },
    });
    expect(content[2]).toEqual({
      type: 'image_url',
      image_url: { url: 'data:image/png;base64,BBB' },
    });
  });

  it('401 返回 API Key 无效提示', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(mockResponse(401, { error: { message: 'invalid key' } }));
    await expectByokError(
      parseByokMaterial(CONFIG, { text: 'abc' }, { fetchImpl: fetchMock }),
      'unauthorized',
      /API Key 无效/,
    );
  });

  it('429 返回限流/额度提示', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(mockResponse(429, { error: 'rate limit' }));
    await expectByokError(
      parseByokMaterial(CONFIG, { text: 'abc' }, { fetchImpl: fetchMock }),
      'rate-limited',
      /请求过于频繁或额度不足/,
    );
  });

  it('网络/CORS 失败给出中文提示', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'));
    await expectByokError(
      parseByokMaterial(CONFIG, { text: 'abc' }, { fetchImpl: fetchMock }),
      'network',
      /CORS|网络请求失败/,
    );
  });

  it('带图片请求返回 400 时提示模型不支持视觉输入', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(mockResponse(400, { error: { message: 'image input not supported' } }));
    await expectByokError(
      parseByokMaterial(
        CONFIG,
        { images: ['data:image/jpeg;base64,AAA'] },
        { fetchImpl: fetchMock },
      ),
      'model-vision',
      /不支持图片视觉输入/,
    );
  });

  it('取消信号已触发时不发送请求并返回 aborted', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const controller = new AbortController();
    controller.abort();
    await expectByokError(
      parseByokMaterial(CONFIG, { text: 'abc' }, { fetchImpl: fetchMock, signal: controller.signal }),
      'aborted',
      /已取消解析/,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('模型返回非 JSON 时抛出 parse-failed；缺少 choices 时抛出 invalid-response', async () => {
    const badContent = vi
      .fn<typeof fetch>()
      .mockResolvedValue(mockResponse(200, completion('这不是 JSON')));
    await expectByokError(
      parseByokMaterial(CONFIG, { text: 'abc' }, { fetchImpl: badContent }),
      'parse-failed',
      /无法解析为资料 JSON/,
    );

    const missingChoices = vi.fn<typeof fetch>().mockResolvedValue(mockResponse(200, { choices: [] }));
    await expectByokError(
      parseByokMaterial(CONFIG, { text: 'abc' }, { fetchImpl: missingChoices }),
      'invalid-response',
      /OpenAI 兼容规范/,
    );
  });
});

describe('media-extract 纯逻辑', () => {
  it('PDF 页码范围默认 1-6，支持逗号与区间并裁剪到总页数', () => {
    expect(parsePageRange('', 20)).toEqual({ ok: true, pages: [1, 2, 3, 4, 5, 6] });
    expect(parsePageRange('1,3-5，3', 20)).toEqual({ ok: true, pages: [1, 3, 4, 5] });
    expect(parsePageRange('8-12', 10)).toEqual({ ok: true, pages: [8, 9, 10] });
    expect(parsePageRange('abc', 10)).toMatchObject({ ok: false });
    expect(parsePageRange('1-30', 60)).toMatchObject({ ok: false });
    expect(parsePageRange('20-25', 10)).toMatchObject({ ok: false });
  });

  it('图片选择校验：仅支持 JPG/PNG/WebP、单张 ≤ 10MB、最多 6 张', () => {
    const tiny = () => new File([new Uint8Array([1, 2, 3])], 'a.jpg', { type: 'image/jpeg' });
    const accepted = validateImageSelection([tiny(), tiny()]);
    expect(accepted.accepted).toHaveLength(2);
    expect(accepted.errors).toHaveLength(0);

    const gif = new File([new Uint8Array([1])], 'a.gif', { type: 'image/gif' });
    expect(validateImageSelection([gif]).errors[0]).toContain('不是支持的图片格式');

    const huge = new File([new Uint8Array([1])], 'huge.png', { type: 'image/png' });
    Object.defineProperty(huge, 'size', { value: 11 * 1024 * 1024 });
    expect(validateImageSelection([huge]).errors[0]).toContain('10MB');

    const seven = Array.from({ length: 7 }, (_, index) =>
      new File([new Uint8Array([1])], `p${index}.webp`, { type: 'image/webp' }),
    );
    const over = validateImageSelection(seven);
    expect(over.accepted).toHaveLength(6);
    expect(over.errors[0]).toContain('最多');
  });
});
