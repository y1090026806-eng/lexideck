/**
 * Immutable update helpers for the QuickEdit view.
 *
 * Every helper spreads the existing object so ids, gap numbers and option
 * labels are preserved; only the explicitly edited field changes.
 */
import type { GapItem, GapMatchingBlock, GapOption, GapParagraphModel } from './types';

export type GapPatch = Partial<Pick<GapItem, 'answer' | 'cohesionSignals' | 'analysis' | 'knowledgeTag'>>;
export type OptionPatch = Partial<Pick<GapOption, 'text' | 'zh'>>;
export type ParagraphPatch = Partial<Pick<GapParagraphModel, 'en' | 'zh'>>;

export function updateBlockTitle(block: GapMatchingBlock, title: string): GapMatchingBlock {
  if (block.title === title) return block;
  return { ...block, title };
}

export function updateParagraph(
  block: GapMatchingBlock,
  paragraphId: string,
  patch: ParagraphPatch,
): GapMatchingBlock {
  return {
    ...block,
    paragraphs: block.paragraphs.map((paragraph) =>
      paragraph.id === paragraphId ? { ...paragraph, ...patch } : paragraph,
    ),
  };
}

export function updateOption(
  block: GapMatchingBlock,
  label: string,
  patch: OptionPatch,
): GapMatchingBlock {
  return {
    ...block,
    options: block.options.map((option) =>
      option.label === label ? { ...option, ...patch } : option,
    ),
  };
}

export function updateGap(block: GapMatchingBlock, gapId: string, patch: GapPatch): GapMatchingBlock {
  return {
    ...block,
    gaps: block.gaps.map((gap) => (gap.id === gapId ? { ...gap, ...patch } : gap)),
  };
}

/** Split the comma-separated signals draft; accepts ASCII / full-width separators. */
export function parseCohesionSignals(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const chunk of raw.split(/[,，;；\n]/)) {
    const signal = chunk.trim().replace(/\s+/g, ' ');
    if (signal.length === 0) continue;
    const key = signal.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(signal);
  }
  return result;
}

export function arraysEqual(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}
