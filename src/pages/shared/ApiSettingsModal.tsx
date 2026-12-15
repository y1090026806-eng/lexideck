import { useState } from 'react';
import type { ReactNode } from 'react';
import { KeyRound, Settings, X } from 'lucide-react';
import {
  BYOK_PRESETS,
  clearByokConfig,
  defaultByokConfig,
  findByokPreset,
  loadByokConfig,
  normalizeBaseUrl,
  saveByokConfig,
} from '../../core/services/ai/byok-config';
import type { ByokConfig, ByokPresetId } from '../../core/services/ai/byok-config';

export interface ApiSettingsModalProps {
  onClose: () => void;
  onSaved?: (config: ByokConfig) => void;
  onCleared?: () => void;
}

const PRIMARY_BUTTON =
  'inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400';
const SECONDARY_BUTTON =
  'inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400';

const INPUT_CLASS =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-sky-500 focus:outline-none';

function isValidBaseUrl(baseUrl: string): boolean {
  return /^https?:\/\/[^\s]+$/i.test(baseUrl);
}

/**
 * BYOK API 设置弹窗：预设切换、Base URL、API Key、模型名、保存/清空。
 * API Key 只通过 byok-config 写入 localStorage，绝不进入 IndexedDB 或备份导出。
 */
export function ApiSettingsModal({ onClose, onSaved, onCleared }: ApiSettingsModalProps): ReactNode {
  const [initial] = useState<ByokConfig>(() => loadByokConfig() ?? defaultByokConfig());
  const [presetId, setPresetId] = useState<ByokPresetId>(initial.presetId);
  const [baseUrl, setBaseUrl] = useState(initial.baseUrl);
  const [apiKey, setApiKey] = useState(initial.apiKey);
  const [model, setModel] = useState(initial.model);
  const [error, setError] = useState<string | null>(null);
  const preset = findByokPreset(presetId);

  const handlePreset = (nextId: ByokPresetId): void => {
    setPresetId(nextId);
    const next = findByokPreset(nextId);
    setBaseUrl(next.baseUrl);
    setModel(next.model);
    setError(null);
  };

  const handleSave = (): void => {
    const next: ByokConfig = {
      presetId,
      baseUrl: normalizeBaseUrl(baseUrl),
      apiKey: apiKey.trim(),
      model: model.trim(),
    };
    if (!isValidBaseUrl(next.baseUrl)) {
      setError('Base URL 需以 http:// 或 https:// 开头，且不能为空。');
      return;
    }
    if (next.apiKey === '') {
      setError('请填写 API Key。');
      return;
    }
    if (next.model === '') {
      setError('请填写模型名或接入点 ID。');
      return;
    }
    saveByokConfig(next);
    onSaved?.(next);
    onClose();
  };

  const handleClear = (): void => {
    clearByokConfig();
    const defaults = defaultByokConfig(presetId);
    setBaseUrl(defaults.baseUrl);
    setModel(defaults.model);
    setApiKey('');
    setError(null);
    onCleared?.();
  };

  return (
    <div
      data-testid="api-settings-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="api-settings-title"
        data-testid="api-settings-modal"
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="api-settings-title" className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Settings size={17} aria-hidden="true" />
              API 设置
            </h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              API Key 仅保存在本机浏览器（localStorage），不会写入资料库或随备份导出。
            </p>
          </div>
          <button
            type="button"
            data-testid="api-settings-close"
            onClick={onClose}
            aria-label="关闭 API 设置"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X size={17} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4">
          <span className="text-xs font-medium text-slate-500">服务预设：</span>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {BYOK_PRESETS.map((item) => {
              const active = item.id === presetId;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`api-preset-${item.id}`}
                  aria-pressed={active}
                  onClick={() => handlePreset(item.id)}
                  className={
                    active
                      ? 'rounded-full border border-sky-500 bg-sky-50 px-3 py-1 text-xs font-medium text-sky-700'
                      : 'rounded-full border border-slate-300 bg-white px-3 py-1 text-xs text-slate-600 hover:bg-slate-50'
                  }
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          <p data-testid="api-preset-hint" className="mt-1.5 text-xs text-slate-500">
            {preset.hint}
          </p>
        </div>

        <div className="mt-4 space-y-3">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Base URL</span>
            <input
              type="url"
              data-testid="api-base-url"
              value={baseUrl}
              onChange={(event) => {
                setBaseUrl(event.target.value);
                setError(null);
              }}
              placeholder="https://api.example.com/v1"
              className={INPUT_CLASS}
            />
          </label>
          <label className="block">
            <span className="flex items-center gap-1 text-xs font-medium text-slate-600">
              <KeyRound size={12} aria-hidden="true" />
              API Key
            </span>
            <input
              type="password"
              data-testid="api-api-key"
              value={apiKey}
              onChange={(event) => {
                setApiKey(event.target.value);
                setError(null);
              }}
              autoComplete="off"
              spellCheck={false}
              placeholder="sk-..."
              className={INPUT_CLASS}
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">模型名 / 接入点 ID</span>
            <input
              type="text"
              data-testid="api-model"
              value={model}
              onChange={(event) => {
                setModel(event.target.value);
                setError(null);
              }}
              spellCheck={false}
              placeholder="例如 deepseek-chat / qwen-vl-max / ep-xxxx"
              className={INPUT_CLASS}
            />
          </label>
        </div>

        {error !== null ? (
          <p
            data-testid="api-settings-error"
            role="alert"
            className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {error}
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            data-testid="api-settings-clear"
            onClick={handleClear}
            className={SECONDARY_BUTTON}
          >
            清空
          </button>
          <button
            type="button"
            data-testid="api-settings-save"
            onClick={handleSave}
            className={PRIMARY_BUTTON}
          >
            保存
          </button>
        </div>
      </div>
    </div>
  );
}
