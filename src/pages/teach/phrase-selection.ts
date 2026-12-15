/**
 * Pure selection → phrase extraction for prep-mode phrase collection.
 *
 * A teacher drag-selects English text in the reading area; this module turns
 * the browser `Selection`/`Range` into a normalised 2–8 word phrase plus the
 * viewport rect used to anchor the lightweight fixed-position button/form.
 * Nothing here imports React or touches storage: the collector owns the
 * interaction, this module owns the rules.
 *
 * jsdom (and any selection without layout) has no
 * `Range.getBoundingClientRect()` and every rect is zero. The rect reader is
 * therefore optional at runtime, and the panel position degrades to a safe
 * fixed coordinate (`left: 8, top: 8`) instead of throwing or going negative.
 */

/** Minimum number of English words in a collectable phrase. */
export const PHRASE_MIN_WORDS = 2;
/** Maximum number of English words in a collectable phrase. */
export const PHRASE_MAX_WORDS = 8;
/** One English word: starts with a letter, then letters, apostrophes, hyphens. */
export const PHRASE_WORD_PATTERN = /^[A-Za-z][A-Za-z'’\-]*$/;

/** Minimum distance kept between a panel and the viewport edges, in px. */
export const PHRASE_PANEL_MARGIN = 8;
/** Gap between the selection and its panel, in px. */
export const PHRASE_PANEL_GAP = 8;
/** Safe fixed coordinate used when the selection rect has no layout. */
export const PHRASE_FALLBACK_POSITION: PhrasePanelPosition = { left: 8, top: 8 };
/** Estimated size of the "＋ 存为重点短语" trigger button, in px. */
export const PHRASE_BUTTON_SIZE: PhrasePanelSize = { width: 196, height: 36 };
/** Estimated size of the save form before it is measured, in px. */
export const PHRASE_FORM_SIZE: PhrasePanelSize = { width: 320, height: 232 };

export interface PhraseRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface PhraseSelection {
  en: string;
  rect: PhraseRect;
}

export interface PhraseViewport {
  width: number;
  height: number;
}

export interface PhrasePanelSize {
  width: number;
  height: number;
}

export interface PhrasePanelPosition {
  left: number;
  top: number;
}

/**
 * Structural view of a `Range`. A DOM `Range` satisfies it; tests can stub it
 * without a layout engine. `getBoundingClientRect` is optional because jsdom
 * does not implement it on `Range`.
 */
export interface PhraseRangeSource {
  readonly collapsed: boolean;
  readonly commonAncestorContainer: Node;
  toString(): string;
  getBoundingClientRect?: () => Partial<PhraseRect> | null;
}

/** Structural view of a `Selection`; a DOM `Selection` satisfies it. */
export interface PhraseSelectionSource {
  readonly rangeCount: number;
  getRangeAt(index: number): PhraseRangeSource;
}

const ZERO_RECT: PhraseRect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return max < min ? min : Math.min(Math.max(value, min), max);
}

/**
 * Normalise raw selected text into a collectable phrase, or `null`.
 *
 * Steps: collapse all whitespace runs to one space, trim, strip leading and
 * trailing non-letter punctuation (quotes, brackets, commas, ellipses, …),
 * split on spaces, require 2–8 words, and require every word to start with an
 * English letter (hyphens and apostrophes are allowed inside a word). Pure
 * punctuation, single words, more than 8 words, internal punctuation and
 * digits are rejected.
 */
export function normalizePhraseText(raw: string): string | null {
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  if (collapsed === '') return null;
  const core = collapsed.replace(/^[^A-Za-z]+/, '').replace(/[^A-Za-z]+$/, '');
  if (core === '') return null;
  const words = core.split(' ');
  if (words.length < PHRASE_MIN_WORDS || words.length > PHRASE_MAX_WORDS) return null;
  for (const word of words) {
    if (!PHRASE_WORD_PATTERN.test(word)) return null;
  }
  return core;
}

function toPhraseRect(rect: Partial<PhraseRect> | null | undefined): PhraseRect {
  if (rect === null || rect === undefined) return ZERO_RECT;
  return {
    left: finiteOr(rect.left ?? 0, 0),
    top: finiteOr(rect.top ?? 0, 0),
    right: finiteOr(rect.right ?? 0, 0),
    bottom: finiteOr(rect.bottom ?? 0, 0),
    width: finiteOr(rect.width ?? 0, 0),
    height: finiteOr(rect.height ?? 0, 0),
  };
}

