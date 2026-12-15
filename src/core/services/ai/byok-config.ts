import { z } from 'zod';

export type ByokPresetId = 'deepseek' | 'doubao' | 'qwen' | 'custom';

export interface ByokConfig {
  presetId: ByokPresetId;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface ByokPreset {
  id: ByokPresetId;
  label: string;
  baseUrl: string;
  model: string;
  hint: string;
}

/** API Key 仅存 localStorage，不写入 IndexedDB，也不进入资料库或导出备份。 */
export const BYOK_STORAGE_KEY = 'lexideck.byok.config.v1';

const PRESET_DEEPSEEK: ByokPreset = {
  id: 'deepseek',
  label: 'DeepSeek',
  baseUrl: 'https://api.deepseek.com/v1',
  model: 'deepseek-chat',
  hint: '纯文本模型，可解析 PDF 文字提取结果；图片识图请改用通义千问。',
};

const PRESET_DOUBAO: ByokPreset = {
  id: 'doubao',
  label: '豆包（火山方舟）',
  baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
  model: '',
  hint: '模型名请填写火山方舟接入点 ID（ep-…）或模型 ID。',
};

const PRESET_QWEN: ByokPreset = {
  id: 'qwen',
  label: '通义千问',
  baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  model: 'qwen-vl-max',
  hint: '视觉模型，支持图片与 PDF 页面转图识图。',
};

const PRESET_CUSTOM: ByokPreset = {
  id: 'custom',
  label: '自定义 OpenAI 兼容',
  baseUrl: '',
  model: '',
  hint: '填写任意兼容 POST /chat/completions 的接口地址与模型名。',
};

export const BYOK_PRESETS: readonly ByokPreset[] = [
  PRESET_DEEPSEEK,
  PRESET_DOUBAO,
  PRESET_QWEN,
  PRESET_CUSTOM,
];

const ByokConfigSchema = z.object({
  presetId: z.enum(['deepseek', 'doubao', 'qwen', 'custom']),
  baseUrl: z.string(),
  apiKey: z.string(),
  model: z.string(),
});

export function findByokPreset(id: ByokPresetId): ByokPreset {
  return BYOK_PRESETS.find((preset) => preset.id === id) ?? PRESET_DEEPSEEK;
}

export function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

/** 某预设的初始配置：填好推荐 baseUrl 与模型名，API Key 留空由用户填写。 */
export function defaultByokConfig(presetId: ByokPresetId = 'deepseek'): ByokConfig {
  const preset = findByokPreset(presetId);
  return { presetId: preset.id, baseUrl: preset.baseUrl, apiKey: '', model: preset.model };
}

/** localStorage 不可用（无浏览器环境/隐私模式/测试环境）时的内存兜底。 */
let memoryRaw: string | null = null;

function readRaw(): string | null {
  try {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem(BYOK_STORAGE_KEY);
    }
  } catch {
    // 落到内存兜底
  }
  return memoryRaw;
}

function writeRaw(raw: string | null): void {
  memoryRaw = raw;
  try {
    if (typeof window === 'undefined') return;
    if (raw === null) {
      window.localStorage.removeItem(BYOK_STORAGE_KEY);
    } else {
      window.localStorage.setItem(BYOK_STORAGE_KEY, raw);
    }
  } catch {
    // localStorage 不可用时仅保留内存兜底
  }
}

export function loadByokConfig(): ByokConfig | null {
  const raw = readRaw();
  if (raw === null || raw === '') return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  const parsed = ByokConfigSchema.safeParse(data);
  if (!parsed.success) return null;
  return {
    presetId: parsed.data.presetId,
    baseUrl: normalizeBaseUrl(parsed.data.baseUrl),
    apiKey: parsed.data.apiKey.trim(),
    model: parsed.data.model.trim(),
  };
}

export function saveByokConfig(config: ByokConfig): void {
  const normalized: ByokConfig = {
    presetId: config.presetId,
    baseUrl: normalizeBaseUrl(config.baseUrl),
    apiKey: config.apiKey.trim(),
    model: config.model.trim(),
  };
  writeRaw(JSON.stringify(normalized));
}

export function clearByokConfig(): void {
  writeRaw(null);
}

export function isByokConfigured(config: ByokConfig | null): boolean {
  if (config === null) return false;
  return (
    config.apiKey.trim() !== '' &&
    config.model.trim() !== '' &&
    /^https?:\/\//i.test(normalizeBaseUrl(config.baseUrl))
  );
}
