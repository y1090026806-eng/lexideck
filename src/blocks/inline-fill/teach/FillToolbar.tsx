import type { ReactNode } from 'react';
import { formatFillScore } from '../grading';

export interface FillToolbarProps {
  graded: boolean;
  correctCount: number;
  total: number;
  onGrade: () => void;
  onReveal: () => void;
  onReset: () => void;
}

const BASE_BUTTON =
  'inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400';

/** Toolbar for inline-fill: 批改 / 显示答案 / 重置 + score after grading. */
export function FillToolbar({
  graded,
  correctCount,
  total,
  onGrade,
  onReveal,
  onReset,
}: FillToolbarProps): ReactNode {
  const allCorrect = graded && total > 0 && correctCount === total;
  return (
    <div
      data-testid="fill-toolbar"
      className="flex flex-wrap items-center gap-2"
      role="toolbar"
      aria-label="语法填空操作"
    >
      <button
        type="button"
        data-testid="fill-grade"
        onClick={onGrade}
        className={`${BASE_BUTTON} border-slate-300 bg-white text-slate-700 hover:border-amber-400 hover:text-amber-700`}
      >
        批改
      </button>
      <button
        type="button"
        data-testid="fill-reveal"
        onClick={onReveal}
        className={`${BASE_BUTTON} border-slate-300 bg-white text-slate-700 hover:border-sky-400 hover:text-sky-700`}
      >
        显示答案
      </button>
      <button
        type="button"
        data-testid="fill-reset"
        onClick={onReset}
        className={`${BASE_BUTTON} border-slate-300 bg-white text-slate-700 hover:border-rose-400 hover:text-rose-700`}
      >
        重置
      </button>
      {graded ? (
        <span
          data-testid="fill-score"
          data-correct={correctCount}
          data-total={total}
          role="status"
          className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            allCorrect
              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
              : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
          }`}
        >
          {formatFillScore({ correctCount, total })}
        </span>
      ) : null}
    </div>
  );
}
