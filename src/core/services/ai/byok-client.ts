import type { Material } from '../../schema';
import { parseAiMaterial } from '../ingest/json-repair';
import { buildPrompt } from '../ingest/prompt-builder';
import type { PromptPresetId } from '../ingest/prompt-builder';
import { normalizeBaseUrl } from './byok-config';
import type { ByokConfig } from './byok-config';

export type ByokStage = 'extracting' | 'requesting' | 'parsing';

export type ByokErrorCode =
  | 'not-configured'
  | 'invalid-input'
  | 'unauthorized'
  | 'rate-limited'
  | 'network'
  | 'model-vision'
  | 'http'
  | 'invalid-response'
  | 'parse-failed'
  | 'aborted';

export class ByokError extends Error {
  readonly code: ByokErrorCode;
  readonly detail?: string;

  constructor(code: ByokErrorCode, message: string, detail?: string) {
    super(message);
    this.name = 'ByokError';
    this.code = code;
    if (detail !== undefined) this.detail = detail;
  }
}

export interface ByokRequestInput {
  presetId?: PromptPresetId;
  /** 文字轨道输入（PDF 智能文字提取或直接粘贴的文字）。 */
  text?: string;
  /** 图片轨道输入：data:image/...;base64,... 数组。 */
  images?: readonly string[];
}

export interface ByokRunOptions {
  signal?: AbortSignal;
  /** 真实阶段回调：extracting 由素材提取方触发，客户端负责 requesting → parsing。 */
  onStage?: (stage: ByokStage) => void;
  fetchImpl?: typeof fetch;
}

export interface ByokParseResult {
  material: Material;
  warnings: string[];
}

type UserContent = string | ReadonlyArray<ImageContentPart | TextContentPart>;

interface TextContentPart {
  type: 'text';
  text: string;
}

interface ImageContentPart {
  type: 'image_url';
  image_url: { url: string };
}

interface ChatMessage {
  role: 'system' | 'user';
  content: UserContent;
}

interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  stream: false;
  temperature: number;
}

function buildMessages(input: ByokRequestInput, hasImages: boolean): ChatMessage[] {
  const systemPrompt = buildPrompt(input.presetId ?? 'mixed');
  const text = input.text?.trim() ?? '';
  const userInstruction =
    text === ''
      ? '请解析随附图片中的英语练习素材，严格按系统要求只输出一个 JSON 代码块。'
      : `以下是需要解析的原始练习内容：\n---\n${text}`;
  const userContent: UserContent = hasImages
    ? [
        { type: 'text', text: userInstruction },
        ...(input.images ?? []).map((url): ImageContentPart => ({
          type: 'image_url',
          image_url: { url },
        })),
      ]
    : userInstruction;
  return [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userContent },
  ];
}

function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted === true) return true;
  if (typeof DOMException !== 'undefined' && error instanceof DOMException && error.name === 'AbortError') {
    return true;
  }
  return error instanceof Error && error.name === 'AbortError';
}

