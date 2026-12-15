/**
 * Teaching-only presenter capsule: shows the current beat of the shared
 * stepper and mirrors the clicker shortcuts (PageDown / PageUp / Escape)
 * with buttons that work without a remote.
 */
import type { ReactNode } from 'react';
import type { SpotlightSnapshot, StepPhase } from '../../core/registry/step-types';

export interface StepperCapsuleProps {
  snapshot: SpotlightSnapshot;
  onPrev: () => void;
  onNext: () => void;
  onClear: () => void;
}

const PHASE_LABELS: Record<StepPhase, string> = {
  idle: '未开始',
  question: '题目',
  evidence: '原文依据',
  answer: '答案',
};

const CAPSULE_BUTTON =
  'rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-not-allowed disabled:opacity-40';

export function StepperCapsule({ snapshot, onPrev, onNext, onClear }: StepperCapsuleProps): ReactNode {
  const { activeIndex, totalTargets, phase, activeQuestionId } = snapshot;
  const hasTargets = totalTargets > 0;
  const started = activeIndex >= 0 && phase !== 'idle';
  // `stepPrev` from the first question returns to idle, so prev is only
  // unavailable when there is nothing to step back from.
  const atStart = !hasTargets || phase === 'idle';
  const atEnd =
    hasTargets && phase === 'answer' && activeIndex === totalTargets - 1;
  const progress =
    started && hasTargets
      ? `第 ${activeIndex + 1}/${totalTargets} 题 · ${PHASE_LABELS[phase]}`
      : hasTargets
        ? `待命（共 ${totalTargets} 题）`
        : '待命（暂无题目）';

  return (
    <div
      data-testid="stepper-capsule"
      data-phase={phase}
      data-step-index={activeIndex}
      data-step-count={totalTargets}
      data-step-phase={phase}
      data-active-question-id={activeQuestionId ?? ''}
      data-started={started ? 'true' : 'false'}
      className="flex flex-wrap items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 shadow-sm"
    >
      <button
        type="button"
        data-testid="stepper-prev"
        onClick={onPrev}
        disabled={atStart}
        aria-label="上一步"
        title="上一步（PageUp / ←）"
        className={CAPSULE_BUTTON}
      >
        ← 上一步
      </button>
      <span
        data-testid="stepper-progress"
        role="status"
        aria-live="polite"
        className="min-w-[8.5rem] text-center text-sm font-medium text-slate-700"
      >
        {progress}
      </span>
      <button
        type="button"
        data-testid="stepper-next"
        onClick={onNext}
        disabled={!hasTargets || atEnd}
        aria-label="下一步"
        title="下一步（PageDown / →）"
        className={CAPSULE_BUTTON}
      >
        下一步 →
      </button>
      <button
        type="button"
        data-testid="stepper-clear"
        onClick={onClear}
        disabled={!started}
        aria-label="清除聚焦"
        title="清除聚焦（Esc）"
        className={CAPSULE_BUTTON}
      >
        清除
      </button>
    </div>
  );
}
