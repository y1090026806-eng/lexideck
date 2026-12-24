import type { ReactNode } from 'react';
import type { IStorageAdapter } from '../../core/storage/adapter';

export interface QuarantineNoticeProps {
  storage: IStorageAdapter;
  onOpenAnalytics: () => void;
}

/**
 * Honest warning when list reads skipped corrupted rows. The rows are hidden
 * so class can go on, but they are still stored untouched and travel with the
 * next .zip backup, so nothing is silently lost.
 */
export function QuarantineNotice({ storage, onOpenAnalytics }: QuarantineNoticeProps): ReactNode {
  const count = storage.listQuarantined?.().length ?? 0;
  if (count === 0) return null;
  return (
    <div
      role="alert"
      data-testid="quarantine-notice"
      className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"
    >
      <span className="flex-1">
        检测到 {count} 条本机记录已损坏，已暂时隐藏以保证正常使用。原始数据仍完整保留在本机，没有删除；
        请到“学情统计”导出 .zip 备份，损坏记录会原样附在备份里，便于日后修复。
      </span>
      <button
        type="button"
        data-testid="quarantine-open-analytics"
        onClick={onOpenAnalytics}
        className="rounded-md border border-amber-400 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
      >
        去导出备份
      </button>
    </div>
  );
}
