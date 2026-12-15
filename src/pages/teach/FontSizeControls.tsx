import type { ReactNode } from 'react';

export interface FontSizeControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  /** Test-id prefix, e.g. `passage-font` → `-decrease`, `-value`, `-increase`. */
  testIdPrefix: string;
  onDecrease: () => void;
  onIncrease: () => void;
}

const BUTTON =
  'rounded px-1.5 py-0.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-not-allowed disabled:opacity-35';

/** Compact A− / value / A+ group for one font axis (passage or question). */
export function FontSizeControl({
  label,
  value,
  min,
  max,
  testIdPrefix,
  onDecrease,
  onIncrease,
}: FontSizeControlProps): ReactNode {
  return (
    <div
      data-testid={`${testIdPrefix}-control`}
      className="flex items-center gap-0.5 rounded-md border border-slate-300 bg-white py-0.5 pl-1 pr-0.5"
    >
      <span className="text-[11px] font-medium text-slate-500">{label}</span>
      <button
        type="button"
        data-testid={`${testIdPrefix}-decrease`}
        aria-label={`${label}字号减小`}
        title={`${label}字号减小（最小 ${min}px）`}
        disabled={value <= min}
        onClick={onDecrease}
        className={BUTTON}
      >
        A−
      </button>
      <span
        data-testid={`${testIdPrefix}-value`}
        className="w-9 text-center text-xs tabular-nums text-slate-700"
      >
        {value}px
      </span>
      <button
        type="button"
        data-testid={`${testIdPrefix}-increase`}
        aria-label={`${label}字号增大`}
        title={`${label}字号增大（最大 ${max}px）`}
        disabled={value >= max}
        onClick={onIncrease}
        className={BUTTON}
      >
        A+
      </button>
    </div>
  );
}
