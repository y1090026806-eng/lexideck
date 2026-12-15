import { describe, expect, it } from 'vitest';
import {
  POPOVER_ESTIMATED_HEIGHT,
  POPOVER_GAP,
  POPOVER_MARGIN,
  POPOVER_WIDTH,
  computePopoverPosition,
} from '../popover-position';
import type { PopoverPosition, PopoverViewport } from '../popover-position';
import type { AnchorRect } from '../types';

const VIEWPORT: PopoverViewport = { width: 1024, height: 768 };

function anchor(left: number, top: number, width = 40, height = 20): AnchorRect {
  return { left, top, right: left + width, bottom: top + height, width, height };
}

/** Assert the estimated popover box stays inside the viewport with the margin. */
function expectInside(
  pos: PopoverPosition,
  viewport: PopoverViewport,
  box: { width?: number; height?: number; margin?: number } = {},
): void {
  const width = box.width ?? POPOVER_WIDTH;
  const height = box.height ?? POPOVER_ESTIMATED_HEIGHT;
  const margin = box.margin ?? POPOVER_MARGIN;
  expect(pos.left).toBeGreaterThanOrEqual(margin);
  expect(pos.top).toBeGreaterThanOrEqual(margin);
  expect(pos.left + width).toBeLessThanOrEqual(viewport.width - margin);
  expect(pos.top + height).toBeLessThanOrEqual(viewport.height - margin);
}

describe('computePopoverPosition', () => {
  it('exports the documented geometry constants', () => {
    expect(POPOVER_WIDTH).toBe(320);
    expect(POPOVER_ESTIMATED_HEIGHT).toBe(220);
    expect(POPOVER_MARGIN).toBe(8);
    expect(POPOVER_GAP).toBe(8);
  });

  it('places the popover below the anchor with a gap and aligned left edge', () => {
    const pos = computePopoverPosition(anchor(100, 100), VIEWPORT);
    expect(pos).toEqual({ left: 100, top: 128, placement: 'below' });
    expectInside(pos, VIEWPORT);
  });

  it('flips above the anchor when there is no room below', () => {
    const pos = computePopoverPosition(anchor(100, 700), VIEWPORT);
    expect(pos).toEqual({ left: 100, top: 472, placement: 'above' });
    expectInside(pos, VIEWPORT);
  });

  it('clamps the left edge against the right viewport border', () => {
    const pos = computePopoverPosition(anchor(950, 100), VIEWPORT);
    expect(pos).toEqual({ left: 696, top: 128, placement: 'below' });
    expectInside(pos, VIEWPORT);
  });

  it('clamps the left edge against the left viewport border', () => {
    const pos = computePopoverPosition(anchor(-40, 100), VIEWPORT);
    expect(pos).toEqual({ left: 8, top: 128, placement: 'below' });
    expectInside(pos, VIEWPORT);
  });

  it('clamps an anchor far beyond the right edge', () => {
    const pos = computePopoverPosition(anchor(2000, 100), VIEWPORT);
    expect(pos).toEqual({ left: 696, top: 128, placement: 'below' });
    expectInside(pos, VIEWPORT);
  });

  it('degrades to the margin in a narrow viewport instead of producing negatives', () => {
    const narrow: PopoverViewport = { width: 300, height: 768 };
    const pos = computePopoverPosition(anchor(10, 100), narrow);
    expect(pos.left).toBe(8);
    expect(pos.top).toBe(128);
    expect(pos.placement).toBe('below');
    expect(pos.left).toBeGreaterThanOrEqual(0);
  });

  it('keeps the box inside the viewport when neither side fits and below is roomier', () => {
    const short: PopoverViewport = { width: 1024, height: 240 };
    const pos = computePopoverPosition(anchor(10, 10), short);
    // spaceBelow = 202 > spaceAbove = 2 -> below, then clamped to topLimit = 12.
    expect(pos).toEqual({ left: 10, top: 12, placement: 'below' });
    expectInside(pos, short);
  });

  it('keeps the box inside the viewport when neither side fits and above is roomier', () => {
    const short: PopoverViewport = { width: 1024, height: 240 };
    const pos = computePopoverPosition(anchor(100, 190), short);
    // spaceAbove = 182 > spaceBelow = 22 -> above, then clamped to topLimit = 12.
    expect(pos).toEqual({ left: 100, top: 8, placement: 'above' });
    expectInside(pos, short);
  });

  it('handles all four viewport corners within bounds', () => {
    const topLeft = computePopoverPosition(anchor(0, 0), VIEWPORT);
    expect(topLeft).toEqual({ left: 8, top: 28, placement: 'below' });
    const topRight = computePopoverPosition(anchor(984, 0), VIEWPORT);
    expect(topRight).toEqual({ left: 696, top: 28, placement: 'below' });
    const bottomLeft = computePopoverPosition(anchor(0, 748), VIEWPORT);
    expect(bottomLeft).toEqual({ left: 8, top: 520, placement: 'above' });
    const bottomRight = computePopoverPosition(anchor(1000, 740), VIEWPORT);
    expect(bottomRight).toEqual({ left: 696, top: 512, placement: 'above' });
    for (const pos of [topLeft, topRight, bottomLeft, bottomRight]) {
      expectInside(pos, VIEWPORT);
    }
  });

  it('honours custom width, height and margin options', () => {
    const viewport: PopoverViewport = { width: 500, height: 400 };
    const pos = computePopoverPosition(anchor(450, 350), viewport, {
      width: 200,
      height: 100,
      margin: 10,
    });
    expect(pos).toEqual({ left: 290, top: 242, placement: 'above' });
    expectInside(pos, viewport, { width: 200, height: 100, margin: 10 });
  });

  it('honours a custom width for horizontal clamping only', () => {
    const pos = computePopoverPosition(anchor(950, 100), VIEWPORT, { width: 200 });
    expect(pos).toEqual({ left: 816, top: 128, placement: 'below' });
  });

  it('honours a custom margin on both axes', () => {
    const left = computePopoverPosition(anchor(-50, 100), VIEWPORT, { margin: 20 });
    expect(left.left).toBe(20);
    const right = computePopoverPosition(anchor(950, 100), VIEWPORT, { margin: 20 });
    expect(right.left).toBe(684);
  });

  it('keeps the estimated box inside the viewport for a grid of anchors', () => {
    const xs = [0, 300, 700, 1000];
    const ys = [0, 100, 400, 700, 750];
    for (const x of xs) {
      for (const y of ys) {
        const rect = anchor(x, y);
        const pos = computePopoverPosition(rect, VIEWPORT);
        expectInside(pos, VIEWPORT);
        if (pos.placement === 'below') {
          // A box placed below must extend past the anchor's top edge.
          expect(pos.top + POPOVER_ESTIMATED_HEIGHT).toBeGreaterThan(rect.top);
        } else {
          // A box placed above must start above the anchor's bottom edge.
          expect(pos.top).toBeLessThan(rect.bottom);
        }
      }
    }
  });

  it('keeps placement consistent with the chosen side near the bottom edge', () => {
    const pos = computePopoverPosition(anchor(512, 730), VIEWPORT);
    expect(pos.placement).toBe('above');
    expect(pos.top).toBeLessThan(730);
    expect(pos.top + POPOVER_ESTIMATED_HEIGHT).toBeLessThanOrEqual(VIEWPORT.height - POPOVER_MARGIN);
    expect(pos.left).toBe(512);
  });
});
