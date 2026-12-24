import type { ReactNode } from 'react';
import { formatHint } from '../display';
import type { InlineFillBlank } from '../display';

/** `undefined` = not graded yet; otherwise the per-blank grading outcome. */
export type FillBlankResult = 'correct' | 'wrong' | undefined;

export interface FillBlankTokenProps {
  blank: InlineFillBlank;
  value: string;
  result: FillBlankResult;
  active: boolean;
  onChange: (value: string) => void;
  onActivate: () => void;
}

const NEUTRAL_BORDER =
  'border-slate-300 bg-white text-slate-900 focus:border-amber-400 focus:ring-amber-300';
const CORRECT_BORDER =
  'border-emerald-500 bg-emerald-50 text-emerald-900 focus:border-emerald-500 focus:ring-emerald-300';
const WRONG_BORDER =
  'border-red-500 bg-red-50 text-red-900 focus:border-red-500 focus:ring-red-300';

const RESULT_WRAPPER: Record<'correct' | 'wrong', string> = {
  correct: 'border-emerald-500',
  wrong: 'border-red-500',
};

/**
 * One interactive gap: number badge + standard `<input>` + optional `(hint)`.
 *
 * No key handlers are attached: arrow keys and typing stay inside the input and
 * the shared keyboard guard (Task 04) treats editable targets as non-paging.
 * Clicking or focusing reports the blank to the page spotlight exactly once per
 * activation (the hook dedupes the focus→click pair).
 */
export function FillBlankToken({
  blank,
  value,
  result,
  active,
  onChange,
  onActivate,
}: FillBlankTokenProps): ReactNode {
  const hint = formatHint(blank.hint);
  const resultClass =
    result === 'correct' ? CORRECT_BORDER : result === 'wrong' ? WRONG_BORDER : NEUTRAL_BORDER;
  const wrapperResultClass = result === undefined ? '' : RESULT_WRAPPER[result];
  return (
    <span
      data-testid={`fill-blank-${blank.id}`}
      data-blank-id={blank.id}
      data-result={result}
      data-active={active ? 'true' : 'false'}
      className={`mx-0.5 inline-flex items-baseline gap-1 rounded px-0.5 align-baseline ${
        active ? 'bg-amber-50 ring-2 ring-amber-300' : ''
      } ${wrapperResultClass}`}
    >
      <span
        data-testid={`fill-blank-number-${blank.id}`}
        className="inline-flex min-w-[1.5rem] items-center justify-center self-center rounded-full bg-slate-700 px-1 text-[11px] font-semibold leading-4 text-white"
      >
        {blank.number}
      </span>
      <input
        type="text"
        data-testid={`fill-input-${blank.id}`}
        data-blank-id={blank.id}
        data-result={result}
        data-active={active ? 'true' : 'false'}
        aria-label={`第 ${blank.number} 题`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onClick={onActivate}
        onFocus={onActivate}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        className={`w-[7em] min-w-[5em] rounded border px-1.5 py-0.5 text-[length:var(--lexi-question-fs,18px)] leading-6 outline-none transition-colors focus:ring-2 sm:w-[8em] ${resultClass}`}
      />
      {hint !== null ? (
        <span data-testid={`fill-hint-${blank.id}`} className="text-xs text-slate-500">
          {hint}
        </span>
      ) : null}
    </span>
  );
}

export interface StaticFillPlaceholderProps {
  number: string;
  /** Set when the gap maps to a known blank (hidden by the onlyDifficult filter). */
  blankId?: string;
}

/**
 * Non-interactive stand-in for a hidden or orphan gap: same number badge and
 * underline as a blank, but no input and no hint (hidden items reveal nothing).
 */
export function StaticFillPlaceholder({
  number,
  blankId,
}: StaticFillPlaceholderProps): ReactNode {
  const hidden = blankId !== undefined;
  return (
    <span
      data-testid={hidden ? `fill-blank-${blankId}` : `fill-placeholder-${number}`}
      data-blank-id={blankId}
      data-hidden={hidden ? 'true' : undefined}
      data-static="true"
      className="mx-0.5 inline-flex items-baseline gap-1 align-baseline text-slate-400"
    >
      <span
        data-testid={
          hidden ? `fill-placeholder-number-${blankId}` : `fill-placeholder-number-${number}`
        }
        className="inline-flex min-w-[1.5rem] items-center justify-center self-center rounded-full bg-slate-300 px-1 text-[11px] font-semibold leading-4 text-slate-700"
      >
        {number}
      </span>
      <span
        data-testid={hidden ? `fill-placeholder-${blankId}` : `fill-placeholder-gap-${number}`}
        className="tracking-widest"
      >
        ____
      </span>
    </span>
  );
}
