import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { ContextVocabItem } from '../../core/schema/common';
import type { LookupResult } from '../../core/services/dict/types';
import type { SaveContextVocabHandler } from './types';

export interface ContextVocabAddProps {
  lookup: LookupResult;
  onSave: SaveContextVocabHandler;
  /** Called after a successful save; the provider closes the popover here. */
  onSaved(): void;
}

const BUTTON =
  'inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60';
const ADD_BUTTON = `${BUTTON} border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100`;
const SAVE_BUTTON = `${BUTTON} border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100`;
const CANCEL_BUTTON = `${BUTTON} border-slate-200 bg-white text-slate-700 hover:bg-slate-50`;
const FIELD =
  'mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm text-slate-800 focus:border-sky-400 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400';
const LABEL = 'block text-xs font-medium text-slate-600';
const ERROR_FALLBACK = '保存失败，请重试';

/** Default item fields derived from the lookup the form was opened for. */
interface FormDefaults {
  word: string;
  lemma: string;
  phonetic: string;
  pos: string;
  contextMeaning: string;
  note: string;
  familiar: boolean;
  baseMeaning?: string;
  editing: boolean;
}

function defaultsFor(lookup: LookupResult): FormDefaults {
  const existing = lookup.contextItem;
  const word = existing?.word ?? (lookup.surface || lookup.word);
  return {
    word,
    lemma: existing?.lemma ?? word.toLowerCase(),
    phonetic: existing?.phonetic ?? '',
    pos: existing?.pos ?? '',
    contextMeaning: existing?.contextMeaning ?? '',
    note: existing?.note ?? '',
    familiar: lookup.isFamiliarWordNewMeaning === true,
    ...(existing?.baseMeaning !== undefined ? { baseMeaning: existing.baseMeaning } : {}),
    editing: existing !== undefined,
  };
}

/**
 * Prep-stage inline form that adds the looked-up word to the material's
 * `contextVocab`. It owns only form/saving/error state; persistence happens in
 * the injected `onSave` callback (the page upserts into `material.contextVocab`).
 *
 * `ok:true` closes the popover through `onSaved`; `ok:false` keeps the form
 * open with the returned `message`; thrown errors show a generic Chinese error.
 */
