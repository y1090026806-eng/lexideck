/**
 * Pure geometry for the word popover.
 *
 * The popover is `position: fixed`, so its coordinates live in the viewport.
 * Given the clicked token's viewport rect, this module decides whether the
 * popover goes below or above the token and clamps it so it never leaves the
 * viewport (narrow/short viewports degrade to the margin instead of producing
 * negative coordinates).
 */

import type { AnchorRect } from './types';

/** Preferred popover width in px. */
export const POPOVER_WIDTH = 320;
/** Estimated popover height in px used for placement before it is measured. */
export const POPOVER_ESTIMATED_HEIGHT = 220;
/** Minimum distance in px kept between the popover and the viewport edges. */
export const POPOVER_MARGIN = 8;
/** Gap in px between the clicked token and the popover. */
export const POPOVER_GAP = 8;

export type PopoverPlacement = 'above' | 'below';

export interface PopoverViewport {
  width: number;
  height: number;
}

export interface PopoverPositionOptions {
  /** Popover width override (defaults to `POPOVER_WIDTH`). */
  width?: number;
  /** Estimated popover height override (defaults to `POPOVER_ESTIMATED_HEIGHT`). */
  height?: number;
  /** Viewport margin override (defaults to `POPOVER_MARGIN`). */
  margin?: number;
}

export interface PopoverPosition {
  left: number;
  top: number;
  placement: PopoverPlacement;
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) {
    return min;
  }
  return Math.min(Math.max(value, min), max);
}

/**
 * Compute the fixed-position coordinates for the word popover.
 *
 * - Horizontally the popover aligns with `anchor.left`, then is clamped into
 *   `[margin, viewport.width - width - margin]`; when the viewport is narrower
 *   than `width + 2 * margin` it degrades to `margin` (never negative).
 * - Vertically it prefers below the anchor (`anchor.bottom + gap`) and flips
 *   above (`anchor.top - gap - height`) when the space below is insufficient
 *   and the space above fits. When neither side fits it picks the roomier side.
 * - `left` and `top` are clamped one last time so the estimated box stays
 *   inside the viewport, and `placement` always matches the final position.
 */
export function computePopoverPosition(
  anchor: AnchorRect,
  viewport: PopoverViewport,
  opts: PopoverPositionOptions = {},
): PopoverPosition {
  const margin = Math.max(0, finiteOr(opts.margin ?? POPOVER_MARGIN, POPOVER_MARGIN));
  const width = Math.max(0, finiteOr(opts.width ?? POPOVER_WIDTH, POPOVER_WIDTH));
  const height = Math.max(
    0,
    finiteOr(opts.height ?? POPOVER_ESTIMATED_HEIGHT, POPOVER_ESTIMATED_HEIGHT),
  );
  const viewportWidth = Math.max(0, finiteOr(viewport.width, 0));
  const viewportHeight = Math.max(0, finiteOr(viewport.height, 0));

  const anchorLeft = finiteOr(anchor.left, 0);
  const anchorTop = finiteOr(anchor.top, 0);
  const anchorBottom = finiteOr(anchor.bottom, anchorTop + finiteOr(anchor.height, 0));

  // Horizontal: align to the anchor's left edge and clamp into the viewport.
  const leftLimit = viewportWidth - width - margin;
  const left = leftLimit < margin ? margin : clamp(anchorLeft, margin, leftLimit);

  // Vertical: prefer below, flip above when below overflows and above fits.
  const gap = POPOVER_GAP;
  const belowTop = anchorBottom + gap;
  const aboveTop = anchorTop - gap - height;
  const topLimit = viewportHeight - height - margin;
  const belowFits = belowTop + height <= viewportHeight - margin;
  const aboveFits = aboveTop >= margin;

  let placement: PopoverPlacement;
  let rawTop: number;
  if (belowFits) {
    placement = 'below';
    rawTop = belowTop;
  } else if (aboveFits) {
    placement = 'above';
    rawTop = aboveTop;
  } else {
    // Neither side has enough room: take the side with more available space;
    // the final clamp keeps the estimated box inside the viewport.
    const spaceBelow = viewportHeight - margin - anchorBottom;
    const spaceAbove = anchorTop - margin;
    placement = spaceAbove > spaceBelow ? 'above' : 'below';
    rawTop = placement === 'above' ? aboveTop : belowTop;
  }

  let top = clamp(rawTop, margin, topLimit);

  // Keep `placement` consistent with where the box actually ended up when the
  // clamp pushed it fully across the anchor.
  if (placement === 'below' && top + height <= anchorTop) {
    placement = 'above';
  } else if (placement === 'above' && top >= anchorBottom) {
    placement = 'below';
  }

  // Belt and braces: the box's estimated bounds must stay within the viewport.
  top = clamp(top, margin, topLimit);

  return { left, top, placement };
}
