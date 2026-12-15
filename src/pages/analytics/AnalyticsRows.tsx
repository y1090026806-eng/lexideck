import type { ReactNode } from 'react';
import { getKnowledgeTagLabel } from '../../blocks/shared/labels';
import type { KnowledgeStat } from '../../core/services/analytics/memory-engine';

export function EmptyHint({ text }: { text: string }): ReactNode {
  return (
    <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-500">
      {text}
    </p>
  );
}

export function formatDate(timestamp: number): string {
  const date = new Date(timestamp);
  const pad2 = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function KnowledgeRow({ stat }: { stat: KnowledgeStat }): ReactNode {
  const width = (count: number): string =>
    stat.total === 0 ? '0%' : `${Math.round((count / stat.total) * 100)}%`;
  return (
    <li
      data-testid={`knowledge-row-${stat.knowledgeTag}`}
      className="rounded-xl border border-slate-200 bg-white px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-slate-800">
          {getKnowledgeTagLabel(stat.knowledgeTag)}
        </span>
        <span className="text-xs text-slate-500">共 {stat.total} 题</span>
        <span className="ml-auto text-xs font-medium text-rose-600">
          风险分 {stat.riskScore.toFixed(2)}
        </span>
      </div>
      <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
        {stat.critical > 0 ? (
          <span className="bg-red-500" style={{ width: width(stat.critical) }} />
        ) : null}
        {stat.warning > 0 ? (
          <span className="bg-amber-400" style={{ width: width(stat.warning) }} />
        ) : null}
        {stat.mastered > 0 ? (
          <span className="bg-emerald-500" style={{ width: width(stat.mastered) }} />
        ) : null}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-3 text-xs">
        <span className="text-red-600">红色 {stat.critical}</span>
        <span className="text-amber-600">黄色 {stat.warning}</span>
        <span className="text-emerald-600">绿色 {stat.mastered}</span>
        <span className="text-slate-500">
          {stat.averageAccuracyRate !== undefined
            ? `平均得分率 ${stat.averageAccuracyRate}%`
            : '暂无得分率'}
        </span>
      </div>
    </li>
  );
}
