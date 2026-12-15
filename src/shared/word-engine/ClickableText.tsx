import { useCallback } from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { findContextVocabMatch } from './context-vocab-match';
import { extractSentenceAt } from './sentence';
import { useWordEngine } from './WordEngineProvider';
import type { AnchorRect } from './types';

/**
 * Clickable word tokens inside an otherwise untouched run of text.
 *
 * The rendered DOM preserves the original `text` character for character:
 * every whitespace run, newline and punctuation mark is emitted verbatim, so
 * `container.textContent === text` always holds. Only word tokens are wrapped
 * in `role="button"` spans; token offsets are UTF-16 code-unit indices into the
 * original `text`, which is exactly what `extractSentenceAt` consumes.
 */

/** English words, allowing internal apostrophes and hyphens (`don't`, `well-known`). */
const WORD_TOKEN_SOURCE = "[A-Za-z]+(?:['’\\-][A-Za-z]+)*";

/** Base token class; unchanged for tokens that are not highlighted. */
const TOKEN_CLASS = 'cursor-pointer rounded px-0.5 hover:bg-amber-100 focus:bg-amber-100 focus:outline-none';
/** Soft sky underline for a token that is in the material's `contextVocab`. */
const CONTEXT_VOCAB_MARK = 'underline decoration-sky-400 decoration-2 underline-offset-4';
/** Amber dashed underline for a familiar-word-new-meaning entry. */
const FAMILIAR_MARK = 'underline decoration-amber-500 decoration-dashed decoration-2 underline-offset-4';

function tokenClassName(matched: boolean, familiar: boolean): string {
  if (!matched) return TOKEN_CLASS;
  return `${TOKEN_CLASS} ${familiar ? FAMILIAR_MARK : CONTEXT_VOCAB_MARK}`;
}

export interface ClickableTextProps {
  /** Original text; rendered verbatim between clickable word tokens. */
  text: string;
  /**
   * Full source sentence/paragraph when `text` is only a slice of it (for
   * example the before / quote / after pieces rendered around a spotlight
   * mark). When provided, sentence extraction runs against this source using
   * `sentenceOffset + part.start/part.end`, so the recorded `sentence` is the
   * whole sentence even for slices. `tokenStart` / `tokenEnd` stay local to
   * `text`. When omitted, behaviour is unchanged: the sentence is extracted
   * from `text` with local offsets and `sentenceOffset` is ignored.
   */
  sentenceSource?: string;
  /**
   * UTF-16 offset of `text` inside `sentenceSource`; ignored unless
   * `sentenceSource` is provided. Defaults to `0`.
   */
  sentenceOffset?: number;
  /** Overrides the provider's default block id for recorded lookup events. */
  blockId?: string;
  className?: string;
  /** Container element; defaults to `span`. */
  as?: 'p' | 'div' | 'span';
  /** Accessible label for the container. */
  'aria-label'?: string;
  /** Alternate camelCase spelling for `aria-label`. */
  ariaLabel?: string;
}

interface TextPart {
  key: string;
  kind: 'text' | 'word';
  value: string;
  start: number;
  end: number;
}

/** Split `text` into verbatim gaps and clickable word tokens with exact offsets. */
export function splitWordTokens(text: string): TextPart[] {
  const parts: TextPart[] = [];
  const pattern = new RegExp(WORD_TOKEN_SOURCE, 'g');
  let cursor = 0;
  let match = pattern.exec(text);
  while (match !== null) {
    const value = match[0] ?? '';
    const start = match.index;
    const end = start + value.length;
    if (value.length === 0) {
      // Defensive: the pattern cannot match the empty string, but never loop
      // forever if it ever does.
      pattern.lastIndex += 1;
    } else {
      if (start > cursor) {
        parts.push({
          key: `text-${cursor}`,
          kind: 'text',
          value: text.slice(cursor, start),
          start: cursor,
          end: start,
        });
      }
      parts.push({ key: `word-${start}`, kind: 'word', value, start, end });
      cursor = end;
    }
    match = pattern.exec(text);
  }
  if (cursor < text.length) {
    parts.push({
      key: `text-${cursor}`,
      kind: 'text',
      value: text.slice(cursor),
      start: cursor,
      end: text.length,
    });
  }
  return parts;
}

/** Convert a DOMRect-like object into the serializable `AnchorRect` contract. */
function toAnchorRect(rect: DOMRect): AnchorRect {
  return {
    left: rect.left,
    top: rect.top,
    right: rect.right,
    bottom: rect.bottom,
    width: rect.width,
    height: rect.height,
  };
}

export function ClickableText({
  text,
  sentenceSource,
  sentenceOffset = 0,
  blockId,
  className,
  as = 'span',
  'aria-label': ariaLabel,
  ariaLabel: ariaLabelAlt,
}: ClickableTextProps): ReactNode {
  const engine = useWordEngine();
  const label = ariaLabel ?? ariaLabelAlt;
  const Tag = as;

  const activate = useCallback(
    (
      event: MouseEvent<HTMLSpanElement> | KeyboardEvent<HTMLSpanElement>,
      part: TextPart,
    ): void => {
      const anchorRect = toAnchorRect(event.currentTarget.getBoundingClientRect());
      // Without a sentenceSource, keep the historical behaviour byte for byte:
      // local offsets into `text`, and `sentenceOffset` is not applied.
      const sentence =
        sentenceSource === undefined
          ? extractSentenceAt(text, part.start, part.end)
          : extractSentenceAt(
              sentenceSource,
              sentenceOffset + part.start,
              sentenceOffset + part.end,
            );
      engine.openWord({
        word: part.value,
        tokenStart: part.start,
        tokenEnd: part.end,
        sentence,
        blockId: blockId ?? engine.blockId,
        anchorRect,
      });
    },
    [blockId, engine, sentenceOffset, sentenceSource, text],
  );

  const handleClick = useCallback(
    (event: MouseEvent<HTMLSpanElement>, part: TextPart): void => {
      activate(event, part);
    },
    [activate],
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLSpanElement>, part: TextPart): void => {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
        event.preventDefault();
        activate(event, part);
      }
    },
    [activate],
  );

  const parts = splitWordTokens(text);
  const highlightVocab = engine.highlightContextVocab === true && (engine.contextVocab?.length ?? 0) > 0;
  const vocabItems = engine.contextVocab;

  return (
    <Tag
      className={className}
      aria-label={label}
      data-testid="clickable-text"
      style={{ whiteSpace: 'pre-wrap' }}
    >
      {parts.map((part) => {
        if (part.kind === 'text') {
          return <span key={part.key}>{part.value}</span>;
        }
        const match = highlightVocab ? findContextVocabMatch(vocabItems, part.value) : undefined;
        const familiar = match !== undefined && match.isFamiliarWordNewMeaning === true;
        return (
          <span
            key={part.key}
            role="button"
            tabIndex={0}
            data-word={part.value}
            data-token-start={part.start}
            data-token-end={part.end}
            data-testid="word-token"
            data-context-vocab={match !== undefined ? 'true' : undefined}
            data-familiar={familiar ? 'true' : undefined}
            className={tokenClassName(match !== undefined, familiar)}
            onClick={(event) => handleClick(event, part)}
            onKeyDown={(event) => handleKeyDown(event, part)}
          >
            {part.value}
          </span>
        );
      })}
    </Tag>
  );
}
