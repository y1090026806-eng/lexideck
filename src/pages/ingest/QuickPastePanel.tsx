import { useState } from 'react';
import type { ReactNode } from 'react';
import { AlertTriangle, FileText, Rocket, Wrench } from 'lucide-react';
import { useStorage } from '../../app/storage-context';
import { useAppStore } from '../../app/useAppStore';
import { MaterialSchema } from '../../core/schema';
import type { Material } from '../../core/schema';
import { buildQuickPasteMaterial } from '../../core/services/ingest/quick-paste';
import { SOURCE_OPTIONS, formatZodIssues } from './utils';
import type { SourceType } from './utils';

export interface QuickPastePanelProps {
  /** Open the quick-edit workbench for an already-saved material. */
  onEdit: (material: Material) => void;
}

const PRIMARY_BUTTON =
  'inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50';
const SECONDARY_BUTTON =
  'inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

export function QuickPastePanel({ onEdit }: QuickPastePanelProps): ReactNode {
  const storage = useStorage();
  const upsertMaterial = useAppStore((state) => state.upsertMaterial);
  const openMaterial = useAppStore((state) => state.openMaterial);
  const [title, setTitle] = useState('');
  const [sourceType, setSourceType] = useState<SourceType>('custom');
  const [englishText, setEnglishText] = useState('');
  const [chineseText, setChineseText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'teach' | 'edit' | null>(null);

  const build = (): Material | null => {
    let candidate: Material;
    try {
      candidate = buildQuickPasteMaterial({
        title,
        sourceType,
        englishText,
        ...(chineseText.trim() === '' ? {} : { chineseText }),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      return null;
    }
    const checked = MaterialSchema.safeParse(candidate);
    if (!checked.success) {
      setError(`校验失败：${formatZodIssues(checked.error).map((issue) => issue.message).join('；')}`);
      return null;
    }
    return checked.data;
  };

  const handleBuild = async (mode: 'teach' | 'edit'): Promise<void> => {
    if (busy !== null) return;
    setError(null);
    const material = build();
    if (material === null) return;
    setBusy(mode);
    try {
      await storage.saveMaterial(material);
      upsertMaterial(material);
      if (mode === 'teach') {
        openMaterial(material.id);
      } else {
        onEdit(material);
      }
    } catch (cause) {
      setError(`保存失败：${cause instanceof Error ? cause.message : String(cause)}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <FileText size={16} aria-hidden="true" />
          极速贴文轨（30 秒开讲）
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          不调用 AI、不联网：粘贴英文原文（可选中文译文），本地按空行切分为自然段，立即生成只含「原文精读」积木的阅读材料。可先进入快校台微调，或直接进入讲评台。
        </p>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="quick-title" className="block text-xs font-medium text-slate-600">
              资料标题 <span className="text-red-500">*</span>
            </label>
            <input
              id="quick-title"
              data-testid="quick-title"
              type="text"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setError(null);
              }}
              placeholder="如：2026 届高三一模阅读理解 A 篇"
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="quick-source" className="block text-xs font-medium text-slate-600">
              来源
            </label>
            <select
              id="quick-source"
              data-testid="quick-source"
              value={sourceType}
              onChange={(event) => {
                setSourceType(event.target.value as SourceType);
                setError(null);
              }}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-sky-500 focus:outline-none"
            >
              {SOURCE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3">
          <label htmlFor="quick-english" className="block text-xs font-medium text-slate-600">
            英文正文 <span className="text-red-500">*</span>
            <span className="ml-1 font-normal text-slate-400">（按空行分段，段内换行保留为同一段）</span>
          </label>
          <textarea
            id="quick-english"
            data-testid="quick-english"
            value={englishText}
            onChange={(event) => {
              setEnglishText(event.target.value);
              setError(null);
            }}
            rows={9}
            spellCheck={false}
            placeholder={'Paste the English passage here.\n\nLeave a blank line between paragraphs.'}
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm leading-relaxed text-slate-800 focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div className="mt-3">
          <label htmlFor="quick-chinese" className="block text-xs font-medium text-slate-600">
            中文译文 <span className="font-normal text-slate-400">（可选，按空行与英文段落一一对应）</span>
          </label>
          <textarea
            id="quick-chinese"
            data-testid="quick-chinese"
            value={chineseText}
            onChange={(event) => {
              setChineseText(event.target.value);
              setError(null);
            }}
            rows={5}
            placeholder="可选：粘贴中文译文；不填则只生成英文段落，讲评时再补充。"
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm leading-relaxed text-slate-800 focus:border-sky-500 focus:outline-none"
          />
        </div>

        {error !== null ? (
          <div
            data-testid="quick-error"
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            data-testid="quick-build-edit"
            disabled={busy !== null}
            onClick={() => void handleBuild('edit')}
            className={SECONDARY_BUTTON}
          >
            <Wrench size={15} aria-hidden="true" />
            {busy === 'edit' ? '生成中…' : '生成并进入快校台'}
          </button>
          <button
            type="button"
            data-testid="quick-build"
            disabled={busy !== null}
            onClick={() => void handleBuild('teach')}
            className={PRIMARY_BUTTON}
          >
            <Rocket size={15} aria-hidden="true" />
            {busy === 'teach' ? '生成中…' : '生成并进入讲评台'}
          </button>
        </div>
      </div>
    </div>
  );
}
