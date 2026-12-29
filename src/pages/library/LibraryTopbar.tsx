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
 * Library top bar with clear visual hierarchy:
 * - Left: brand badge + primary workspace switcher (资料库 / 学情与备份)
 * - Right: class context | quiet system tools (同步 / API 设置) | primary ingest actions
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
    <header className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-sky-700 text-white shadow-sm">
              <Library className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="leading-tight">
              <p className="text-base font-bold tracking-tight text-slate-900">LexiDeck</p>
              <p className="text-[11px] text-slate-500">讲评与学情工作台</p>
            </div>
          </div>

          <nav
            aria-label="主导航"
            className="hidden items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 sm:inline-flex"
          >
            <span className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 shadow-sm">
              资料库
            </span>
            <button
              type="button"
              data-testid="open-analytics"
              onClick={onOpenAnalytics}
              className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-white/70 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              学情与备份
            </button>
          </nav>
        </div>

        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <ClassSwitcher allowCreate />

          <span aria-hidden="true" className="hidden h-5 w-px bg-slate-200 md:inline-block" />

          <div className="flex items-center gap-1">
            {onOpenSync !== undefined ? (
              <button
                type="button"
                data-testid="open-sync-modal"
                onClick={onOpenSync}
                className="relative inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <FolderSync className="h-3.5 w-3.5" aria-hidden="true" />
                <span>同步 / 带课</span>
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
              data-testid="open-api-settings"
              onClick={onOpenApiSettings}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              <span>API 设置</span>
            </button>
          </div>

          <span aria-hidden="true" className="hidden h-5 w-px bg-slate-200 md:inline-block" />

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="open-ai-ingest"
              onClick={onAiIngest}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              免费 AI 精讲导入
            </button>
            <button
              type="button"
              data-testid="open-quick-paste"
              onClick={onQuickPaste}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              极速贴文上课 (30s)
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
