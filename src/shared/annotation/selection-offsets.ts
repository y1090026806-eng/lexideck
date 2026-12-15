import type { SpotlightRange } from './range-merge';

/**
 * DOM selection helpers for paragraph-anchored annotations.
 *
 * The rendered paragraph contains extra, non-announceable UI (anchor badge,
 * translation, note/confirm bars) marked with `data-annotation-ignore="true"`.
 * Those subtrees are excluded when measuring text offsets so a selection maps
 * back onto the exact offsets of `paragraph.en`.
 */

export const ANNOTATION_IGNORE_ATTR = 'data-annotation-ignore';

function isIgnored(node: Node): boolean {
  if (node.nodeType === Node.TEXT_NODE) {
    const parent = node.parentElement;
    return parent !== null && parent.closest(`[${ANNOTATION_IGNORE_ATTR}="true"]`) !== null;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return false;
  return (node as Element).closest(`[${ANNOTATION_IGNORE_ATTR}="true"]`) !== null;
}

/**
 * Walk `root`'s rendered text (skipping ignored subtrees) and return the
 * character offset of the `(node, offset)` DOM boundary, or null if the
 * boundary is not inside `root`.
 */
function offsetAtBoundary(root: HTMLElement, node: Node, offset: number): number | null {
  let total = 0;
  let result: number | null = null;

  const visit = (current: Node): boolean => {
    if (result !== null) return true;
    if (current.nodeType === Node.TEXT_NODE) {
      if (current === node) {
        const length = (current as Text).length;
        result = total + Math.max(0, Math.min(offset, length));
        return true;
      }
      total += (current as Text).length;
      return false;
    }
    if (current !== root && isIgnored(current)) return false;
    if (current === node) {
      const children = Array.from(current.childNodes);
      for (let index = 0; index < offset && index < children.length; index += 1) {
        const child = children[index];
        if (child !== undefined && visit(child)) return true;
      }
      result = total;
      return true;
    }
    for (const child of Array.from(current.childNodes)) {
      if (visit(child)) return true;
    }
    return false;
  };

  visit(root);
  return result;
}

/**
 * Resolve the current window selection to offsets into `expectedText`.
 * Returns null when there is no selection, when the selection is outside the
 * paragraph, or when the selected slice does not fall within the paragraph text.
 */
export function resolveSelectionOffsets(
  root: HTMLElement,
  expectedText: string,
): SpotlightRange | null {
  const selection = typeof window === 'undefined' ? null : window.getSelection();
  if (selection === null || selection.rangeCount === 0 || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  if (isIgnored(range.startContainer) || isIgnored(range.endContainer)) return null;

  const start = offsetAtBoundary(root, range.startContainer, range.startOffset);
  const end = offsetAtBoundary(root, range.endContainer, range.endOffset);
  if (start === null || end === null) return null;
  const from = Math.min(start, end);
  const to = Math.max(start, end);
  if (to <= from || to > expectedText.length) return null;
  return { start: from, end: to };
}

export default resolveSelectionOffsets;