/** Read the selection rect, tolerating a missing method or a broken getter. */
function readRangeRect(range: PhraseRangeSource): PhraseRect {
  const getter = range.getBoundingClientRect;
  if (typeof getter !== 'function') return ZERO_RECT;
  try {
    return toPhraseRect(getter.call(range));
  } catch {
    return ZERO_RECT;
  }
}

/**
 * Extract a collectable phrase from a non-collapsed range that sits inside
 * `container` (the range's common ancestor must be the container or a
 * descendant, so selections spanning inline nodes are allowed). Returns
 * `null` for a collapsed range, an outside selection or invalid text.
 */
export function extractPhraseFromRange(
  container: Node,
  range: PhraseRangeSource | null | undefined,
): PhraseSelection | null {
  if (range === null || range === undefined || range.collapsed) return null;
  const ancestor = range.commonAncestorContainer;
  if (ancestor === null || ancestor === undefined) return null;
  if (!container.contains(ancestor)) return null;
  const en = normalizePhraseText(range.toString());
  if (en === null) return null;
  return { en, rect: readRangeRect(range) };
}

/**
 * Extract a collectable phrase from the first range of a selection. A missing
 * selection, zero ranges or a throwing `getRangeAt` yields `null`.
 */
export function extractPhraseFromSelection(
  container: Node,
  selection: PhraseSelectionSource | null | undefined,
): PhraseSelection | null {
  if (selection === null || selection === undefined) return null;
  if (selection.rangeCount <= 0) return null;
  let range: PhraseRangeSource | null;
  try {
    range = selection.getRangeAt(0);
  } catch {
    return null;
  }
  return extractPhraseFromRange(container, range);
}

/** A zero rect carries no layout information (jsdom or a missing method). */
export function isDegenerateRect(rect: PhraseRect): boolean {
  const values = [rect.left, rect.top, rect.right, rect.bottom, rect.width, rect.height];
  if (values.some((value) => !Number.isFinite(value))) return true;
  return rect.left === 0 && rect.top === 0 && rect.width <= 0 && rect.height <= 0;
}

/**
 * Compute fixed-position coordinates for a panel anchored to a selection rect.
 *
 * - Degenerate rects fall back to `PHRASE_FALLBACK_POSITION` (`left: 8, top: 8`).
 * - Horizontally the panel aligns with the selection's left edge, clamped into
 *   the viewport; a viewport narrower than the panel degrades to the margin.
 * - Vertically the panel prefers below the selection and flips above when
 *   below overflows but above fits; otherwise the roomier side wins, then the
 *   result is clamped so the estimated box stays inside the viewport.
 */
export function positionPhrasePanel(
  rect: PhraseRect,
  viewport: PhraseViewport,
  size: PhrasePanelSize,
): PhrasePanelPosition {
  if (isDegenerateRect(rect)) return { ...PHRASE_FALLBACK_POSITION };
  const margin = PHRASE_PANEL_MARGIN;
  const gap = PHRASE_PANEL_GAP;
  const width = Math.max(0, finiteOr(size.width, 0));
  const height = Math.max(0, finiteOr(size.height, 0));
  const viewportWidth = Math.max(0, finiteOr(viewport.width, 0));
  const viewportHeight = Math.max(0, finiteOr(viewport.height, 0));

  const leftLimit = viewportWidth - width - margin;
  const left = leftLimit < margin ? margin : clamp(rect.left, margin, leftLimit);

  const topLimit = viewportHeight - height - margin;
  const belowTop = rect.bottom + gap;
  const aboveTop = rect.top - gap - height;
  const belowFits = belowTop + height <= viewportHeight - margin;
  const aboveFits = aboveTop >= margin;
  let rawTop: number;
  if (belowFits) {
    rawTop = belowTop;
  } else if (aboveFits) {
    rawTop = aboveTop;
  } else {
    const roomAbove = rect.top - margin;
    const roomBelow = viewportHeight - margin - rect.bottom;
    rawTop = roomAbove > roomBelow ? aboveTop : belowTop;
  }
  const top = topLimit < margin ? margin : clamp(rawTop, margin, topLimit);
  return { left, top };
}
