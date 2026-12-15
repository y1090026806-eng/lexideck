import { useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, ReactNode } from 'react';
import { AlertTriangle, FileText, Image as ImageIcon, Loader2, PlugZap, Upload, X } from 'lucide-react';
import type { Material } from '../../core/schema';
import {
  defaultByokConfig,
  findByokPreset,
  isByokConfigured,
  loadByokConfig,
} from '../../core/services/ai/byok-config';
import type { ByokConfig } from '../../core/services/ai/byok-config';
import { ByokError, parseByokMaterial } from '../../core/services/ai/byok-client';
import type { ByokStage } from '../../core/services/ai/byok-client';
import {
  API_FILE_ACCEPT,
  DEFAULT_PDF_RANGE,
  MAX_IMAGE_COUNT,
  MAX_PDF_BYTES,
  compressImageFile,
  extractPdfText,
  isPdfFile,
  renderPdfPagesToImages,
  validateImageSelection,
} from '../../core/services/ingest/media-extract';
import { PROMPT_PRESETS } from '../../core/services/ingest/prompt-builder';
import type { PromptPresetId } from '../../core/services/ingest/prompt-builder';
import { ApiSettingsModal } from '../shared/ApiSettingsModal';
import { formatFileSize } from './JsonFileDropzone';
import type { JsonFileInfo } from './JsonFileDropzone';

export interface ApiImportPanelProps {
  onParsed: (material: Material, warnings: string[], sourceFile?: JsonFileInfo) => void;
  /** Switch back to one of the free tracks. */
  onSelectTab: (tab: 'ai' | 'quick') => void;
}

type PanelStage = 'idle' | ByokStage;

const STAGE_LABELS: Record<ByokStage, string> = {
  extracting: '正在读取并压缩所选的图片 / PDF…',
  requesting: '正在请求模型解析素材…',
  parsing: '正在校验并整理模型返回的 JSON…',
};

const INPUT_CLASS =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-sky-500 focus:outline-none';
const PRIMARY_BUTTON =
  'inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-not-allowed disabled:opacity-50';
const SECONDARY_BUTTON =
  'inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-not-allowed disabled:opacity-50';

/**
 * BYOK API 直连导入面板：未配置 API Key 时只展示配置/切回免费轨引导；
 * 已配置时上传图片或 PDF，经纯前端提取后调用用户自备的 OpenAI 兼容接口，
 * 模型输出复用 parseAiMaterial 校验，成功后进入现有 QuickEditWorkbench。
 */
