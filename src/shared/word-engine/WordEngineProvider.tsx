import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { ContextVocabItem } from '../../core/schema/common';
import { lookupWord } from '../../core/services/dict/lookup';
import { createLookupRecorder } from '../../core/services/dict/lookup-recorder';
import { WordPopover } from './WordPopover';
import type { ActiveWord } from './WordPopover';
import { cancelSpeech } from './speech';
import type { AnchorRect, WordClickPayload, WordEngineProviderProps } from './types';

/** Value exposed to `<ClickableText />` and any other consumer of the engine. */
export interface WordEngineContextValue {
  openWord(payload: WordClickPayload): void;
  close(): void;
  enabled: boolean;
  /** Default block id; a `ClickableText`-level `blockId` wins over it. */
  blockId?: string;
  /** Current material vocabulary; `ClickableText` highlights tokens matching it. */
  contextVocab?: readonly ContextVocabItem[];
  /** Whether matched tokens are highlighted; defaults to `true`. */
  highlightContextVocab: boolean;
}

const noop = (): void => undefined;
/** Default value keeps `useWordEngine()` safe outside a provider: clicks are no-ops. */
const WordEngineContext = createContext<WordEngineContextValue>({
  openWord: noop,
  close: noop,
  enabled: false,
  highlightContextVocab: false,
});

/** Read the nearest word engine. Never throws; outside a provider it is a no-op. */
export function useWordEngine(): WordEngineContextValue {
  return useContext(WordEngineContext);
}

const ZERO_ANCHOR: AnchorRect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };

/**
 * Shared word-lookup engine: a singleton popover plus the recording pipeline.
 * Mount once around teaching content; every `<ClickableText />` then shares
 * the same popover and the same lookup recorder.
 */
