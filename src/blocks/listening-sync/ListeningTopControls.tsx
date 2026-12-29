import type { ReactNode } from 'react';
import type { ListeningView } from './useListeningFocus';

export interface ListeningTopControlsProps {
  view: ListeningView;
  onViewChange: (view: ListeningView) => void;
  revealAll: boolean;
  onToggleRevealAll: () => void;
  onReset: () => void;
  /** When true, the stage bottom dock owns view switching so this bar omits it. */
  hideViewSwitcher?: boolean;
}

const VIEW_OPTIONS: ReadonlyArray<{ view: ListeningView; label: string; testId: string }> = [
  { view: 'both', label: '题目 + 原文对照', testId: 'listening-view-both' },
  { view: 'blind', label: '盲听（只看题目）', testId: 'listening-view-blind' },
  { view: 'passage', label: '只看原文', testId: 'listening-view-passage' },
];

/**
 * Listening-specific classroom controls: the three view states (side-by-side,
 * blind listening, passage only), the block-level answer reveal and the reset
 * that collapses every locally opened answer panel.
 */
export function ListeningTopControls({
  view,
  onViewChange,
  revealAll,
  onToggleRevealAll,
  onReset,
  hideViewSwitcher = false,
}: ListeningTopControlsProps): ReactNode {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {hideViewSwitcher ? null : (
        <div
          role="group"
          aria-label="听力视图切换"
          className="inline-flex overflow-hidden rounded-md border border-slate-300 bg-white"
        >
          {VIEW_OPTIONS.map((option) => {
            const active = view === option.view;
            return (
              <button
                key={option.view}
                type="button"
                data-testid={option.testId}
                aria-pressed={active}
                onClick={() => onViewChange(option.view)}
                className={`px-2 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      )}

      <button
        type="button"
        data-testid="listening-reveal"
        aria-pressed={revealAll}
        onClick={onToggleRevealAll}
        className={`rounded-md border px-2 py-1 text-xs font-medium ${
          revealAll
            ? 'border-emerald-400 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
            : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
        }`}
      >
        {revealAll ? '收起答案' : '显示答案'}
      </button>

      <button
        type="button"
        data-testid="listening-reset"
        onClick={onReset}
        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
      >
        重置
      </button>
    </div>
  );
}
