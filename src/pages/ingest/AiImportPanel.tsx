import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { AlertTriangle, ClipboardCopy, ClipboardPaste, Sparkles } from 'lucide-react';
import type { Material } from '../../core/schema';
import { PROMPT_PRESETS, buildPrompt } from '../../core/services/ingest/prompt-builder';
import type { PromptPresetId } from '../../core/services/ingest/prompt-builder';
import { parseAiMaterial } from '../../core/services/ingest/json-repair';
import { JsonFileDropzone } from './JsonFileDropzone';
import type { JsonFileInfo } from './JsonFileDropzone';

export interface AiImportPanelProps {
  /** Called with a validated material and non-blocking warnings; parent opens the quick-edit workbench. */
  onParsed: (material: Material, warnings: string[], sourceFile?: JsonFileInfo) => void;
}

export interface ParseError {
  summary: string;
  items: string[];
}

/** 报错明细默认最多展示 10 条，超出后折叠，避免整屏被字段错误撑爆。 */
export const MAX_VISIBLE_PARSE_ERRORS = 10;

/**
 * 生成报错面板数据：摘要只给字段错误总数，明细按文案精确去重；
 * 语法错误等没有 fieldErrors 的情况保留原始 error 文案。
 */
export function buildParseError(error: string, fieldErrors: readonly string[]): ParseError {
  const items = Array.from(new Set(fieldErrors));
  if (items.length === 0) return { summary: error, items: [] };
  return { summary: `校验失败：共 ${items.length} 处字段不符合格式`, items };
}

const COPY_OK = '已复制提示词，去任意 AI 对话粘贴即可。';
const COPY_FAILED = '自动复制失败，请手动选择下方提示词全文复制。';

function legacyCopy(text: string): boolean {
  if (typeof document === 'undefined' || typeof document.execCommand !== 'function') return false;
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  document.body.removeChild(area);
  return copied;
}

const PRIMARY_BUTTON =
  'inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50';

