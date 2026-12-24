import type { CSSProperties, RefObject } from 'react';
import { createPortal } from 'react-dom';
import { NOT_FOUND_MESSAGE } from '../../core/services/dict/types';
import type { CurriculumLevel, LookupResult } from '../../core/services/dict/types';
import { ContextVocabAdd } from './ContextVocabAdd';
import { POPOVER_ESTIMATED_HEIGHT, POPOVER_MARGIN, POPOVER_WIDTH, computePopoverPosition } from './popover-position';
import { isSpeechSupported, speakWord } from './speech';
import type { AnchorRect, SaveContextVocabHandler } from './types';

/** State of the word currently shown in the singleton popover. */
export interface ActiveWord {
  /** Monotonic id: late async results from an older word are ignored. */
  seq: number;
  lookup: LookupResult;
  anchorRect: AnchorRect;
  blockId?: string;
  sentence: string;
  flagged: boolean;
  flagBusy: boolean;
  flagError?: string;
  saving: boolean;
  saved: boolean;
  saveError?: string;
}

export interface WordPopoverProps {
  active: ActiveWord;
  popoverRef: RefObject<HTMLDivElement>;
  onClose(): void;
  onToggleFlag(): void;
  onSaveSentence(): void;
  /**
   * Prep-stage only: when provided, the popover offers "编入本篇重点词" and an
   * inline form that hands the new `ContextVocabItem` to this callback.
   */
  onSaveContextVocab?: SaveContextVocabHandler;
  /** Classroom text scale (1 = default). Scales text and width together. */
  scale?: number;
}

const BTN = 'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60';
const GRID = 'rounded-xl border border-slate-200 bg-white p-4 text-slate-800 shadow-xl';

const CURRICULUM_BADGES: Readonly<Record<CurriculumLevel, { label: string; className: string }>> = {
  basic: { label: '课标·基础', className: 'bg-sky-50 text-sky-700' },
  compulsory: { label: '课标·必修 *', className: 'bg-indigo-50 text-indigo-700' },
  selective: { label: '课标·选必 **', className: 'bg-violet-50 text-violet-700' },
  reference: { label: '课标·附表', className: 'bg-slate-100 text-slate-600' },
};

/**
 * The single lookup popover, rendered into `document.body` via a portal. It is
 * presentational: all recording state and close/listener logic stays in
 * `WordEngineProvider`, so the popover can be mounted and tested in isolation.
 */
