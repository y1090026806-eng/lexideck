import { BookOpen, Clock, PackageCheck, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Material } from '../../core/schema';
import { SOURCE_TYPE_LABELS, formatUpdatedAt } from '../shared/material-labels';
import { materialBlockLabels } from './library-utils';

export interface MaterialCardProps {
  material: Material;
  /** This card is showing its inline delete confirmation. */
  pendingDelete: boolean;
  /** The confirmed delete for this card is in flight. */
  deleting: boolean;
  onStartTeach: (material: Material) => void;
  onExportLesson?: (material: Material) => void;
  onRequestDelete: (material: Material) => void;
  onCancelDelete: (material: Material) => void;
  onConfirmDelete: (material: Material) => void;
}

/**
 * One library card. Delete uses an inline alertdialog (never `window.confirm`)
 * and spells out exactly what is removed and what long-term memory survives.
 */
export function MaterialCard({
  material,
  pendingDelete,
  deleting,
  onStartTeach,
  onExportLesson,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}: MaterialCardProps): ReactNode {
  const blockLabels = materialBlockLabels(material);
  const confirmTitleId = `delete-title-${material.id}`;
  return (
    <li
      data-testid={`material-card-${material.id}`}
      className="flex flex-col rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm transition-all hover:border-sky-200 hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 break-words text-base font-semibold leading-6 text-slate-900">
          {material.title}
        </h2>
        <span
          data-testid={`material-source-${material.id}`}
          className="shrink-0 rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700"
        >
          {SOURCE_TYPE_LABELS[material.sourceType]}
        </span>
      </div>
      <div
        data-testid={`material-blocks-${material.id}`}
        className="mt-2.5 flex flex-wrap items-center gap-1.5"
      >
        {blockLabels.length > 0 ? (
          blockLabels.map((label) => (
            <span
              key={label}
              className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600"
            >
              {label}
            </span>
          ))
        ) : (
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">暂无积木</span>
        )}
        {material.tags.map((tag) => (
          <span
            key={tag}
            className="rounded-full border border-slate-200 px-1.5 py-0.5 text-xs text-slate-500"
          >
            #{tag}
          </span>
        ))}
      </div>
      <p
        data-testid={`material-updated-${material.id}`}
        className="mt-3 flex items-center gap-1.5 text-xs text-slate-500"
      >
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
        更新于 {formatUpdatedAt(material.updatedAt)}
      </p>
      {pendingDelete ? (
        <div
          role="alertdialog"
          aria-labelledby={confirmTitleId}
          className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3"
        >
          <p id={confirmTitleId} className="text-sm font-medium text-red-800">
            确认删除《{material.title}》？
          </p>
          <p className="mt-1 text-xs leading-5 text-red-700">
            删除后不可恢复。将清理该资料的媒体与批注，但保留本班长期查词与错题记忆。
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid={`confirm-delete-${material.id}`}
              disabled={deleting}
              onClick={() => onConfirmDelete(material)}
              className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {deleting ? '删除中…' : '确认删除'}
            </button>
            <button
              type="button"
              data-testid={`cancel-delete-${material.id}`}
              disabled={deleting}
              onClick={() => onCancelDelete(material)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              取消
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-auto flex items-center gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            data-testid={`start-teach-${material.id}`}
            onClick={() => onStartTeach(material)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            开始讲评
          </button>
          {onExportLesson !== undefined ? (
            <button
              type="button"
              data-testid={`export-lesson-${material.id}`}
              title="导出本课随身包（发微信/拷U盘带去教室）"
              aria-label={`导出《${material.title}》随身包`}
              onClick={() => onExportLesson(material)}
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:border-sky-200 hover:bg-sky-50 hover:text-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <PackageCheck className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
          <button
            type="button"
            data-testid={`delete-material-${material.id}`}
            onClick={() => onRequestDelete(material)}
            className="inline-flex items-center gap-1 rounded-xl border border-transparent px-2.5 py-2 text-xs font-medium text-slate-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            删除
          </button>
        </div>
      )}
    </li>
  );
}