export function WordEngineProvider({
  storage,
  classId,
  materialId,
  contextVocab,
  enabled = true,
  blockId,
  dict,
  now,
  onSaveContextVocab,
  highlightContextVocab = true,
  uiScale,
  children,
}: WordEngineProviderProps): ReactNode {
  const recorder = useMemo(() => createLookupRecorder({ storage, now }), [storage, now]);
  const [active, setActive] = useState<ActiveWord | null>(null);
  const seqRef = useRef(0);
  const recordRef = useRef<{ seq: number; promise: Promise<unknown> } | null>(null);
  const flagTouchedRef = useRef<{ seq: number; value: boolean } | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelSpeech();
    };
  }, []);

  const close = useCallback((): void => {
    cancelSpeech();
    setActive(null);
  }, []);

  const openWord = useCallback(
    (payload: WordClickPayload): void => {
      if (!enabled) return;
      // Switching words must not leave the previous word's speech playing.
      cancelSpeech();
      const lookup = lookupWord({ word: payload.word, contextVocab, dict });
      const seq = seqRef.current + 1;
      seqRef.current = seq;
      flagTouchedRef.current = null;
      const resolvedBlockId = payload.blockId ?? blockId;
      setActive({
        seq, lookup, anchorRect: payload.anchorRect ?? ZERO_ANCHOR, blockId: resolvedBlockId, sentence: payload.sentence,
        flagged: false, flagBusy: false, saving: false, saved: false,
      });
      // Recording must never block or break the lookup UI: failures are
      // swallowed, and the promise is kept so a star click can await it first.
      const recordPromise = recorder
        .recordLookup({ classId, materialId, blockId: resolvedBlockId, lookup, sentence: payload.sentence, flaggedAsTricky: false })
        .then((event) => {
          const flagged = event.type === 'WORD_LOOKUP' ? event.flaggedAsTricky : false;
          if (!mountedRef.current || seqRef.current !== seq || flagTouchedRef.current?.seq === seq) return event;
          setActive((prev) => (prev !== null && prev.seq === seq ? { ...prev, flagged } : prev));
          return event;
        })
        .catch(() => null);
      recordRef.current = { seq, promise: recordPromise };
    },
    [blockId, classId, contextVocab, dict, enabled, materialId, recorder],
  );

  const toggleFlag = useCallback(async (): Promise<void> => {
    const current = active;
    if (current === null || current.flagBusy) return;
    const seq = current.seq;
    const target = !current.flagged;
    flagTouchedRef.current = { seq, value: target };
    // Optimistic update; rolled back below when the service call fails.
    setActive((prev) => (prev !== null && prev.seq === seq ? { ...prev, flagged: target, flagBusy: true, flagError: undefined } : prev));
    try {
      const record = recordRef.current;
      // Wait for `recordLookup` so `setFlaggedAsTricky` reuses the event it
      // created instead of racing it and writing a duplicate.
      if (record !== null && record.seq === seq) await record.promise;
      await recorder.setFlaggedAsTricky({
        classId, materialId, blockId: current.blockId, lookup: current.lookup, sentence: current.sentence, flagged: target,
      });
      if (!mountedRef.current) return;
      setActive((prev) => (prev !== null && prev.seq === seq ? { ...prev, flagged: target, flagBusy: false, flagError: undefined } : prev));
    } catch {
      if (!mountedRef.current) return;
      flagTouchedRef.current = { seq, value: !target };
      setActive((prev) => (prev !== null && prev.seq === seq ? { ...prev, flagged: !target, flagBusy: false, flagError: '标记失败，请重试' } : prev));
    }
  }, [active, classId, materialId, recorder]);

  const saveSentence = useCallback(async (): Promise<void> => {
    const current = active;
    if (current === null || current.saving || current.saved || current.sentence.trim().length === 0) return;
    const seq = current.seq;
    setActive((prev) => (prev !== null && prev.seq === seq ? { ...prev, saving: true, saveError: undefined } : prev));
    try {
      await recorder.saveSentence({ classId, materialId, sentence: current.sentence });
      if (!mountedRef.current) return;
      setActive((prev) => (prev !== null && prev.seq === seq ? { ...prev, saving: false, saved: true, saveError: undefined } : prev));
    } catch {
      if (!mountedRef.current) return;
      setActive((prev) => (prev !== null && prev.seq === seq ? { ...prev, saving: false, saveError: '保存失败，请重试' } : prev));
    }
  }, [active, classId, materialId, recorder]);

  const isOpen = active !== null;

  // Close on outside pointer, Escape, scroll (capture catches element scrolls
  // too) and resize. Listeners exist only while the popover is open.
  useEffect(() => {
    if (!isOpen) return undefined;
    const insidePopover = (target: EventTarget | null): boolean => {
      const node = popoverRef.current;
      return node !== null && target instanceof Node && node.contains(target);
    };
    const onPointerDown = (event: Event): void => {
      if (!insidePopover(event.target)) close();
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' || event.key === 'Esc') close();
    };
    const onScroll = (event: Event): void => {
      // Scrolling the popover's own content must not dismiss it.
      if (!insidePopover(event.target)) close();
    };
    const onResize = (): void => close();
    window.addEventListener('mousedown', onPointerDown, true);
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('mousedown', onPointerDown, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [close, isOpen]);

  const contextValue = useMemo<WordEngineContextValue>(
    () => ({ openWord, close, enabled, blockId, contextVocab, highlightContextVocab }),
    [blockId, close, contextVocab, enabled, highlightContextVocab, openWord],
  );

  return (
    <WordEngineContext.Provider value={contextValue}>
      {children}
      {active !== null ? (
        <WordPopover
          active={active}
          popoverRef={popoverRef}
          onClose={close}
          onToggleFlag={() => { void toggleFlag(); }}
          onSaveSentence={() => { void saveSentence(); }}
          onSaveContextVocab={onSaveContextVocab}
          scale={uiScale}
        />
      ) : null}
    </WordEngineContext.Provider>
  );
}
