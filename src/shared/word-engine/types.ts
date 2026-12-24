import type { ContextVocabItem } from '../../core/schema/common';
import type { IStorageAdapter } from '../../core/storage/adapter';
import type { CoreDict } from '../../core/services/dict/types';

/** Viewport-space rectangle of the clicked token, used for popup placement. */
export interface AnchorRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

/**
 * What `<ClickableText />` hands to the word engine when a token is clicked.
 * Offsets are UTF-16 code-unit indices into the original `text`, so the full
 * sentence can be recovered with `extractSentenceAt(text, start, end)`.
 */
export interface WordClickPayload {
  /** Token exactly as displayed (original case and apostrophes preserved). */
  word: string;
  tokenStart: number;
  tokenEnd: number;
  /** Complete sentence containing the token. */
  sentence: string;
  blockId?: string;
  anchorRect?: AnchorRect;
}

/** Result returned by a vocab-save callback (prep-stage inline editing). */
export interface SaveVocabOutcome {
  ok: boolean;
  message?: string;
}

export type SaveContextVocabHandler = (
  item: ContextVocabItem,
) => Promise<SaveVocabOutcome> | SaveVocabOutcome;

/** Props injected by the teaching screen / test harness. */
export interface WordEngineProviderProps {
  storage: IStorageAdapter;
  classId: string;
  materialId: string;
  contextVocab?: ContextVocabItem[];
  enabled?: boolean;
  /** Default block id for events; a ClickableText-level blockId overrides it. */
  blockId?: string;
  /** Injectable dictionary for tests; defaults to the bundled core-dict.json. */
  dict?: CoreDict;
  /** Injectable clock for deterministic 5-minute dedupe tests. */
  now?: () => number;
  /**
   * Optional prep-stage callback: when provided, the lookup popover exposes
   * "编入本篇重点词" and inline editing that persists into `material.contextVocab`.
   */
  onSaveContextVocab?: SaveContextVocabHandler;
  /**
   * Highlight tokens that match the material's `contextVocab` (default true).
   * Familiar-word-new-meaning entries use a dashed amber underline.
   */
  highlightContextVocab?: boolean;
  /** Classroom text scale for the lookup popover (1 = default size). */
  uiScale?: number;
  children: React.ReactNode;
}
