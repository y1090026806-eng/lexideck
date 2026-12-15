/**
 * Prep-mode phrase collector.
 *
 * Wraps the reading area in prep mode: a teacher drag-selects 2–8 English
 * words, a lightweight fixed-position button appears near the selection, and
 * clicking it opens a small form that saves the phrase through the caller's
 * `onSave` (the stage appends it to the block's key expressions). It never
 * touches Dexie/fetch and never implements a second word-lookup popover — it
 * only collects the selected phrase.
 *
 * UI panels are marked `data-phrase-ui` so mouseups inside the trigger button
 * or form never reset the pending selection. The form is a real `<form>` so
 * Enter submits, while the save button uses `onClick` so a click always saves.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import {
  PHRASE_BUTTON_SIZE,
  PHRASE_FORM_SIZE,
  extractPhraseFromSelection,
  positionPhrasePanel,
} from './phrase-selection';
import type { PhrasePanelPosition, PhraseRect, PhraseViewport } from './phrase-selection';
import { PhraseForm, PhraseSavedToast, PhraseTriggerButton } from './PhraseCollectorUi';
import { useAnnotations } from '../../shared/annotation';

export interface PhraseSaveInput {
  en: string;
  zh: string;
  usage?: string;
}

/** Structural twin of the stage's `SaveOutcome`; inlined to avoid a cycle. */
export interface PhraseSaveOutcome {
  ok: boolean;
  message?: string;
}

export interface PhraseCollectorProps {
  enabled: boolean;
  onSave: (input: PhraseSaveInput) => Promise<PhraseSaveOutcome> | PhraseSaveOutcome;
  children: ReactNode;
}

interface PendingPhrase {
  en: string;
  rect: PhraseRect;
}

interface SavedNotice {
  message: string;
  position: PhrasePanelPosition;
}

const SAVE_FAILED_MESSAGE = '保存失败，请稍后重试';
const EMPTY_ZH_MESSAGE = '请填写中文释义';
const SAVED_VISIBLE_MS = 2600;
const FALLBACK_VIEWPORT: PhraseViewport = { width: 1024, height: 768 };

function readViewport(): PhraseViewport {
  if (typeof window === 'undefined') return FALLBACK_VIEWPORT;
  return {
    width: Number.isFinite(window.innerWidth) ? window.innerWidth : FALLBACK_VIEWPORT.width,
    height: Number.isFinite(window.innerHeight) ? window.innerHeight : FALLBACK_VIEWPORT.height,
  };
}

function isPhraseUiTarget(target: EventTarget | null): boolean {
  return (
    typeof Element !== 'undefined' &&
    target instanceof Element &&
    target.closest('[data-phrase-ui]') !== null
  );
}

