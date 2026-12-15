import type { BlockOfType } from '../../core/registry/block-plugin';

/** The inline-fill block narrowed from the schema union. */
export type InlineFillBlock = BlockOfType<'inline_fill'>;
/** One blank definition of an inline-fill block. */
export type InlineFillBlank = InlineFillBlock['blanks'][number];
/** One paragraph of an inline-fill block (English with `{{n}}` gaps + optional zh). */
export type InlineFillParagraph = InlineFillBlock['paragraphs'][number];

/**
 * Format a blank hint for display.
 *
 * Hints are authored as bare cue words (`be`, `walk`) and rendered inside
 * parentheses (`(be)`). Hints that already carry parentheses or whitespace-only
 * values are tolerated: empty hints render nothing, pre-wrapped hints are kept
 * verbatim so authors never see `((be))`.
 */
export function formatHint(hint: string | undefined): string | null {
  const trimmed = hint?.trim() ?? '';
  if (trimmed === '') return null;
  if (trimmed.startsWith('(') && trimmed.endsWith(')')) return trimmed;
  return `(${trimmed})`;
}

/**
 * Map gap numbers to their blank definitions. The first blank wins when a
 * number is duplicated so rendering is deterministic.
 */
export function indexBlanksByNumber(
  blanks: readonly InlineFillBlank[],
): Map<string, InlineFillBlank> {
  const byNumber = new Map<string, InlineFillBlank>();
  for (const blank of blanks) {
    if (!byNumber.has(blank.number)) byNumber.set(blank.number, blank);
  }
  return byNumber;
}

/** Index blanks by id (used for stable lookup of visible/selected blanks). */
export function indexBlanksById(
  blanks: readonly InlineFillBlank[],
): Map<string, InlineFillBlank> {
  const byId = new Map<string, InlineFillBlank>();
  for (const blank of blanks) byId.set(blank.id, blank);
  return byId;
}
