import { Fragment, useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import type { SpotlightSnapshot } from '../../core/registry/step-types';
import {
  resolveSelectionOffsets,
  splitAnnotatedSegments,
  useAnnotations,
} from '../annotation';
import type {
  AnnotationColor,
  AnnotationEvent,
  AnnotationStyle,
  AnnotatedSegment,
  SpotlightRange,
} from '../annotation';
import { ClickableText } from '../word-engine';
import { locateAnchor } from './anchor-matcher';
import type { AnchorRange, Paragraph, ParagraphAnchor } from './anchor-matcher';

export type { Paragraph } from './anchor-matcher';

/**
 * One reading paragraph inside the spotlight engine.
 *
 * The English text is always rendered verbatim through `ClickableText`, split
 * at spotlight and annotation boundaries with exact `sentenceOffset` values so
 * word lookup keeps working inside and outside both decorations. Matching is
 * decoration only: when the anchor quote cannot be located the paragraph is
 * still highlighted (no mark, no badge) and nothing throws.
 *
 * Paragraph-anchored annotations (`ANNOTATION` MemoryEvents) are rendered only
 * when an `AnnotationProvider` wraps the tree; without a provider this
 * component degrades to the pre-annotation behaviour with zero DOM changes.
 */

export interface SpotlightParagraphProps {
  paragraph: Paragraph;
  spotlight: SpotlightSnapshot;
  showTranslation: boolean;
  blockId: string;
  className?: string;
}

type SpotlightState = 'active' | 'dim' | 'normal';

const PARAGRAPH_BASE_CLASS =
  'rounded-md px-2 py-1 text-[length:var(--lexi-passage-fs,20px)] leading-8';
const PARAGRAPH_ACTIVE_CLASS = 'opacity-100 bg-amber-50 ring-2 ring-amber-300';
const PARAGRAPH_DIM_CLASS = 'opacity-35 transition-opacity';
const PARAGRAPH_NEUTRAL_CLASS = 'opacity-100';
const MARK_CLASS = 'rounded-sm bg-amber-200/80 px-0.5 text-slate-900';
const BADGE_CLASS =
  'ml-1 inline-block rounded bg-amber-300/80 px-1.5 py-0.5 align-middle text-xs font-medium text-amber-900';
const TRANSLATION_CLASS =
  'mt-1 block text-[length:var(--lexi-passage-fs,20px)] leading-relaxed text-slate-500';
const CONTROL_BAR_CLASS =
  'mt-1 flex flex-wrap items-center gap-2 rounded-md border border-slate-200 bg-white/90 px-2 py-1 text-xs text-slate-700';

const ANNOTATION_CLASS: Record<AnnotationStyle, Record<AnnotationColor, string>> = {
  highlight: {
    yellow: 'bg-yellow-200/80 text-slate-900',
    red: 'bg-red-200/80 text-slate-900',
    green: 'bg-emerald-200/80 text-slate-900',
    blue: 'bg-sky-200/80 text-slate-900',
  },
  underline: {
    yellow: 'underline decoration-yellow-500 decoration-2 underline-offset-4',
    red: 'underline decoration-red-500 decoration-2 underline-offset-4',
    green: 'underline decoration-emerald-500 decoration-2 underline-offset-4',
    blue: 'underline decoration-sky-500 decoration-2 underline-offset-4',
  },
  wavy: {
    yellow: 'underline decoration-wavy decoration-yellow-500 decoration-2 underline-offset-4',
    red: 'underline decoration-wavy decoration-red-500 decoration-2 underline-offset-4',
    green: 'underline decoration-wavy decoration-emerald-500 decoration-2 underline-offset-4',
    blue: 'underline decoration-wavy decoration-sky-500 decoration-2 underline-offset-4',
  },
};

/** Find the paragraph anchor whose id is active, if any. */
function resolveActiveAnchor(
  paragraph: Paragraph,
  activeAnchorId: string | null,
): ParagraphAnchor | null {
  if (activeAnchorId === null) {
    return null;
  }
  // Schema-valid paragraphs always carry an anchors array; this guard keeps a
  // hand-built or not-yet-validated paragraph from throwing inside render.
  const anchors = Array.isArray(paragraph.anchors) ? paragraph.anchors : [];
  return anchors.find((anchor) => anchor.id === activeAnchorId) ?? null;
}

interface PendingAnnotation {
  start: number;
  end: number;
}

export function SpotlightParagraph({
  paragraph,
  spotlight,
  showTranslation,
  blockId,
  className,
}: SpotlightParagraphProps): ReactNode {
  const paragraphRef = useRef<HTMLParagraphElement | null>(null);
  const annotationContext = useAnnotations();
  const [pending, setPending] = useState<PendingAnnotation | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [annotationError, setAnnotationError] = useState<string | null>(null);
  const [activeAnnotationId, setActiveAnnotationId] = useState<string | null>(null);

  const tool = annotationContext?.tool ?? 'off';
  const isAnnotating = annotationContext !== null && tool !== 'off';

  const isFocusPhase = spotlight.phase === 'evidence' || spotlight.phase === 'answer';
  // Resolve anchors only in the focus phases: a stale activeAnchorId left over
  // from an earlier phase must never keep a mark alive during question/idle.
  const activeAnchor = isFocusPhase
    ? resolveActiveAnchor(paragraph, spotlight.activeAnchorId)
    : null;
  const hitByAnchor = activeAnchor !== null;
  const hitByParagraph = isFocusPhase && spotlight.activeParagraphId === paragraph.id;
  const isHit = hitByAnchor || hitByParagraph;
  // Only dim when the snapshot actually points at some evidence. A question
  // without an evidence anchor reaches `answer` with both ids null; dimming
  // every paragraph there would leave the board with nothing readable.
  const hasFocusTarget =
    isFocusPhase && (spotlight.activeAnchorId !== null || spotlight.activeParagraphId !== null);

  const state: SpotlightState = !hasFocusTarget ? 'normal' : isHit ? 'active' : 'dim';
  const stateClass =
    state === 'active'
      ? PARAGRAPH_ACTIVE_CLASS
      : state === 'dim'
        ? PARAGRAPH_DIM_CLASS
        : PARAGRAPH_NEUTRAL_CLASS;

  // The anchor range depends only on the paragraph and the active anchor; a
  // missing or unmatched quote yields null and degrades to a paragraph-only
  // highlight instead of throwing.
  const range: AnchorRange | null =
    activeAnchor === null ? null : locateAnchor(paragraph, activeAnchor);

  const paragraphAnnotations: AnnotationEvent[] =
    annotationContext === null
      ? []
      : annotationContext.annotations.filter(
          (event) => event.blockId === blockId && event.paragraphId === paragraph.id,
        );
  const spotlightRange: SpotlightRange | null =
    range === null ? null : { start: range.start, end: range.end };
  const segments = splitAnnotatedSegments(paragraph.en, spotlightRange, paragraphAnnotations);
  const activeAnnotation =
    activeAnnotationId === null
      ? null
      : (paragraphAnnotations.find((event) => event.id === activeAnnotationId) ?? null);

  const scrollAnchorId = activeAnchor?.id ?? null;
  useEffect(() => {
    if (!isHit) {
      return;
    }
    const node = paragraphRef.current;
    // jsdom (and older browsers) expose no scrollIntoView; feature-detect so
    // tests and non-browser hosts never throw.
    if (node !== null && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [isHit, scrollAnchorId, paragraph.id]);

  // Drop any in-progress selection when the paragraph changes or the
  // annotation tool is switched off (for example back to word lookup).
  useEffect(() => {
    if (!isAnnotating) {
      setPending(null);
      setNote('');
      setAnnotationError(null);
    }
  }, [isAnnotating, paragraph.id]);

  useEffect(() => {
    setPending(null);
    setNote('');
    setAnnotationError(null);
    setActiveAnnotationId(null);
  }, [paragraph.id]);

  const handleParagraphMouseUp = (event: ReactMouseEvent<HTMLParagraphElement>): void => {
    if (!isAnnotating || annotationContext === null) return;
    const target = event.target as Element | null;
    if (target !== null && typeof target.closest === 'function') {
      if (target.closest('[data-annotation-ui="true"]') !== null) return;
    }
    const root = paragraphRef.current;
    if (root === null) return;
    const selected = resolveSelectionOffsets(root, paragraph.en);
    if (selected === null) return;
    setPending(selected);
    setNote('');
    setAnnotationError(null);
    setActiveAnnotationId(null);
  };

  const handleConfirm = async (): Promise<void> => {
    if (annotationContext === null || pending === null || saving) return;
    setSaving(true);
    setAnnotationError(null);
    try {
      const trimmed = note.trim();
      const created = await annotationContext.addAnnotation({
        blockId,
        paragraphId: paragraph.id,
        startOffset: pending.start,
        endOffset: pending.end,
        ...(trimmed === '' ? {} : { note: trimmed }),
      });
      if (created === null) {
        setAnnotationError('保存批注失败，请稍后重试');
        return;
      }
      setPending(null);
      setNote('');
    } catch {
      setAnnotationError('保存批注失败，请稍后重试');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string): Promise<void> => {
    if (annotationContext === null) return;
    setAnnotationError(null);
    try {
      await annotationContext.removeAnnotation(id);
      setActiveAnnotationId((current) => (current === id ? null : current));
    } catch {
      setAnnotationError('删除批注失败，请稍后重试');
    }
  };

  const renderSegment = (segment: AnnotatedSegment): ReactNode => {
    let content: ReactNode = (
      <ClickableText
        text={segment.text}
        sentenceSource={paragraph.en}
        sentenceOffset={segment.start}
        blockId={blockId}
      />
    );
    for (const annotation of segment.annotations) {
      const interactive =
        isAnnotating || (annotation.note !== undefined && annotation.note.trim() !== '');
      const color = annotation.color ?? 'yellow';
      const styleClass = ANNOTATION_CLASS[annotation.style][color];
      content = (
        <span
          key={annotation.id}
          data-testid="annotation-mark"
          data-annotation-id={annotation.id}
          data-annotation-style={annotation.style}
          data-annotation-color={color}
          data-annotation-start={annotation.startOffset}
          data-annotation-end={annotation.endOffset}
          className={[styleClass, interactive ? 'cursor-pointer' : ''].join(' ').trim()}
          onClick={
            interactive
              ? () => {
                  setActiveAnnotationId(annotation.id);
                }
              : undefined
          }
        >
          {content}
        </span>
      );
    }
    return <Fragment key={`segment-${segment.start}`}>{content}</Fragment>;
  };

  const rendered: ReactNode[] = [];
  let cursor = 0;
  while (cursor < segments.length) {
    const segment = segments[cursor];
    if (segment === undefined) break;
    if (spotlightRange !== null && segment.inSpotlight) {
      const group: ReactNode[] = [];
      while (cursor < segments.length) {
        const current = segments[cursor];
        if (current === undefined || !current.inSpotlight) break;
        group.push(renderSegment(current));
        cursor += 1;
      }
      rendered.push(
        <mark
          key={`spotlight-${segment.start}`}
          data-spotlight-anchor={activeAnchor?.id}
          data-testid="spotlight-anchor-mark"
          className={MARK_CLASS}
        >
          {group}
        </mark>,
      );
      rendered.push(
        <span
          key={`badge-${segment.start}`}
          data-testid="anchor-badge"
          data-annotation-ignore="true"
          className={BADGE_CLASS}
        >
          依据
        </span>,
      );
      continue;
    }
    rendered.push(renderSegment(segment));
    cursor += 1;
  }

  const paragraphClassName = [PARAGRAPH_BASE_CLASS, stateClass, className]
    .filter((value): value is string => value !== undefined && value !== '')
    .join(' ');

  return (
    <p
      ref={paragraphRef}
      data-testid="spotlight-paragraph"
      data-spotlight-paragraph={paragraph.id}
      data-spotlight-state={state}
      className={paragraphClassName}
      onMouseUp={handleParagraphMouseUp}
    >
      {rendered}
      {showTranslation && paragraph.zh ? (
        <span
          data-testid="paragraph-translation"
          data-annotation-ignore="true"
          lang="zh-CN"
          className={TRANSLATION_CLASS}
        >
          {paragraph.zh}
        </span>
      ) : null}
      {activeAnnotation !== null ? (
        <span
          data-testid="annotation-detail"
          data-annotation-ui="true"
          data-annotation-ignore="true"
          className={CONTROL_BAR_CLASS}
        >
          <span data-testid="annotation-note" className="flex-1 whitespace-pre-wrap">
            {activeAnnotation.note !== undefined && activeAnnotation.note.trim() !== ''
              ? activeAnnotation.note
              : '（无备注）'}
          </span>
          <button
            type="button"
            data-testid="annotation-delete"
            onClick={() => void handleDelete(activeAnnotation.id)}
            className="rounded border border-red-300 bg-red-50 px-1.5 py-0.5 font-medium text-red-700 hover:bg-red-100"
          >
            删除批注
          </button>
        </span>
      ) : null}
      {pending !== null && isAnnotating ? (
        <span
          data-testid="annotation-confirm"
          data-annotation-ui="true"
          data-annotation-ignore="true"
          className={CONTROL_BAR_CLASS}
        >
          <span className="font-medium text-sky-800">
            标记「{paragraph.en.slice(pending.start, pending.end)}」
          </span>
          <input
            type="text"
            data-testid="annotation-note-input"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="备注（可选）"
            className="min-w-[8rem] flex-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs"
          />
          <button
            type="button"
            data-testid="annotation-confirm-save"
            disabled={saving}
            onClick={() => void handleConfirm()}
            className="rounded bg-sky-600 px-2 py-0.5 font-medium text-white hover:bg-sky-700 disabled:opacity-50"
          >
            {saving ? '保存中…' : '标记'}
          </button>
          <button
            type="button"
            data-testid="annotation-confirm-cancel"
            disabled={saving}
            onClick={() => {
              setPending(null);
              setNote('');
              setAnnotationError(null);
            }}
            className="rounded border border-slate-300 bg-white px-2 py-0.5 text-slate-600 hover:bg-slate-50"
          >
            取消
          </button>
        </span>
      ) : null}
      {annotationError !== null ? (
        <span
          data-testid="annotation-error"
          role="alert"
          data-annotation-ui="true"
          data-annotation-ignore="true"
          className="mt-1 block text-xs text-red-600"
        >
          {annotationError}
        </span>
      ) : null}
    </p>
  );
}

export default SpotlightParagraph;