export function ContextVocabAdd({ lookup, onSave, onSaved }: ContextVocabAddProps): ReactNode {
  const defaults = defaultsFor(lookup);
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState(defaults.word);
  const [lemma, setLemma] = useState(defaults.lemma);
  const [phonetic, setPhonetic] = useState(defaults.phonetic);
  const [pos, setPos] = useState(defaults.pos);
  const [contextMeaning, setContextMeaning] = useState(defaults.contextMeaning);
  const [note, setNote] = useState(defaults.note);
  const [familiar, setFamiliar] = useState(defaults.familiar);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const mountedRef = useRef(true);
  const formTitle = defaults.editing ? '编辑本篇重点词' : '编入本篇重点词';

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const resetForm = (): void => {
    setWord(defaults.word);
    setLemma(defaults.lemma);
    setPhonetic(defaults.phonetic);
    setPos(defaults.pos);
    setContextMeaning(defaults.contextMeaning);
    setNote(defaults.note);
    setFamiliar(defaults.familiar);
    setError(undefined);
  };

  const handleOpen = (): void => {
    resetForm();
    setOpen(true);
  };

  const handleCancel = (): void => {
    if (saving) return;
    resetForm();
    setOpen(false);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (saving) return;
    const wordValue = word.trim();
    const meaningValue = contextMeaning.trim();
    if (wordValue.length === 0) {
      setError('请填写单词');
      return;
    }
    if (meaningValue.length === 0) {
      setError('请填写本文语境义');
      return;
    }
    const item: ContextVocabItem = {
      word: wordValue,
      lemma: (lemma.trim() || wordValue).toLowerCase(),
      contextMeaning: meaningValue,
      isFamiliarWordNewMeaning: familiar,
      ...(phonetic.trim().length > 0 ? { phonetic: phonetic.trim() } : {}),
      ...(pos.trim().length > 0 ? { pos: pos.trim() } : {}),
      ...(note.trim().length > 0 ? { note: note.trim() } : {}),
      ...(defaults.baseMeaning !== undefined ? { baseMeaning: defaults.baseMeaning } : {}),
    };
    setSaving(true);
    setError(undefined);
    try {
      const outcome = await onSave(item);
      if (!mountedRef.current) return;
      if (outcome.ok) {
        setSaving(false);
        onSaved();
        return;
      }
      setSaving(false);
      const message = outcome.message !== undefined ? outcome.message.trim() : '';
      setError(message.length > 0 ? message : ERROR_FALLBACK);
    } catch {
      if (!mountedRef.current) return;
      setSaving(false);
      setError(ERROR_FALLBACK);
    }
  };

  if (!open) {
    return (
      <div data-testid="popover-vocab-add" className="mt-3">
        <button
          type="button"
          data-testid="popover-add-vocab"
          aria-expanded={false}
          onClick={handleOpen}
          className={ADD_BUTTON}
        >
          ✎ {formTitle}
        </button>
      </div>
    );
  }

  return (
    <form
      data-testid="popover-vocab-form"
      aria-label={formTitle}
      className="mt-3 space-y-2.5 text-sm"
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
    >
      <div className="text-xs font-semibold text-slate-600">{formTitle}</div>
      {defaults.editing ? (
        <p data-testid="popover-vocab-existing" className="text-xs text-slate-500">
          已在本篇重点词汇中，保存将更新该词条（可在「重点词汇」页继续编辑）。
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className={LABEL}>单词（文中原词）</span>
          <input
            type="text"
            data-testid="popover-vocab-word"
            value={word}
            disabled={saving}
            onChange={(event) => setWord(event.target.value)}
            className={FIELD}
          />
        </label>
        <label className="block">
          <span className={LABEL}>原型（小写）</span>
          <input
            type="text"
            data-testid="popover-vocab-lemma"
            value={lemma}
            disabled={saving}
            onChange={(event) => setLemma(event.target.value)}
            className={FIELD}
          />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className={LABEL}>音标（可选）</span>
          <input
            type="text"
            data-testid="popover-vocab-phonetic"
            value={phonetic}
            disabled={saving}
            placeholder="/ˈdestɪneɪʃn/"
            onChange={(event) => setPhonetic(event.target.value)}
            className={FIELD}
          />
        </label>
        <label className="block">
          <span className={LABEL}>词性（可选）</span>
          <input
            type="text"
            data-testid="popover-vocab-pos"
            value={pos}
            disabled={saving}
            placeholder="n. / v. / adj."
            onChange={(event) => setPos(event.target.value)}
            className={FIELD}
          />
        </label>
      </div>
      <label className="block">
        <span className={LABEL}>本文语境义（必填）</span>
        <textarea
          data-testid="popover-vocab-context-meaning"
          rows={2}
          value={contextMeaning}
          disabled={saving}
          onChange={(event) => setContextMeaning(event.target.value)}
          className={FIELD}
        />
      </label>
      <label className="block">
        <span className={LABEL}>提示 / 搭配（可选）</span>
        <input
          type="text"
          data-testid="popover-vocab-note"
          value={note}
          disabled={saving}
          onChange={(event) => setNote(event.target.value)}
          className={FIELD}
        />
      </label>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          data-testid="popover-vocab-familiar"
          checked={familiar}
          disabled={saving}
          onChange={(event) => setFamiliar(event.target.checked)}
          className="h-4 w-4 rounded border-slate-300 accent-amber-600"
        />
        <span>熟词生义（熟词新义）</span>
      </label>
      {error !== undefined ? (
        <p role="alert" data-testid="popover-vocab-error" className="text-xs text-rose-600">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          data-testid="popover-save-vocab"
          disabled={saving}
          aria-busy={saving}
          className={SAVE_BUTTON}
        >
          {saving ? '保存中…' : '保存'}
        </button>
        <button
          type="button"
          data-testid="popover-cancel-vocab"
          disabled={saving}
          onClick={handleCancel}
          className={CANCEL_BUTTON}
        >
          取消
        </button>
      </div>
    </form>
  );
}
