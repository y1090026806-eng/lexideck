import { BookOpen, RefreshCw, Search, Zap } from 'lucide-react';
import type { ReactNode } from 'react';

export interface LibraryEmptyStateProps {
  onQuickPaste: () => void;
  onAiIngest: () => void;
}

/** Friendly empty-library guide with the two ingest entry points. */
export function LibraryEmptyState({
  onQuickPaste,
  onAiIngest,
}: LibraryEmptyStateProps): ReactNode {
  return (
    <section
      data-testid="library-empty"
      className="mt-6 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-sky-50 text-sky-600">
        <BookOpen className="h-6 w-6" aria-hidden="true" />
      </span>
      <h2 className="mt-4 text-lg font-semibold text-slate-900">资料库还是空的</h2>
      <p className="mt-1.5 max-w-md text-sm leading-6 text-slate-500">
        把今天的练习贴进来，30 秒就能生成一份可讲评的资料；也可以走免费 AI 轨道，生成带解析的精讲结构。
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          data-testid="library-empty-quick"
          onClick={onQuickPaste}
          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <Zap className="h-4 w-4" aria-hidden="true" />
          极速贴文上课 (30s)
        </button>
        <button
          type="button"
          data-testid="library-empty-ai"
          onClick={onAiIngest}
          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2 text-sm font-medium text-sky-700 hover:bg-sky-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          免费 AI 精讲导入
        </button>
      </div>
    </section>
  );
}

export interface LibraryNoResultsProps {
  keyword: string;
  /** Label of the active source filter, or '' when the filter is "all". */
  sourceLabel: string;
  onClearFilters: () => void;
  onQuickPaste: () => void;
}

/** Shown when the library has materials but none match the current filters. */
export function LibraryNoResults({
  keyword,
  sourceLabel,
  onClearFilters,
  onQuickPaste,
}: LibraryNoResultsProps): ReactNode {
  const parts: string[] = [];
  const trimmedKeyword = keyword.trim();
  if (trimmedKeyword !== '') {
    parts.push(`关键词「${trimmedKeyword}」`);
  }
  if (sourceLabel !== '' && sourceLabel !== '全部') {
    parts.push(`来源「${sourceLabel}」`);
  }
  const detail =
    parts.length > 0
      ? `没有找到符合 ${parts.join('、')} 的资料。`
      : '没有找到符合条件的资料。';
  return (
    <section
      data-testid="library-no-results"
      className="mt-6 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        <Search className="h-6 w-6" aria-hidden="true" />
      </span>
      <h2 className="mt-4 text-base font-semibold text-slate-900">没有找到匹配的资料</h2>
      <p className="mt-1.5 max-w-md text-sm leading-6 text-slate-500">
        {detail}试试缩短关键词，或把来源筛选切回“全部”；也可以直接新建一份资料。
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          data-testid="clear-filters"
          onClick={onClearFilters}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          清除筛选
        </button>
        <button
          type="button"
          data-testid="library-no-results-quick"
          onClick={onQuickPaste}
          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-sm font-medium text-white hover:bg-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <Zap className="h-4 w-4" aria-hidden="true" />
          极速贴文新建资料
        </button>
      </div>
    </section>
  );
}