export function ApiImportPanel({ onParsed, onSelectTab }: ApiImportPanelProps): ReactNode {
  const [config, setConfig] = useState<ByokConfig | null>(() => loadByokConfig());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [presetId, setPresetId] = useState<PromptPresetId>('mixed');
  const [images, setImages] = useState<File[]>([]);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pageRange, setPageRange] = useState(DEFAULT_PDF_RANGE);
  const [renderPdfPages, setRenderPdfPages] = useState(false);
  const [stage, setStage] = useState<PanelStage>('idle');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const configured = isByokConfigured(config);
  const busy = stage !== 'idle';

  const handleFileList = (list: FileList | readonly File[]): void => {
    const incoming = Array.from(list);
    if (incoming.length === 0) return;
    setError(null);
    setMessage(null);
    const pdfs = incoming.filter((file) => isPdfFile(file));
    if (pdfs.length > 0) {
      if (incoming.length > 1) {
        setError('图片与 PDF 请分开解析：一次只选择图片或一个 PDF 文件。');
        return;
      }
      const pdf = pdfs[0];
      if (pdf === undefined) return;
      if (pdf.size > MAX_PDF_BYTES) {
        setError(`${pdf.name} 超过 30MB 上限。`);
        return;
      }
      setPdfFile(pdf);
      setImages([]);
      return;
    }
    const checked = validateImageSelection(incoming);
    if (checked.errors.length > 0) setError(checked.errors.join(' '));
    if (checked.accepted.length === 0) return;
    const merged = [...images, ...checked.accepted];
    if (merged.length > MAX_IMAGE_COUNT) {
      setError(`单次最多使用 ${MAX_IMAGE_COUNT} 张图片，超出部分已忽略。`);
      setImages(merged.slice(0, MAX_IMAGE_COUNT));
    } else {
      setImages(merged);
    }
    setPdfFile(null);
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>): void => {
    if (event.target.files !== null) handleFileList(event.target.files);
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault();
    if (busy) return;
    handleFileList(event.dataTransfer.files);
  };

  const removeImage = (index: number): void => {
    setImages((previous) => previous.filter((_, itemIndex) => itemIndex !== index));
  };

  const handleStart = async (): Promise<void> => {
    if (config === null || !configured) {
      setError('请先配置 API Key。');
      return;
    }
    if (busy) return;
    if (images.length === 0 && pdfFile === null) {
      setError('请先选择图片（JPG / PNG / WebP，最多 6 张）或一个 PDF 文件。');
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setError(null);
    setMessage(null);
    const onStage = (next: ByokStage): void => setStage(next);
    try {
      setStage('extracting');
      let text: string | undefined;
      let imageDataUrls: string[] = [];
      if (pdfFile !== null) {
        if (renderPdfPages) {
          const pages = await renderPdfPagesToImages(pdfFile, pageRange);
          imageDataUrls = pages.map((page) => page.dataUrl);
        } else {
          const extracted = await extractPdfText(pdfFile, pageRange);
          if (extracted.likelyScanned) {
            setError(extracted.warnings[0] ?? '该 PDF 疑似扫描版，请开启「页面转图（视觉识图模式）」后重试。');
            return;
          }
          text = extracted.text;
        }
      } else {
        imageDataUrls = await Promise.all(images.map((file) => compressImageFile(file)));
      }
      if (controller.signal.aborted) {
        throw new ByokError('aborted', '已取消解析。');
      }
      const input = text !== undefined ? { presetId, text } : { presetId, images: imageDataUrls };
      const result = await parseByokMaterial(config, input, {
        signal: controller.signal,
        onStage,
      });
      abortRef.current = null;
      setStage('idle');
      onParsed(result.material, result.warnings);
    } catch (cause) {
      if (cause instanceof ByokError && cause.code === 'aborted') {
        setMessage('已取消解析，未产生任何结果。');
      } else if (cause instanceof ByokError) {
        setError(cause.message);
      } else {
        setError(cause instanceof Error ? cause.message : String(cause));
      }
    } finally {
      abortRef.current = null;
      setStage('idle');
    }
  };

  const handleCancel = (): void => {
    abortRef.current?.abort();
  };

  const closeSettings = (): void => {
    setSettingsOpen(false);
    setConfig(loadByokConfig());
  };

  const modal = settingsOpen ? (
    <ApiSettingsModal
      onClose={closeSettings}
      onSaved={(next) => setConfig(next)}
      onCleared={() => setConfig(defaultByokConfig())}
    />
  ) : null;

  if (!configured || config === null) {
    return (
      <section
        data-testid="api-unconfigured"
        aria-label="API 直连未配置引导"
        className="rounded-xl border border-dashed border-slate-300 bg-white p-6"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
            <PlugZap aria-hidden="true" size={18} />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-800">API 直连（拍照 / PDF 解析）</h2>
            <p
              data-testid="api-unconfigured-message"
              className="mt-2 text-sm leading-6 text-slate-600"
            >
              尚未配置 API Key：本页不会上传任何文件，也不会调用外部接口。请先填写你自备的 OpenAI 兼容 API 配置，或切回免费 AI 粘贴轨。
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="api-open-settings"
                onClick={() => setSettingsOpen(true)}
                className={PRIMARY_BUTTON}
              >
                配置 API Key
              </button>
              <button
                type="button"
                data-testid="api-go-ai"
                onClick={() => onSelectTab('ai')}
                className={SECONDARY_BUTTON}
              >
                切回免费 AI 粘贴轨
              </button>
            </div>
          </div>
        </div>
        {modal}
      </section>
    );
  }

  const presetLabel = findByokPreset(config.presetId).label;
  const totalSelected = images.length + (pdfFile === null ? 0 : 1);

  return (
    <div className="space-y-4">
      <section
        data-testid="api-configured"
        aria-label="API 直连解析"
        className="rounded-xl border border-slate-200 bg-white p-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">API 直连 · 拍照 / PDF 解析</h2>
            <p className="mt-1 text-sm text-slate-500">
              当前配置：{presetLabel} · 模型 {config.model}。上传素材后会把内容发送到你配置的接口，不会上传到 LexiDeck 服务器。
            </p>
          </div>
          <button
            type="button"
            data-testid="api-open-settings"
            onClick={() => setSettingsOpen(true)}
            disabled={busy}
            className={SECONDARY_BUTTON}
          >
            切换 / 修改 API 设置
          </button>
        </div>

        <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
          <label
            htmlFor="api-file-input"
            data-testid="api-dropzone"
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDrop}
            className="flex cursor-pointer flex-col items-center gap-2 text-center"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-sky-600 shadow-sm">
              <Upload size={18} aria-hidden="true" />
            </span>
            <span className="text-sm font-medium text-slate-700">
              点击选择或拖拽图片 / PDF 到这里
            </span>
            <span className="text-xs text-slate-500">
              支持 JPG / PNG / WebP（单张 ≤ 10MB，最多 6 张）或一个 PDF（默认解析第 1-6 页）。
            </span>
          </label>
          <input
            id="api-file-input"
            data-testid="api-file-input"
            type="file"
            accept={API_FILE_ACCEPT}
            multiple
            disabled={busy}
            onChange={handleInputChange}
            className="sr-only"
          />
        </div>

        {totalSelected > 0 ? (
          <ul data-testid="api-file-list" className="mt-3 space-y-1.5">
            {images.map((file, index) => (
              <li key={`${file.name}-${index}`} data-testid={`api-file-item-${index}`} className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700">
                <span className="flex min-w-0 items-center gap-1.5">
                  <ImageIcon size={14} aria-hidden="true" className="shrink-0 text-slate-400" />
                  <span className="truncate">{file.name}</span>
                  <span className="shrink-0 text-slate-400">{formatFileSize(file.size)}</span>
                </span>
                <button type="button" data-testid={`api-remove-file-${index}`} onClick={() => removeImage(index)} disabled={busy} aria-label={`移除图片 ${file.name}`} className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-600 disabled:opacity-50">
                  <X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
            {pdfFile !== null ? (
              <li data-testid="api-pdf-selected" className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700">
                <span className="flex min-w-0 items-center gap-1.5">
                  <FileText size={14} aria-hidden="true" className="shrink-0 text-slate-400" />
                  <span className="truncate">{pdfFile.name}</span>
                  <span className="shrink-0 text-slate-400">{formatFileSize(pdfFile.size)}</span>
                </span>
                <button type="button" data-testid="api-remove-pdf" onClick={() => setPdfFile(null)} disabled={busy} aria-label={`移除 PDF ${pdfFile.name}`} className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-600 disabled:opacity-50">
                  <X size={14} aria-hidden="true" />
                </button>
              </li>
            ) : null}
          </ul>
        ) : null}

        {pdfFile !== null ? (
          <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3">
            <div className="flex flex-wrap items-end gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-600">PDF 页码范围</span>
                <input type="text" data-testid="api-pdf-range-input" value={pageRange}
                  onChange={(event) => setPageRange(event.target.value)} disabled={busy}
                  placeholder={DEFAULT_PDF_RANGE} className={`${INPUT_CLASS} w-32`} />
              </label>
              <label className="flex cursor-pointer items-center gap-2 pb-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  data-testid="api-pdf-render-images"
                  checked={renderPdfPages}
                  onChange={(event) => setRenderPdfPages(event.target.checked)}
                  disabled={busy}
                  className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-400"
                />
                页面转图（视觉识图模式）
              </label>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              默认「智能文字提取」；扫描版 PDF 文字极少时会提示切换为页面转图，需使用支持视觉的模型。
            </p>
          </div>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500">解析题型预设：</span>
          {PROMPT_PRESETS.map((item) => {
            const active = item.id === presetId;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`api-prompt-preset-${item.id}`}
                aria-pressed={active}
                title={item.hint}
                disabled={busy}
                onClick={() => {
                  setPresetId(item.id);
                  setError(null);
                }}
                className={
                  active
                    ? 'rounded-full border border-sky-500 bg-sky-50 px-3 py-1 text-xs font-medium text-sky-700 disabled:opacity-50'
                    : 'rounded-full border border-slate-300 bg-white px-3 py-1 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-50'
                }
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          {busy ? (
            <button
              type="button"
              data-testid="api-cancel"
              onClick={handleCancel}
              className={SECONDARY_BUTTON}
            >
              取消
            </button>
          ) : null}
          <button
            type="button"
            data-testid="api-start"
            onClick={() => void handleStart()}
            disabled={busy || totalSelected === 0}
            className={PRIMARY_BUTTON}
          >
            {busy ? (
              <Loader2 size={15} aria-hidden="true" className="animate-spin" />
            ) : (
              <PlugZap size={15} aria-hidden="true" />
            )}
            {busy ? '正在解析…' : '开始解析'}
          </button>
        </div>

        {busy ? (
          <p
            data-testid="api-status"
            role="status"
            aria-live="polite"
            className="mt-3 flex items-center gap-1.5 text-xs text-sky-700"
          >
            <AlertTriangle size={13} aria-hidden="true" />
            {STAGE_LABELS[stage]}
          </p>
        ) : null}
        {error !== null ? (
          <p
            data-testid="api-error"
            role="alert"
            className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {error}
          </p>
        ) : null}
        {message !== null ? (
          <p data-testid="api-message" role="status" className="mt-3 text-xs text-slate-500">
            {message}
          </p>
        ) : null}
      </section>
      {modal}
    </div>
  );
}
