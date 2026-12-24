/**
 * Keeps paragraph annotations attached to the right words after a paragraph's
 * English text is edited.
 *
 * Annotations are anchored as `blockId + paragraphId + [startOffset, endOffset)`
 * into `paragraph.en`. Editing the text without rebasing would leave every
 * annotation after the edit pointing at the wrong characters. This module
 * computes the minimal edit (common prefix/suffix) and moves, stretches,
 * relocates or—only when the annotated words are gone—drops each annotation.
 * Pure TypeScript except `rebaseAnnotationsForMaterialEdit`, which applies the
 * plan through the storage adapter.
 */
import type { Block, Material, MemoryEvent } from '../../schema';
import type { IStorageAdapter } from '../../storage/adapter';

export type AnnotationEvent = Extract<MemoryEvent, { type: 'ANNOTATION' }>;

export type RangeRebase =
  | { kind: 'keep' }
  | { kind: 'move'; startOffset: number; endOffset: number }
  | { kind: 'drop' };

function commonPrefix(a: string, b: string): number {
  const limit = Math.min(a.length, b.length);
  let index = 0;
  while (index < limit && a[index] === b[index]) index += 1;
  return index;
}

function commonSuffix(a: string, b: string, prefix: number): number {
  const limit = Math.min(a.length, b.length) - prefix;
  let count = 0;
  while (count < limit && a[a.length - 1 - count] === b[b.length - 1 - count]) count += 1;
  return count;
}

/** Index of the only occurrence of `needle` in `haystack`, or -1 (none / ambiguous). */
function uniqueIndexOf(haystack: string, needle: string): number {
  if (needle === '') return -1;
  const first = haystack.indexOf(needle);
  if (first === -1 || haystack.indexOf(needle, first + 1) !== -1) return -1;
  return first;
}

/** Rebases one `[start, end)` range from `oldText` onto `newText`. */
export function rebaseRange(
  oldText: string,
  newText: string,
  startOffset: number,
  endOffset: number,
): RangeRebase {
  if (oldText === newText) return { kind: 'keep' };
  const start = Math.max(0, Math.min(startOffset, oldText.length));
  const end = Math.max(start, Math.min(endOffset, oldText.length));
  if (end <= start) return { kind: 'drop' };

  const prefix = commonPrefix(oldText, newText);
  const suffix = commonSuffix(oldText, newText, prefix);
  const editStart = prefix; // first changed index in oldText
  const editEndOld = oldText.length - suffix; // end of changed region in oldText
  const delta = newText.length - oldText.length;

  // Entirely before the edit: offsets are unchanged.
  if (end <= editStart) {
    return start === startOffset && end === endOffset
      ? { kind: 'keep' }
      : { kind: 'move', startOffset: start, endOffset: end };
  }
  // Entirely after the edit: shift by the length change.
  if (start >= editEndOld) {
    return { kind: 'move', startOffset: start + delta, endOffset: end + delta };
  }
  // The edit happened strictly inside the annotated words: stretch/shrink it.
  if (start < editStart && end > editEndOld) {
    return { kind: 'move', startOffset: start, endOffset: end + delta };
  }
  // The edit touches the annotated words themselves: follow the exact quote
  // if it still appears exactly once, otherwise the annotation no longer
  // describes real text and is dropped rather than shown on the wrong words.
  const relocated = uniqueIndexOf(newText, oldText.slice(start, end));
  if (relocated !== -1) {
    return { kind: 'move', startOffset: relocated, endOffset: relocated + (end - start) };
  }
  return { kind: 'drop' };
}

function paragraphTexts(block: Block | undefined): Map<string, string> | null {
  if (block === undefined || !('paragraphs' in block) || !Array.isArray(block.paragraphs)) {
    return null;
  }
  return new Map(block.paragraphs.map((paragraph) => [paragraph.id, paragraph.en] as const));
}

export interface AnnotationRebasePlan {
  updates: AnnotationEvent[];
  deletions: string[];
}

/**
 * Plans annotation changes for a material edit. Only annotations whose
 * paragraph text actually changed (or whose paragraph/block disappeared)
 * are touched.
 */
export function planAnnotationRebase(
  previous: Material,
  next: Material,
  annotations: readonly AnnotationEvent[],
): AnnotationRebasePlan {
  const plan: AnnotationRebasePlan = { updates: [], deletions: [] };
  const oldBlocks = new Map(previous.blocks.map((block) => [block.id, block] as const));
  const newBlocks = new Map(next.blocks.map((block) => [block.id, block] as const));

  for (const annotation of annotations) {
    if (annotation.materialId !== previous.id) continue;
    const oldTexts = paragraphTexts(oldBlocks.get(annotation.blockId));
    const oldText = oldTexts?.get(annotation.paragraphId);
    // Unknown in the previous version: not ours to judge (keep untouched).
    if (oldText === undefined) continue;
    const newText = paragraphTexts(newBlocks.get(annotation.blockId))?.get(annotation.paragraphId);
    if (newText === undefined) {
      plan.deletions.push(annotation.id);
      continue;
    }
    const outcome = rebaseRange(oldText, newText, annotation.startOffset, annotation.endOffset);
    if (outcome.kind === 'drop') {
      plan.deletions.push(annotation.id);
    } else if (outcome.kind === 'move') {
      plan.updates.push({ ...annotation, startOffset: outcome.startOffset, endOffset: outcome.endOffset });
    }
  }
  return plan;
}

/** Applies the rebase for every class's annotations on this material. */
export async function rebaseAnnotationsForMaterialEdit(
  storage: IStorageAdapter,
  previous: Material,
  next: Material,
): Promise<AnnotationRebasePlan> {
  const events = await storage.queryMemoryEvents({ materialId: previous.id, type: 'ANNOTATION' });
  const annotations = events.filter((event): event is AnnotationEvent => event.type === 'ANNOTATION');
  const plan = planAnnotationRebase(previous, next, annotations);
  for (const updated of plan.updates) await storage.appendMemoryEvent(updated);
  for (const id of plan.deletions) await storage.deleteMemoryEvent(id);
  return plan;
}
