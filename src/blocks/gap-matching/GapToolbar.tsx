import type { ReactNode } from 'react';

export interface GapToolbarProps {
  signalsOn: boolean;
  hasGrade: boolean;
  correctCount: number;
  visibleCount: number;
  onGrade: () => void;
  onReveal: () => void;
  onReset: () => void;
  onToggleSignals: () => void;
}

const BASE_BUTTON =
  'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400';

/** Classroom toolbar: 批改 / 显示答案 / 重置 / 衔接信号显影 + score once graded. */
export function GapToolbar({
  signalsOn,
  hasGrade,
  correctCount,
  visibleCount,
  onGrade,
  onReveal,
  onReset,
  onToggleSignals,
}: GapToolbarProps): ReactNode {
  return (
    <div data-testid="gap-toolbar" className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        data-testid="gap-grade"
        onClick={onGrade}
        className={`${BASE_BUTTON} border-sky-500 bg-sky-600 text-white hover:bg-sky-700`}
      >
        批改
      </button>
      <button
        type="button"
        data-testid="gap-reveal"
        onClick={onReveal}
        className={`${BASE_BUTTON} border-emerald-500 bg-white text-emerald-700 hover:bg-emerald-50`}
      >
        显示答案
      </button>
      <button
        type="button"
        data-testid="gap-reset"
        onClick={onReset}
        className={`${BASE_BUTTON} border-slate-300 bg-white text-slate-600 hover:bg-slate-50`}
      >
        重置
      </button>
      <button
        type="button"
        data-testid="gap-signals-toggle"
        aria-pressed={signalsOn}
        onClick={onToggleSignals}
        className={`${BASE_BUTTON} ${
          signalsOn
            ? 'border-amber-500 bg-amber-100 text-amber-900'
            : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
        }`}
      >
        衔接信号显影
      </button>
      {hasGrade ? (
        <span
          data-testid="gap-score"
          role="status"
          className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700"
        >
          答对 {correctCount}/{visibleCount}
        </span>
      ) : null}
    </div>
  );
}