export function PhraseCollector({ enabled, onSave, children }: PhraseCollectorProps): ReactNode {
  // Annotation mode owns the drag-selection surface; while it is active the
  // phrase collector pauses so the two selection overlays never collide.
  const annotationContext = useAnnotations();
  const effectiveEnabled = enabled && (annotationContext?.tool ?? 'off') === 'off';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const savingRef = useRef(false);
  const [pending, setPending] = useState<PendingPhrase | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [zh, setZh] = useState('');
  const [usage, setUsage] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedNotice | null>(null);

  const clearDraft = useCallback((): void => {
    setPending(null);
    setFormOpen(false);
    setError(null);
    setZh('');
    setUsage('');
  }, []);

  // Leaving prep mode hides and forgets everything that was pending.
  useEffect(() => {
    if (effectiveEnabled) return;
    setSaved(null);
    clearDraft();
  }, [effectiveEnabled, clearDraft]);

  // The success state is brief; it also clears itself on unmount.
  useEffect(() => {
    if (saved === null) return undefined;
    const timer = window.setTimeout(() => setSaved(null), SAVED_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [saved]);

  // A mousedown outside the collector dismisses the pending phrase/form.
  useEffect(() => {
    if (!effectiveEnabled || (pending === null && saved === null)) return undefined;
    const handleDocumentMouseDown = (event: MouseEvent): void => {
      if (savingRef.current) return;
      const container = containerRef.current;
      if (container !== null && event.target instanceof Node && container.contains(event.target)) {
        return;
      }
      setSaved(null);
      clearDraft();
    };
    document.addEventListener('mousedown', handleDocumentMouseDown);
    return () => document.removeEventListener('mousedown', handleDocumentMouseDown);
  }, [effectiveEnabled, pending, saved, clearDraft]);

  const handleMouseUp = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>): void => {
      if (!effectiveEnabled || savingRef.current || isPhraseUiTarget(event.target)) return;
      const container = containerRef.current;
      if (container === null) return;
      const selection = extractPhraseFromSelection(container, window.getSelection());
      setSaved(null);
      if (selection === null) {
        clearDraft();
        return;
      }
      setPending(selection);
      setFormOpen(false);
      setError(null);
      setZh('');
      setUsage('');
    },
    [effectiveEnabled, clearDraft],
  );

  const handleOpenForm = useCallback((): void => {
    if (pending === null || savingRef.current) return;
    setError(null);
    setFormOpen(true);
  }, [pending]);

  const handleCancel = useCallback((): void => {
    if (savingRef.current) return;
    setSaved(null);
    clearDraft();
  }, [clearDraft]);

  const handleSave = useCallback(async (): Promise<void> => {
    if (!effectiveEnabled || pending === null || savingRef.current) return;
    const trimmedZh = zh.trim();
    if (trimmedZh === '') {
      setError(EMPTY_ZH_MESSAGE);
      return;
    }
    const trimmedUsage = usage.trim();
    const input: PhraseSaveInput =
      trimmedUsage === ''
        ? { en: pending.en, zh: trimmedZh }
        : { en: pending.en, zh: trimmedZh, usage: trimmedUsage };
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const outcome = await onSave(input);
      if (!outcome.ok) {
        const message = outcome.message?.trim() ?? '';
        setError(message === '' ? SAVE_FAILED_MESSAGE : message);
        return;
      }
      const message = outcome.message?.trim() ?? '';
      setSaved({
        message: message === '' ? `已保存重点短语：${pending.en}` : message,
        position: positionPhrasePanel(pending.rect, readViewport(), PHRASE_BUTTON_SIZE),
      });
      clearDraft();
    } catch {
      setError(SAVE_FAILED_MESSAGE);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [clearDraft, effectiveEnabled, onSave, pending, usage, zh]);

  const handleFormSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>): void => {
      event.preventDefault();
      void handleSave();
    },
    [handleSave],
  );

  const viewport = readViewport();

  return (
    <div
      ref={containerRef}
      data-testid="phrase-collector"
      data-enabled={effectiveEnabled ? 'true' : 'false'}
      className="relative"
      onMouseUp={handleMouseUp}
    >
      {children}

      {effectiveEnabled && pending !== null && !formOpen ? (
        <PhraseTriggerButton
          en={pending.en}
          position={positionPhrasePanel(pending.rect, viewport, PHRASE_BUTTON_SIZE)}
          onOpen={handleOpenForm}
        />
      ) : null}

      {effectiveEnabled && pending !== null && formOpen ? (
        <PhraseForm
          en={pending.en}
          zh={zh}
          usage={usage}
          saving={saving}
          error={error}
          position={positionPhrasePanel(pending.rect, viewport, PHRASE_FORM_SIZE)}
          onZhChange={setZh}
          onUsageChange={setUsage}
          onCancel={handleCancel}
          onSave={handleSave}
          onSubmit={handleFormSubmit}
        />
      ) : null}

      {effectiveEnabled && saved !== null ? (
        <PhraseSavedToast message={saved.message} position={saved.position} />
      ) : null}
    </div>
  );
}
