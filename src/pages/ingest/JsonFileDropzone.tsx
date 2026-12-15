import { useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, ReactNode } from 'react';
import { AlertTriangle, FileText, Upload } from 'lucide-react';

/** 单个文件大小上限：5 MB（5 * 1024 * 1024 bytes）。 */
export const MAX_JSON_FILE_BYTES = 5 * 1024 * 1024;

/** 文件选择框的 accept 列表：扩展名与 MIME 双保险。 */
export const JSON_FILE_ACCEPT = '.json,.txt,application/json,text/plain';

export const JSON_FILE_ERROR_READ = '读取文件失败，请确认文件未损坏后重试。';
export const JSON_FILE_ERROR_EMPTY_DROP = '未检测到文件，请拖入 .json 或 .txt 文件。';
export const JSON_FILE_ERROR_PROCESS = '处理文件内容时出错，请检查后在输入框中手动解析。';

export interface JsonFileInfo {
  name: string;
  size: number;
}

export interface JsonFileDropzoneProps {
  /** 校验并读取成功后回调：文本已按 UTF-8 解码，由父组件回填输入框并触发解析。 */
  onFileText: (text: string, file: File) => void | Promise<void>;
  /** 读取/解析期间通知父组件，便于禁用手动解析等操作。 */
  onParsingChange?: (parsing: boolean) => void;
}

/** 人类可读的文件大小：B / KB / MB，保留一位小数。 */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** 文件信息文案，如 `材料.json · 2.4 KB`。 */
export function formatFileMeta(file: JsonFileInfo): string {
  return `${file.name} · ${formatFileSize(file.size)}`;
}

function hasAcceptedExtension(name: string): boolean {
  const lower = name.trim().toLowerCase();
  return lower.endsWith('.json') || lower.endsWith('.txt');
}

function hasAcceptedMime(type: string | undefined): boolean {
  const mime = (type ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  return mime === 'application/json' || mime === 'text/json' || mime === 'text/plain';
}

/** 扩展名 `.json`/`.txt`（忽略大小写）或 MIME 为 JSON/plain 均视为合法文件。 */
export function isAcceptedJsonFile(file: JsonFileInfo & { type?: string }): boolean {
  return hasAcceptedExtension(file.name) || hasAcceptedMime(file.type);
}

/** 仅做文件级校验（类型/大小），不读取内容；返回中文错误文案，合法时返回 null。 */
export function validateJsonFile(file: JsonFileInfo & { type?: string }): string | null {
  if (!isAcceptedJsonFile(file)) {
    return `仅支持 .json 或 .txt 文件（当前：${file.name || '未命名文件'}）。`;
  }
  if (file.size > MAX_JSON_FILE_BYTES) {
    return `文件过大（${formatFileSize(file.size)}），请选择不超过 5 MB 的 .json 或 .txt 文件。`;
  }
  return null;
}

/** 纯前端读取本地文件：优先 `File.text()`，缺失时回退 `arrayBuffer()` + UTF-8 解码。 */
export async function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  if (typeof file.arrayBuffer === 'function') {
    const buffer = await file.arrayBuffer();
    return new TextDecoder().decode(buffer);
  }
  throw new Error('当前浏览器不支持读取本地文件');
}

/** 多文件拖拽时取第一个通过校验的文件；全部不合法时取第一个，便于给出明确报错。 */
export function pickDropFile(files: ArrayLike<File>): File | null {
  let first: File | null = null;
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    if (file === undefined) continue;
    if (first === null) first = file;
    if (validateJsonFile(file) === null) return file;
  }
  return first;
}

const DROPZONE_IDLE =
  'rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 transition-colors';
const DROPZONE_DRAGGING =
  'rounded-lg border border-dashed border-sky-500 bg-sky-50 p-3 ring-1 ring-sky-200 transition-colors';

export function JsonFileDropzone({ onFileText, onParsingChange }: JsonFileDropzoneProps): ReactNode {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileMeta, setFileMeta] = useState<JsonFileInfo | null>(null);

  const setBusy = (next: boolean): void => {
    setParsing(next);
    onParsingChange?.(next);
  };

  const handleFile = async (file: File): Promise<void> => {
    if (parsing) return;
    const invalid = validateJsonFile(file);
    if (invalid !== null) {
      setFileError(invalid);
      setFileMeta(null);
      return;
    }
    setFileError(null);
    setBusy(true);
    let text: string;
    try {
      text = await readFileText(file);
    } catch {
      setFileMeta(null);
      setFileError(JSON_FILE_ERROR_READ);
      setBusy(false);
      return;
    }
    setFileMeta({ name: file.name, size: file.size });
    try {
      await onFileText(text, file);
    } catch {
      // 解析管道约定返回结果而非抛错；这里兜底避免未处理的 Promise 拒绝。
      setFileError(JSON_FILE_ERROR_PROCESS);
    } finally {
      setBusy(false);
    }
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file !== undefined) void handleFile(file);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    if (!parsing) setDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    setDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setDragging(false);
    if (parsing) return;
    const files = event.dataTransfer?.files;
    if (files === undefined || files === null || files.length === 0) {
      setFileMeta(null);
      setFileError(JSON_FILE_ERROR_EMPTY_DROP);
      return;
    }
    const file = pickDropFile(files);
    if (file !== null) void handleFile(file);
  };

  return (
    <div
      data-testid="json-dropzone"
      data-dragging={dragging ? 'true' : 'false'}
      data-parsing={parsing ? 'true' : 'false'}
      aria-busy={parsing}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={dragging ? DROPZONE_DRAGGING : DROPZONE_IDLE}
    >
      <input
        ref={inputRef}
        id="json-file-input"
        data-testid="json-file-input"
        type="file"
        accept={JSON_FILE_ACCEPT}
        aria-label="选择 .json 或 .txt 文件"
        className="sr-only"
        disabled={parsing}
        onChange={handleInputChange}
      />
      <button
        type="button"
        data-testid="json-file-pick"
        disabled={parsing}
        onClick={() => inputRef.current?.click()}
        className="flex w-full flex-col items-center gap-1 rounded-md px-2 py-1 text-center text-sm text-slate-600 hover:text-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className="flex items-center gap-1.5 font-medium">
          <Upload size={15} aria-hidden="true" />
          拖拽 .json 文件到此处，或点击选择文件
        </span>
        <span className="text-xs text-slate-400">
          支持 .json / .txt，单个文件不超过 5 MB；文件只在本机浏览器读取，不会上传服务器。
        </span>
      </button>
      {fileMeta !== null ? (
        <p
          data-testid="json-file-meta"
          className="mt-2 flex items-center justify-center gap-1.5 text-xs text-slate-600"
        >
          <FileText size={14} aria-hidden="true" />
          <span>{formatFileMeta(fileMeta)}</span>
        </p>
      ) : null}
      {fileError !== null ? (
        <p
          data-testid="json-file-error"
          role="alert"
          className="mt-2 flex items-start gap-1.5 rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-700"
        >
          <AlertTriangle size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>{fileError}</span>
        </p>
      ) : null}
      {parsing ? (
        <p
          data-testid="json-file-parsing"
          role="status"
          aria-live="polite"
          className="mt-2 text-center text-xs text-sky-700"
        >
          正在本机读取并解析文件…
        </p>
      ) : null}
    </div>
  );
}
