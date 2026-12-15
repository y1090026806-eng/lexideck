/**
 * Presentational pieces of the prep-mode phrase collector: the fixed trigger
 * button, the save form and the brief success toast, plus their styling.
 * Every panel is marked `data-phrase-ui` so mouseups inside it never reset the
 * pending selection owned by `PhraseCollector`.
 */
import type { CSSProperties, FormEvent, ReactNode } from 'react';
import type { PhrasePanelPosition } from './phrase-selection';

const PRIMARY_BUTTON =
  'rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-not-allowed disabled:opacity-50';
const SECONDARY_BUTTON =
  'rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-not-allowed disabled:opacity-50';
const INPUT_CLASS =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 shadow-sm focus:border-sky-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-not-allowed disabled:opacity-60';
const LABEL_CLASS = 'mt-2 block text-xs font-medium text-slate-600';

function fixedStyle(position: PhrasePanelPosition, zIndex: number): CSSProperties {
  return { position: 'fixed', left: position.left, top: position.top, zIndex };
}

export interface PhraseTriggerButtonProps {
  en: string;
  position: PhrasePanelPosition;
  onOpen: () => void;
}

export function PhraseTriggerButton({
  en,
  position,
  onOpen,
}: PhraseTriggerButtonProps): ReactNode {
  return (
    <button
      type="button"
      data-testid="phrase-collect-button"
      data-phrase-ui="true"
      data-phrase-en={en}
      onClick={onOpen}
      style={fixedStyle(position, 40)}
      className="rounded-md border border-sky-300 bg-white px-3 py-1.5 text-sm font-medium text-sky-700 shadow-md hover:bg-sky-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
    >
      ＋ 存为重点短语
    </button>
  );
}

export interface PhraseFormProps {
  en: string;
  zh: string;
  usage: string;
  saving: boolean;
  error: string | null;
  position: PhrasePanelPosition;
  onZhChange: (value: string) => void;
  onUsageChange: (value: string) => void;
  onCancel: () => void;
  onSave: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export function PhraseForm({
  en,
  zh,
  usage,
  saving,
  error,
  position,
  onZhChange,
  onUsageChange,
  onCancel,
  onSave,
  onSubmit,
}: PhraseFormProps): ReactNode {
  return (
    <form
      data-testid="phrase-form"
      data-phrase-ui="true"
      onSubmit={onSubmit}
      style={fixedStyle(position, 41)}
      className="w-80 max-w-[calc(100vw-16px)] rounded-xl border border-sky-200 bg-white p-3 text-slate-800 shadow-xl"
    >
      <p className="text-xs font-semibold tracking-wide text-sky-700">存为重点短语</p>
      <p
        data-testid="phrase-preview"
        className="mt-1 break-words rounded-md bg-sky-50 px-2 py-1 text-sm font-medium text-slate-900"
      >
        {en}
      </p>
      <label className={LABEL_CLASS}>
        中文释义（必填）
        <input
          type="text"
          data-testid="phrase-zh-input"
          value={zh}
          onChange={(event) => onZhChange(event.target.value)}
          disabled={saving}
          autoFocus
          placeholder="如：对……有信心"
          className={INPUT_CLASS}
        />
      </label>
      <label className={LABEL_CLASS}>
        用法/例句（可选）
        <input
          type="text"
          data-testid="phrase-usage-input"
          value={usage}
          onChange={(event) => onUsageChange(event.target.value)}
          disabled={saving}
          placeholder="如：feel confident in class"
          className={INPUT_CLASS}
        />
      </label>
      {error !== null ? (
        <p
          data-testid="phrase-error"
          role="alert"
          className="mt-2 text-sm font-medium text-red-700"
        >
          {error}
        </p>
      ) : null}
      <div className="mt-3 flex items-center justify-end gap-2">
        <button
          type="button"
          data-testid="phrase-cancel"
          onClick={onCancel}
          disabled={saving}
          className={SECONDARY_BUTTON}
        >
          取消
        </button>
        <button
          type="button"
          data-testid="phrase-save"
          onClick={onSave}
          disabled={saving}
          className={PRIMARY_BUTTON}
        >
          {saving ? '保存中…' : '保存'}
        </button>
      </div>
    </form>
  );
}

export interface PhraseSavedToastProps {
  message: string;
  position: PhrasePanelPosition;
}

export function PhraseSavedToast({ message, position }: PhraseSavedToastProps): ReactNode {
  return (
    <div
      data-testid="phrase-saved"
      data-phrase-ui="true"
      role="status"
      aria-live="polite"
      style={fixedStyle(position, 42)}
      className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 shadow-md"
    >
      {message}
    </div>
  );
}
