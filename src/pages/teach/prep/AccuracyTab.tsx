import { FeedbackNote } from './FeedbackNote';
import { INPUT_CLASS, PRIMARY_BUTTON } from './styles';

export interface AccuracyResult {
  ok: boolean;
  message: string;
}

export interface AccuracyTabProps {
  /** Raw paste text; owned by PrepPanel so switching tabs keeps the draft. */
  text: string;
  applying: boolean;
  result: AccuracyResult | null;
  onTextChange: (text: string) => void;
  onApply: () => void;
}

/** Prep-mode "批量得分率" tab: paste per-question accuracy and apply it in bulk. */
export function AccuracyTab({
  text,
  applying,
  result,
  onTextChange,
  onApply,
}: AccuracyTabProps) {
  return (
    <div
      data-testid="accuracy-section"
      className="rounded-lg border border-amber-200 bg-white p-3"
    >
      <label
        htmlFor="accuracy-input"
        className="block text-sm font-semibold text-slate-800"
      >
        批量粘贴得分率
      </label>
      <p className="mt-1 text-xs text-slate-500">
        每行一条「题号 得分率」，例如 21 45%。低于 50% 记为卡壳，50%–75% 记为提醒，高于 75% 记为已掌握。
      </p>
      <textarea
        id="accuracy-input"
        data-testid="accuracy-input"
        value={text}
        onChange={(event) => onTextChange(event.target.value)}
        rows={4}
        spellCheck={false}
        placeholder={'21 45%\n22 68%\n23 82%'}
        className={`${INPUT_CLASS} mt-2 font-mono`}
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="apply-accuracy"
          onClick={onApply}
          disabled={applying}
          className={PRIMARY_BUTTON}
        >
          {applying ? '应用中…' : '应用得分率'}
        </button>
        {result !== null ? (
          result.ok ? (
            <FeedbackNote
              tone="success"
              testId="accuracy-feedback"
              text={result.message}
            />
          ) : (
            <FeedbackNote
              tone="error"
              testId="accuracy-error"
              text={result.message}
            />
          )
        ) : null}
      </div>
    </div>
  );
}
