import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { SpotlightSnapshot } from '../../core/registry/step-types';
import { ClickableText } from '../word-engine';
import { locateAnchor } from './anchor-matcher';
import type { AnchorRange, Paragraph, ParagraphAnchor } from './anchor-matcher';

export type { Paragraph } from './anchor-matcher';

/**
 * One reading paragraph inside the spotlight engine.
 *
 * The English text is always rendered verbatim through `ClickableText`, split
 * at spotlight boundaries with exact `sentenceOffset` values so word lookup
 * keeps working inside and outside the highlight. Matching is decoration only:
 * when the anchor quote cannot be located the paragraph is still highlighted
 * (no mark, no badge) and nothing throws.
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

export function SpotlightParagraph({
  paragraph,
  spotlight,
  showTranslation,
  blockId,
  className,
}: SpotlightParagraphProps): ReactNode {
  const paragraphRef = useRef<HTMLParagraphElement | null>(null);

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

  let rendered: ReactNode = null;
  if (paragraph.en.length > 0) {
    if (range === null) {
      rendered = (
        <ClickableText
          text={paragraph.en}
          sentenceSource={paragraph.en}
          sentenceOffset={0}
          blockId={blockId}
        />
      );
    } else {
      const start = Math.max(0, Math.min(range.start, paragraph.en.length));
      const end = Math.max(start, Math.min(range.end, paragraph.en.length));
      const before = paragraph.en.slice(0, start);
      const quote = paragraph.en.slice(start, end);
      const after = paragraph.en.slice(end);
      rendered = (
        <>
          {before.length > 0 ? (
            <ClickableText
              text={before}
              sentenceSource={paragraph.en}
              sentenceOffset={0}
              blockId={blockId}
            />
          ) : null}
          {quote.length > 0 ? (
            <>
              <mark
                data-spotlight-anchor={activeAnchor?.id}
                data-testid="spotlight-anchor-mark"
                className={MARK_CLASS}
              >
                <ClickableText
                  text={quote}
                  sentenceSource={paragraph.en}
                  sentenceOffset={start}
                  blockId={blockId}
                />
              </mark>
              <span data-testid="anchor-badge" className={BADGE_CLASS}>
                依据
              </span>
            </>
          ) : null}
          {after.length > 0 ? (
            <ClickableText
              text={after}
              sentenceSource={paragraph.en}
              sentenceOffset={end}
              blockId={blockId}
            />
          ) : null}
        </>
      );
    }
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
    >
      {rendered}
      {showTranslation && paragraph.zh ? (
        <span data-testid="paragraph-translation" lang="zh-CN" className={TRANSLATION_CLASS}>
          {paragraph.zh}
        </span>
      ) : null}
    </p>
  );
}

export default SpotlightParagraph;
