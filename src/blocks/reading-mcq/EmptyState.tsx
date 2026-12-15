import type { ReactNode } from 'react';

export interface ReadingEmptyStateProps {
  /** True when the block has questions but the onlyDifficult filter hid them all. */
  hasQuestions: boolean;
}

/**
 * Friendly empty state shared by TeachView and PrintView.
 *
 * `hasQuestions` distinguishes "the block has no questions at all" from
 * "onlyDifficult filtered every question away", so the copy tells the teacher
 * what to do next instead of showing a blank pane.
 */
export function ReadingEmptyState({ hasQuestions }: ReadingEmptyStateProps): ReactNode {
  const title = hasQuestions ? '本节暂无错题 🎉' : '本段暂无题目';
  const hint = hasQuestions
    ? '「仅看错题」筛选下没有 🔴 重灾或 🟡 易错题目，关闭筛选即可查看全部题目。'
    : '请先在备课态录入阅读理解题目，再开始讲评。';

  return (
    <div
      data-testid="reading-empty"
      data-empty-reason={hasQuestions ? 'only-difficult' : 'no-questions'}
      className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center"
    >
      <p className="text-sm font-medium text-slate-700">{title}</p>
      <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-slate-500">{hint}</p>
    </div>
  );
}
