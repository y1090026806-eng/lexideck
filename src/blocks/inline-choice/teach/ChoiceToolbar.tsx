import type { ReactNode } from 'react';

export interface ChoiceToolbarProps {
  scoreText: string;
  correctCount: number;
  totalCount: number;
  hasScore: boolean;
  onGrade: () => void;
  onReveal: () => void;
  onReset: () => void;
}

const BUTTON_BASE =
  'inline-flex items-center justify-center rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400';

/**
 * Toolbar for inline-choice: 批改 / 显示答案 / 重置, plus the `答对 x/y` score
 * badge which only appears once grading (or revealing) has happened.
 */
export function ChoiceToolbar({
  scoreText,
  correctCount,
  totalCount,
  hasScore,
  onGrade,
  onReveal,
  onReset,
}: ChoiceToolbarProps): ReactNode {
  return (
    <div data-testid="choice-toolbar" className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        data-testid="choice-grade"
        onClick={onGrade}
        className={`${BUTTON_BASE} bg-slate-900 text-white hover:bg-slate-700`}
      >
        批改
      </button>
      <button
        type="button"
        data-testid="choice-reveal"
        onClick={onReveal}
        className={`${BUTTON_BASE} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}
      >
        显示答案
      </button>
      <button
        type="button"
        data-testid="choice-reset"
        onClick={onReset}
        className={`${BUTTON_BASE} border border-slate-300 bg-white text-slate-600 hover:bg-slate-50`}
      >
        重置
      </button>
      {hasScore ? (
        <span
          role="status"
          data-testid="choice-score"
          data-correct={correctCount}
          data-total={totalCount}
          className="ml-auto rounded-full bg-sky-50 px-2.5 py-1 text-sm font-semibold text-sky-700"
        >
          {scoreText}
        </span>
      ) : null}
    </div>
  );
}
