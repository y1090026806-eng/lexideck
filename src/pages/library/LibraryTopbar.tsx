import { BarChart3, FolderSync, Library, Settings, Sparkles, Zap } from 'lucide-react';
import type { ReactNode } from 'react';
import { ClassSwitcher } from '../shared/ClassSwitcher';

export interface LibraryTopbarProps {
  onQuickPaste: () => void;
  onAiIngest: () => void;
  onOpenApiSettings: () => void;
  onOpenAnalytics: () => void;
  onOpenSync?: () => void;
  syncBadge?: { kind: 'file-server' | 'pending'; count?: number } | null;
}

/**
 * Library top bar: brand, class switcher and the two entry points into the
 * free ingest track (30-second quick paste or structured AI JSON import).
 */
export function LibraryTopbar({
  onQuickPaste,
  onAiIngest,
  onOpenApiSettings,
  onOpenAnalytics,
  onOpenSync,
  syncBadge,
}: LibraryTopbarProps): ReactNode {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-600 text-white">
            <Library className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-bold leading-5 tracking-tight text-slate-900">LexiDeck</p>
            <p className="mt-0.5 text-xs text-slate-500">讲评与学情记忆工作台</p>
          </div>
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <ClassSwitcher allowCreate />
          {onOpenSync !== undefined ? (
            <button
              type="button"
              data-testid="open-sync-modal"
              onClick={onOpenSync}
              className="relative inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <FolderSync className="h-4 w-4" aria-hidden="true" />
              同步 / 带课
              {syncBadge?.kind === 'file-server' ? (
                <span
                  title="已接入本地文件库自动落盘"
                  className="h-2 w-2 rounded-full bg-emerald-500"
                  aria-label="已落盘"
                />
              ) : null}
              {syncBadge?.kind === 'pending' && (syncBadge.count ?? 0) > 0 ? (
                <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-amber-800">
                  {syncBadge.count}
                </span>
              ) : null}
            </button>
          ) : null}
          <button
            type="button"
            data-testid="open-analytics"
            onClick={onOpenAnalytics}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            学情与备份
          </button>
          <button
            type="button"
            data-testid="open-api-settings"
            onClick={onOpenApiSettings}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            API 设置
          </button>
          <button
            type="button"
            data-testid="open-quick-paste"
            onClick={onQuickPaste}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-sm font-medium text-white hover:bg-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <Zap className="h-4 w-4" aria-hidden="true" />
            极速贴文上课 (30s)
          </button>
          <button
            type="button"
            data-testid="open-ai-ingest"
            onClick={onAiIngest}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm font-medium text-sky-700 hover:bg-sky-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            免费 AI 精讲导入
          </button>
        </div>
      </div>
    </header>
  );
}
