import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { getKnowledgeTagLabel } from '../../blocks/shared/labels';
import type { MemoryCallbackResult } from '../../core/services/analytics/callback';

export interface MemoryCallbackPanelProps {
  result: MemoryCallbackResult;
  onClose: () => void;
}

/** Collapsible reminder of cross-material old words and weak knowledge tags. */
export function MemoryCallbackPanel({
  result,
  onClose,
}: MemoryCallbackPanelProps): ReactNode {
  return (
    <aside
      data-testid="memory-callback-panel"
      aria-label="旧词复现提醒"
      className="fixed right-3 top-24 z-20 max-h-[70vh] w-[min(20rem,calc(100vw-1.5rem))] overflow-auto rounded-xl border border-amber-200 bg-white p-3 shadow-lg"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-800">旧词复现</h2>
        <button
          type="button"
          data-testid="memory-callback-close"
          aria-label="关闭旧词复现"
          onClick={onClose}
          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {result.items.length > 0 ? (
        <ul className="mt-2 space-y-2">
          {result.items.map((item) => (
            <li
              key={item.lemma}
              data-testid={`memory-callback-item-${item.lemma}`}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-semibold text-slate-900">{item.lemma}</span>
                <span className="text-xs text-slate-500">历史点击 {item.totalCount} 次</span>
                {item.flaggedAsTricky ? (
                  <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] text-amber-700">
                    星标
                  </span>
                ) : null}
              </div>
              {item.sources.slice(0, 3).map((source, index) => (
                <div
                  key={`${source.materialId}-${source.createdAt}-${index}`}
                  className="mt-1 text-xs text-slate-600"
                >
                  <p className="font-medium text-slate-700">{source.materialTitle}</p>
                  {source.sentence !== '' ? (
                    <p className="mt-0.5">“{source.sentence}”</p>
                  ) : null}
                  {source.contextMeaning !== undefined ? (
                    <p className="mt-0.5 text-slate-500">语境义：{source.contextMeaning}</p>
                  ) : null}
                </div>
              ))}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-slate-500">本篇没有命中历史旧词。</p>
      )}
      {result.weakKnowledge.length > 0 ? (
        <div
          data-testid="memory-callback-weak-tags"
          className="mt-3 border-t border-slate-100 pt-2"
        >
          <h3 className="text-xs font-semibold text-slate-700">本班薄弱考点提醒</h3>
          <ul className="mt-1 space-y-1">
            {result.weakKnowledge.map((stat) => (
              <li
                key={stat.knowledgeTag}
                data-testid={`memory-callback-weak-${stat.knowledgeTag}`}
                className="flex items-center justify-between gap-2 text-xs text-slate-600"
              >
                <span>{getKnowledgeTagLabel(stat.knowledgeTag)}</span>
                <span className="text-rose-600">风险 {stat.riskScore.toFixed(2)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </aside>
  );
}