export function AiImportPanel({ onParsed }: AiImportPanelProps): ReactNode {
  const [preset, setPreset] = useState<PromptPresetId>('mixed');
  const [copyStatus, setCopyStatus] = useState<string | null>(null);
  const [raw, setRaw] = useState('');
  const [parseError, setParseError] = useState<ParseError | null>(null);
  const [showAllErrors, setShowAllErrors] = useState(false);
  const [parsing, setParsing] = useState(false);
  const promptText = useMemo(() => buildPrompt(preset), [preset]);

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(promptText);
      setCopyStatus(COPY_OK);
    } catch {
      setCopyStatus(legacyCopy(promptText) ? COPY_OK : COPY_FAILED);
    }
  };

  /** 解析任意来源的原始文本（手动粘贴或本地文件）；失败时保留文本并展示统一错误面板。 */
  const parseText = (text: string, sourceFile?: JsonFileInfo): void => {
    setParseError(null);
    setShowAllErrors(false);
    const result = parseAiMaterial(text);
    if (result.ok) {
      if (sourceFile === undefined) {
        onParsed(result.material, result.warnings);
      } else {
        onParsed(result.material, result.warnings, sourceFile);
      }
      return;
    }
    setParseError(buildParseError(result.error, result.fieldErrors));
  };

  const handleParse = (): void => {
    parseText(raw);
  };

  const handleFileText = (text: string, file: File): void => {
    setRaw(text);
    parseText(text, { name: file.name, size: file.size });
  };

  const errorItems = parseError?.items ?? [];
  const visibleErrorItems = showAllErrors
    ? errorItems
    : errorItems.slice(0, MAX_VISIBLE_PARSE_ERRORS);

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-base font-semibold text-slate-900">免费 AI 粘贴轨</h2>
        <p className="mt-1 text-sm text-slate-500">
          复制提示词到你常用的 AI 对话，粘贴试卷或文章，把返回的 JSON 贴回下方即可。本页不发起任何网络请求，也不保存 API Key。
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500">题型预设：</span>
          {PROMPT_PRESETS.map((item) => {
            const active = item.id === preset;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`prompt-preset-${item.id}`}
                aria-pressed={active}
                title={item.hint}
                onClick={() => {
                  setPreset(item.id);
                  setCopyStatus(null);
                }}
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

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="copy-prompt"
            onClick={() => void handleCopy()}
            className={PRIMARY_BUTTON}
          >
            <ClipboardCopy size={15} aria-hidden="true" />
            复制提示词
          </button>
          <span className="text-xs text-slate-500">
            {PROMPT_PRESETS.find((item) => item.id === preset)?.hint}
          </span>
        </div>
        {copyStatus !== null ? (
          <p
            data-testid="copy-status"
            role="status"
            aria-live="polite"
            className={
              copyStatus === COPY_OK ? 'mt-2 text-xs text-emerald-700' : 'mt-2 text-xs text-amber-700'
            }
          >
            {copyStatus}
          </p>
        ) : null}

        <details className="mt-3">
          <summary className="cursor-pointer text-xs font-medium text-slate-500">展开提示词全文</summary>
          <pre
            data-testid="prompt-preview"
            className="mt-2 max-h-64 overflow-auto rounded-md border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed whitespace-pre-wrap text-slate-700"
          >
            {promptText}
          </pre>
        </details>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Sparkles size={16} aria-hidden="true" />
          粘贴 AI 返回的 JSON
        </h3>
        <p className="mt-1 text-sm text-slate-500">
          支持带 markdown 代码块或前后说明文字的输出；解析后会进入 1 分钟快校台，不会直接写入资料库。
        </p>
        <div className="mt-3">
          <JsonFileDropzone onFileText={handleFileText} onParsingChange={setParsing} />
        </div>
        <label htmlFor="ai-raw-input" className="sr-only">
          AI 返回的 JSON
        </label>
        <textarea
          id="ai-raw-input"
          data-testid="ai-raw-input"
          value={raw}
          onChange={(event) => {
            setRaw(event.target.value);
            setParseError(null);
            setShowAllErrors(false);
          }}
          rows={9}
          spellCheck={false}
          placeholder={'把 AI 返回的 JSON 粘贴到这里，例如：\n{ "title": "…", "blocks": [ … ] }'}
          className="mt-3 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-slate-800 focus:border-sky-500 focus:outline-none"
        />
        {parseError !== null ? (
          <div
            data-testid="parse-error"
            role="alert"
            className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            <p
              data-testid="parse-error-summary"
              className="flex items-center gap-2 font-semibold"
            >
              <AlertTriangle size={15} aria-hidden="true" />
              <span>{parseError.summary}</span>
            </p>
            {errorItems.length > 0 ? (
              <>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-xs">
                  {visibleErrorItems.map((item, index) => (
                    <li key={`${index}-${item}`} data-testid={`parse-error-item-${index}`}>
                      {item}
                    </li>
                  ))}
                </ul>
                {errorItems.length > MAX_VISIBLE_PARSE_ERRORS ? (
                  <button
                    type="button"
                    data-testid="parse-error-toggle"
                    aria-expanded={showAllErrors}
                    onClick={() => setShowAllErrors((value) => !value)}
                    className="mt-1 text-xs font-medium text-red-700 underline hover:text-red-800"
                  >
                    {showAllErrors ? '收起错误明细' : `展开全部 ${errorItems.length} 条错误`}
                  </button>
                ) : null}
              </>
            ) : null}
          </div>
        ) : null}
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            data-testid="parse-ai-material"
            onClick={handleParse}
            disabled={raw.trim() === '' || parsing}
            className={PRIMARY_BUTTON}
          >
            <ClipboardPaste size={15} aria-hidden="true" />
            解析并进入快校台
          </button>
        </div>
        {raw.trim() === '' && !parsing ? (
          <p data-testid="parse-hint" className="mt-2 text-right text-xs text-slate-400">
            请先粘贴 AI 返回的 JSON 内容，或选择 / 拖入 .json 文件。
          </p>
        ) : null}
      </div>
    </div>
  );
}