export function WordPopover({ active, popoverRef, onClose, onToggleFlag, onSaveSentence, onSaveContextVocab, scale = 1 }: WordPopoverProps) {
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const preferredWidth = Math.round(POPOVER_WIDTH * safeScale);
  const position = computePopoverPosition(active.anchorRect, viewport, {
    width: preferredWidth,
    height: Math.round(POPOVER_ESTIMATED_HEIGHT * safeScale),
  });
  const width = Math.max(0, Math.min(preferredWidth, viewport.width - position.left - POPOVER_MARGIN));
  const maxHeight = Math.max(0, viewport.height - position.top - POPOVER_MARGIN);
  const { lookup } = active;
  const curriculumBadge = lookup.curriculumLevel !== undefined ? CURRICULUM_BADGES[lookup.curriculumLevel] : undefined;
  const speechSupported = isSpeechSupported();
  const spoken = lookup.surface || lookup.word;
  // `baseMeaning` already falls back to the dictionary meaning when the
  // context tier has no base meaning; only show a separate dictionary line
  // when it truly differs, so the same text is never repeated.
  const primaryBase = lookup.baseMeaning ?? lookup.dictionaryMeaning;
  const baseLabel = lookup.contextMeaning !== undefined && lookup.baseMeaning !== undefined ? '基础义' : '词典义';
  const extraDictionary =
    lookup.dictionaryMeaning !== undefined && lookup.dictionaryMeaning !== primaryBase && lookup.dictionaryMeaning !== lookup.contextMeaning
      ? lookup.dictionaryMeaning
      : undefined;

  return createPortal(
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="查词结果"
      data-testid="word-engine-popover"
      data-placement={position.placement}
      data-scale={safeScale}
      style={{ position: 'fixed', left: position.left, top: position.top, width, maxHeight, overflowY: 'auto', zIndex: 60, '--lexi-scale': String(safeScale) } as CSSProperties}
      className={`lexi-scaled ${GRID}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span data-testid="popover-word" className="text-lg font-semibold">{spoken}</span>
          {lookup.phonetic ? <span data-testid="popover-phonetic" className="text-sm text-slate-500">{lookup.phonetic}</span> : null}
          {lookup.pos ? <span data-testid="popover-pos" className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">{lookup.pos}</span> : null}
          {curriculumBadge ? (
            <span
              data-testid="curriculum-level"
              data-level={lookup.curriculumLevel}
              className={`rounded px-1.5 py-0.5 text-xs font-medium ${curriculumBadge.className}`}
            >
              {curriculumBadge.label}
            </span>
          ) : null}
          {lookup.isFamiliarWordNewMeaning ? (
            <span data-testid="familiar-badge" className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800">熟词生义</span>
          ) : null}
        </div>
        <button type="button" aria-label="关闭查词弹窗" data-testid="popover-close" onClick={onClose}
          className="shrink-0 rounded px-1.5 text-lg leading-none text-slate-400 hover:bg-slate-100 hover:text-slate-700">×</button>
      </div>

      {lookup.found ? (
        <div className="mt-3 space-y-2 text-sm">
          {lookup.contextMeaning ? (
            <div data-testid="context-meaning" role="note" aria-label={`本文语境义：${lookup.contextMeaning}`} className="rounded-lg bg-emerald-50 px-2.5 py-2">
              <span className="font-medium text-emerald-700">本文语境义：</span><span>{lookup.contextMeaning}</span>
            </div>
          ) : null}
          {primaryBase ? (
            <div data-testid="base-meaning">
              <span className="font-medium text-slate-600">{baseLabel}：</span><span>{primaryBase}</span>
            </div>
          ) : null}
          {extraDictionary ? (
            <div data-testid="dictionary-meaning">
              <span className="font-medium text-slate-600">词典义：</span><span>{extraDictionary}</span>
            </div>
          ) : null}
          {lookup.note ? (
            <div data-testid="word-note"><span className="font-medium text-slate-600">提示：</span><span>{lookup.note}</span></div>
          ) : null}
          {lookup.collocations.length > 0 ? (
            <div data-testid="collocations">
              <div className="font-medium text-slate-600">常见搭配</div>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {lookup.collocations.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
              </ul>
            </div>
          ) : null}
          {lookup.curriculumSource ? (
            <div data-testid="curriculum-source" className="text-xs text-slate-400">
              释义来源：{lookup.curriculumSource}
            </div>
          ) : null}
        </div>
      ) : (
        <p data-testid="not-found" className="mt-3 text-sm text-slate-600">{NOT_FOUND_MESSAGE}</p>
      )}

      {onSaveContextVocab !== undefined ? (
        <ContextVocabAdd key={active.seq} lookup={lookup} onSave={onSaveContextVocab} onSaved={onClose} />
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <button type="button" aria-label="朗读单词" data-testid="speak-word" disabled={!speechSupported}
          title={speechSupported ? `朗读 ${spoken}` : '当前环境不支持语音朗读'} onClick={() => { if (speechSupported) speakWord(spoken); }}
          className={`${BTN} border-slate-200 bg-white text-slate-700`}>
          🔊 朗读
        </button>
        <button type="button" aria-label={active.flagged ? '取消标为熟词生义' : '标为熟词生义'} aria-pressed={active.flagged}
          data-testid="toggle-tricky" disabled={active.flagBusy} onClick={onToggleFlag}
          className={`${BTN} ${active.flagged ? 'border-amber-300 bg-amber-100 text-amber-800' : 'border-slate-200 bg-white text-slate-700'}`}>
          {active.flagged ? '★ 已标为熟词生义' : '☆ 标为熟词生义'}
        </button>
        <button type="button" aria-label={active.saved ? '已收藏整句' : '收藏整句'} data-testid="save-sentence"
          disabled={active.saving || active.saved || active.sentence.trim().length === 0} onClick={onSaveSentence}
          className={`${BTN} ${active.saved ? 'border-emerald-300 bg-emerald-100 text-emerald-800' : 'border-slate-200 bg-white text-slate-700'}`}>
          {active.saved ? '已收藏整句' : active.saving ? '收藏中…' : '收藏整句'}
        </button>
        {active.flagError ? <span role="alert" data-testid="flag-error" className="text-xs text-rose-600">{active.flagError}</span> : null}
        {active.saveError ? <span role="alert" data-testid="save-error" className="text-xs text-rose-600">{active.saveError}</span> : null}
      </div>
    </div>,
    document.body,
  );
}
