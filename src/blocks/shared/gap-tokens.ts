/**
 * Shared `{{id}}` gap parser for gap-matching / inline-choice / inline-fill.
 *
 * Paragraphs keep their original English in `en`, with placeholders such as
 * `{{36}}` where a gap sits. Splitting a paragraph yields:
 * - `text` parts: rendered through `<ClickableText />` with `sentenceSource` =
 *   `plainText` and `sentenceOffset` = `part.offset`, so clicking any word
 *   extracts the complete sentence across the gap;
 * - `gap` tokens: rendered by the block as its inline control (select / input),
 *   carrying the gap number and its offset in `plainText`.
 *
 * `renderGap` lets a block substitute the currently selected option text while
 * computing `plainText`, so words inside the inline preview still resolve to the
 * full sentence. The default replacement is `____`.
 */

export const DEFAULT_GAP_FILL = '____';

const GAP_TOKEN_SOURCE = '\\{\\{\\s*([^{}]+?)\\s*\\}\\}';

export interface GapTextPart {
  kind: 'text';
  text: string;
  /** UTF-16 offset of this text inside `plainText`. */
  offset: number;
}

export interface GapTokenPart {
  kind: 'gap';
  /** Trimmed text inside `{{...}}`, e.g. `36` from `{{36}}`. */
  gapNumber: string;
  /** Verbatim placeholder as it appeared in the source, e.g. `{{36}}`. */
  raw: string;
  /** UTF-16 offset of this gap's replacement inside `plainText`. */
  offset: number;
}

export type GapPart = GapTextPart | GapTokenPart;

export interface ParsedGapParagraph {
  parts: GapPart[];
  /** Text with each placeholder replaced by `renderGap(number)` or `____`. */
  plainText: string;
  /** Gap numbers in source order. */
  gapNumbers: string[];
}

export interface GapParseOptions {
  /** Replacement text for a gap when building `plainText`; defaults to `____`. */
  renderGap?: (gapNumber: string) => string;
}

export function parseGapParagraph(
  text: string,
  options: GapParseOptions = {},
): ParsedGapParagraph {
  const parts: GapPart[] = [];
  const gapNumbers: string[] = [];
  let plainText = '';
  let cursor = 0;
  const pattern = new RegExp(GAP_TOKEN_SOURCE, 'g');
  let match = pattern.exec(text);

  while (match !== null) {
    const raw = match[0] ?? '';
    const gapNumber = (match[1] ?? '').trim();
    const start = match.index;
    if (start > cursor) {
      const chunk = text.slice(cursor, start);
      parts.push({ kind: 'text', text: chunk, offset: plainText.length });
      plainText += chunk;
    }
    const replacement = options.renderGap?.(gapNumber) ?? DEFAULT_GAP_FILL;
    parts.push({ kind: 'gap', gapNumber, raw, offset: plainText.length });
    plainText += replacement;
    gapNumbers.push(gapNumber);
    cursor = start + raw.length;
    match = pattern.exec(text);
  }

  if (cursor < text.length) {
    const chunk = text.slice(cursor);
    parts.push({ kind: 'text', text: chunk, offset: plainText.length });
    plainText += chunk;
  }

  return { parts, plainText, gapNumbers };
}

/** True when at least one `{{...}}` placeholder exists in `text`. */
export function hasGapPlaceholder(text: string): boolean {
  return new RegExp(GAP_TOKEN_SOURCE).test(text);
}
