/**
 * Pure anchor-quote matching for the spotlight engine.
 *
 * A paragraph carries `anchors: [{ id, quote }]`; the spotlight snapshot only
 * carries `activeAnchorId`. This module maps that anchor back onto a half-open
 * UTF-16 range of `paragraph.en` so the paragraph component can wrap exactly
 * the quoted evidence in a `<mark>` while keeping the rest of the text
 * verbatim (and therefore clickable through the shared word engine).
 *
 * Matching rules (zero React, zero DOM, never throws):
 * 1. Exact `indexOf` first — the quote as written is preferred.
 * 2. Fallback: fold every whitespace run in both text and quote to a single
 *    space, trim the quote, and map the match back to the original range (so
 *    `The  key\n evidence` matches the quote `key evidence`).
 * 3. Empty / whitespace-only quotes, empty text and missing matches return
 *    `null`. Matching is case-sensitive. Regex metacharacters are literal.
 */
import type { Paragraph, ParagraphAnchor } from '../../core/schema';

export type { Paragraph, ParagraphAnchor };

/** Half-open `[start, end)` UTF-16 range into the original paragraph text. */
export interface AnchorRange {
  start: number;
  end: number;
}

/**
 * Anything `locateAnchor` accepts as an anchor target: an anchor object (or
 * any `{ quote, id? }`), or an anchor id to resolve against the paragraph.
 */
export interface AnchorQuoteLike {
  quote: string;
  id?: string;
}

export type AnchorTarget = AnchorQuoteLike | string | null | undefined;

const WHITESPACE = /\s/;

/** True when `ch` is a single whitespace character (`\s`, including `\n`/`\t`). */
function isWhitespace(ch: string): boolean {
  return WHITESPACE.test(ch);
}

/** Collapse every whitespace run to one ASCII space and trim the ends. */
function foldWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

interface FoldedText {
  /** Text with every whitespace run replaced by a single space. */
  text: string;
  /** Original UTF-16 index for each character of `text`. */
  map: number[];
}

/**
 * Fold whitespace runs in `text` to one space while remembering where each
 * folded character came from. The first character of a whitespace run maps to
 * the run's first original index; every other character maps to itself.
 */
function foldWithMap(text: string): FoldedText {
  let folded = '';
  const map: number[] = [];
  let index = 0;
  while (index < text.length) {
    if (isWhitespace(text.charAt(index))) {
      let end = index + 1;
      while (end < text.length && isWhitespace(text.charAt(end))) {
        end += 1;
      }
      folded += ' ';
      map.push(index);
      index = end;
    } else {
      folded += text.charAt(index);
      map.push(index);
      index += 1;
    }
  }
  return { text: folded, map };
}

/**
 * Locate `quote` inside `text` and return the original `[start, end)` range.
 *
 * Returns `null` for empty text, empty / whitespace-only quotes, and quotes
 * that cannot be found. The exact range is returned when the quote appears
 * verbatim; otherwise the whitespace-folded range is returned, spanning the
 * original whitespace characters. Case-sensitive; never throws.
 */
export function findAnchorRange(text: string, quote: string): AnchorRange | null {
  if (typeof text !== 'string' || typeof quote !== 'string') {
    return null;
  }
  if (text.length === 0 || quote.trim().length === 0) {
    return null;
  }

  const exactIndex = text.indexOf(quote);
  if (exactIndex !== -1) {
    return { start: exactIndex, end: exactIndex + quote.length };
  }

  const foldedQuote = foldWhitespace(quote);
  if (foldedQuote.length === 0) {
    return null;
  }
  const folded = foldWithMap(text);
  const matchIndex = folded.text.indexOf(foldedQuote);
  if (matchIndex === -1) {
    return null;
  }
  // `foldedQuote` is trimmed, so it neither starts nor ends with a space: the
  // first mapped index is the first real character and the last mapped index
  // is the last real character of the original span.
  const start = folded.map[matchIndex];
  const last = folded.map[matchIndex + foldedQuote.length - 1];
  if (start === undefined || last === undefined) {
    return null;
  }
  return { start, end: last + 1 };
}

/**
 * Locate an anchor inside a paragraph.
 *
 * `anchor` may be an anchor object (its `quote` is matched) or an anchor id
 * string (resolved through `paragraph.anchors`). Returns `null` when the id is
 * unknown, the quote is empty / whitespace-only, or the quote does not appear
 * in `paragraph.en`.
 */
export function locateAnchor(
  paragraph: Pick<Paragraph, 'en' | 'anchors'>,
  anchor: AnchorTarget,
): AnchorRange | null {
  if (paragraph === null || typeof paragraph !== 'object') {
    return null;
  }
  const text = paragraph.en;
  if (typeof text !== 'string' || anchor === null || anchor === undefined) {
    return null;
  }

  let quote: string | undefined;
  if (typeof anchor === 'string') {
    if (anchor.length === 0 || !Array.isArray(paragraph.anchors)) {
      return null;
    }
    quote = paragraph.anchors.find((candidate) => candidate.id === anchor)?.quote;
  } else if (typeof anchor === 'object' && typeof anchor.quote === 'string') {
    quote = anchor.quote;
  }
  if (quote === undefined) {
    return null;
  }
  return findAnchorRange(text, quote);
}

/** Alias for `findAnchorRange` for callers that think in terms of quotes. */
export const matchAnchorQuote = findAnchorRange;