function isSignalAborted(signal?: AbortSignal): boolean {
  return signal?.aborted === true;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function parseJsonSafe(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function extractApiErrorDetail(payload: unknown): string | undefined {
  if (typeof payload !== 'object' || payload === null) return undefined;
  const record = payload as Record<string, unknown>;
  const error = record.error;
  if (typeof error === 'string' && error.trim() !== '') return error;
  if (typeof error === 'object' && error !== null) {
    const message = (error as Record<string, unknown>).message;
    if (typeof message === 'string' && message.trim() !== '') return message;
  }
  if (typeof record.message === 'string' && record.message.trim() !== '') return record.message;
  return undefined;
}

function extractCompletionContent(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const choices = (payload as Record<string, unknown>).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const first: unknown = choices[0];
  if (typeof first !== 'object' || first === null) return null;
  const message = (first as Record<string, unknown>).message;
  if (typeof message !== 'object' || message === null) return null;
  const content = (message as Record<string, unknown>).content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    const parts = content.map((part: unknown) => {
      if (typeof part === 'string') return part;
      if (typeof part === 'object' && part !== null) {
        const text = (part as Record<string, unknown>).text;
        if (typeof text === 'string') return text;
      }
      return '';
    });
    const joined = parts.join('');
    return joined === '' ? null : joined;
  }
  return null;
}

/**
 * 调用 OpenAI 兼容的 POST /chat/completions，支持纯文本与多模态 image_url 消息；
 * 模型输出统一送入 parseAiMaterial 校验，产出 Material 与非阻断 warnings。
 */
export async function parseByokMaterial(
  config: ByokConfig,
  input: ByokRequestInput,
  options: ByokRunOptions = {},
): Promise<ByokParseResult> {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const apiKey = config.apiKey.trim();
  const model = config.model.trim();
  if (apiKey === '' || model === '' || !/^https?:\/\//i.test(baseUrl)) {
    throw new ByokError(
      'not-configured',
      '请先在「API 设置」中填写有效的 Base URL、API Key 与模型名。',
    );
  }
  const images = input.images ?? [];
  const text = input.text?.trim() ?? '';
  if (text === '' && images.length === 0) {
    throw new ByokError('invalid-input', '请先提供图片、PDF 或文字素材，再开始解析。');
  }
  if (isSignalAborted(options.signal)) {
    throw new ByokError('aborted', '已取消解析，未发送任何请求。');
  }

  const requestBody: ChatCompletionRequest = {
    model,
    messages: buildMessages(input, images.length > 0),
    stream: false,
    temperature: 0.2,
  };

  options.onStage?.('requesting');
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    throw new ByokError('network', '当前环境不支持网络请求（fetch 不可用）。');
  }

  let response: Response;
  try {
    response = await fetchImpl(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(requestBody),
      signal: options.signal,
    });
  } catch (error) {
    if (isAbortError(error, options.signal)) {
      throw new ByokError('aborted', '已取消解析。');
    }
    throw new ByokError(
      'network',
      '网络请求失败：无法连接该 API 地址（可能是网络不通、地址填写错误或浏览器 CORS 限制）。请检查 Base URL 或更换支持跨域的端点后重试。',
      describeError(error),
    );
  }

  let bodyText = '';
  try {
    bodyText = await response.text();
  } catch {
    if (isSignalAborted(options.signal)) {
      throw new ByokError('aborted', '已取消解析。');
    }
    bodyText = '';
  }

  if (!response.ok) {
    const payload = parseJsonSafe(bodyText);
    const detail = extractApiErrorDetail(payload) ?? bodyText.trim().slice(0, 200);
    const suffix = detail === '' ? '' : `：${detail}`;
    if (response.status === 401 || response.status === 403) {
      throw new ByokError(
        'unauthorized',
        `API Key 无效或没有权限（HTTP ${response.status}）。请在「API 设置」中检查 Key 是否填写正确${suffix}`,
        detail,
      );
    }
    if (response.status === 429) {
      throw new ByokError(
        'rate-limited',
        `请求过于频繁或额度不足（HTTP 429），请稍后重试${suffix}`,
        detail,
      );
    }
    if (images.length > 0 && [400, 404, 415, 422].includes(response.status)) {
      throw new ByokError(
        'model-vision',
        `当前模型可能不支持图片视觉输入（HTTP ${response.status}）。请改用支持视觉的模型（例如 qwen-vl-max），或切回文字/PDF 文字提取模式${suffix}`,
        detail,
      );
    }
    throw new ByokError('http', `接口返回错误（HTTP ${response.status}）${suffix}`, detail);
  }

  const payload = parseJsonSafe(bodyText);
  const content = extractCompletionContent(payload);
  if (content === null || content.trim() === '') {
    throw new ByokError(
      'invalid-response',
      '接口响应格式不符合 OpenAI 兼容规范：缺少 choices[0].message.content。',
    );
  }

  options.onStage?.('parsing');
  const parsed = parseAiMaterial(content);
  if (!parsed.ok) {
    throw new ByokError(
      'parse-failed',
      `模型返回的内容无法解析为资料 JSON：${parsed.error}`,
      parsed.fieldErrors.join('；'),
    );
  }
  return { material: parsed.material, warnings: parsed.warnings };
}
