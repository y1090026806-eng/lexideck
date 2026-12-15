/**
 * Pure lookups shared by the gap-matching views.
 *
 * Everything here is derived from the schema block; nothing is cached or
 * mutated, so TeachView / PrintView / getStepTargets always agree on which
 * paragraph and option a gap number refers to.
 */
import { DEFAULT_GAP_FILL, parseGapParagraph } from '../shared';
import type { GapItem, GapMatchingBlock, GapOption, GapParagraphModel, GapSelections } from './types';

/** First gap whose `number` matches the placeholder number in the text. */
export function findGapByNumber(block: GapMatchingBlock, gapNumber: string): GapItem | undefined {
  return block.gaps.find((gap) => gap.number === gapNumber);
}

/** First option with the given label (A–G); labels are the selection keys. */
export function findOptionByLabel(block: GapMatchingBlock, label: string): GapOption | undefined {
  return block.options.find((option) => option.label === label);
}

/** The option currently selected for a gap, if any valid label is selected. */
export function gapSelectedOption(
  block: GapMatchingBlock,
  gap: GapItem,
  selections: GapSelections,
): GapOption | undefined {
  const label = selections[gap.id];
  return label === undefined ? undefined : findOptionByLabel(block, label);
}

/**
 * The text substituted for a `{{number}}` placeholder in the rendered
 * `plainText`: the selected option's full English sentence for a *visible*
 * gap, otherwise the neutral `____` fill. Keeping this rule in one place makes
 * the paragraph text, the inline preview and its word-lookup offsets agree.
 */
export function resolveGapFillText(
  block: GapMatchingBlock,
  gapNumber: string,
  selections: GapSelections,
  visibleGapIds: ReadonlySet<string>,
): string {
  const gap = findGapByNumber(block, gapNumber);
  if (gap === undefined || !visibleGapIds.has(gap.id)) return DEFAULT_GAP_FILL;
  return gapSelectedOption(block, gap, selections)?.text ?? DEFAULT_GAP_FILL;
}

/** Paragraph containing the `{{number}}` placeholder, found via the shared parser. */
export function findGapParagraph(block: GapMatchingBlock, gapNumber: string): GapParagraphModel | undefined {
  return block.paragraphs.find((paragraph) =>
    parseGapParagraph(paragraph.en).gapNumbers.includes(gapNumber),
  );
}
