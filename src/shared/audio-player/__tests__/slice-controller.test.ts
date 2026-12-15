import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PLAYBACK_RATE,
  MIN_SLICE_SPAN_SEC,
  SLICE_TIME_EPSILON,
  clampSeekTime,
  formatPlaybackRate,
  formatTime,
  nextPlaybackRate,
  normalizeDuration,
  resolveSliceEndAction,
  shouldCancelSliceForSeek,
  validateSliceBounds,
} from '../slice-controller';
import { PLAYBACK_RATES } from '../types';

describe('validateSliceBounds', () => {
  it('accepts a valid range and echoes the bounds', () => {
    expect(validateSliceBounds(5, 12.5)).toEqual({ ok: true, startSec: 5, endSec: 12.5 });
    expect(validateSliceBounds(0, 3)).toEqual({ ok: true, startSec: 0, endSec: 3 });
  });

  it('accepts a range spanning exactly the minimum length', () => {
    expect(validateSliceBounds(2, 3)).toEqual({ ok: true, startSec: 2, endSec: 3 });
    expect(validateSliceBounds(0.5, 1.5)).toEqual({ ok: true, startSec: 0.5, endSec: 1.5 });
  });

  it('rejects missing bounds with a readable message', () => {
    for (const [start, end] of [
      [undefined, undefined],
      [5, undefined],
      [undefined, 5],
    ] as const) {
      const result = validateSliceBounds(start, end);
      expect(result).toEqual({
        ok: false,
        message: '片段起止时间缺失，请先标定片段范围',
      });
    }
  });

  it.each([
    ['NaN start', Number.NaN, 5],
    ['NaN end', 1, Number.NaN],
    ['Infinity end', 1, Number.POSITIVE_INFINITY],
    ['-Infinity start', Number.NEGATIVE_INFINITY, 5],
  ])('rejects non-finite bounds (%s)', (_label, start, end) => {
    expect(validateSliceBounds(start, end)).toEqual({
      ok: false,
      message: '片段起止时间必须是有效数字',
    });
  });

  it('rejects a negative start time', () => {
    expect(validateSliceBounds(-0.1, 5)).toEqual({
      ok: false,
      message: '片段开始时间不能小于 0 秒',
    });
  });

  it.each([
    ['equal bounds', 10, 10],
    ['reversed bounds', 10, 5],
    ['only just reversed', 5.0001, 5],
  ])('rejects end <= start (%s)', (_label, start, end) => {
    expect(validateSliceBounds(start, end)).toEqual({
      ok: false,
      message: '片段结束时间必须大于开始时间',
    });
  });

  it.each([
    ['half a second', 10, 10.5],
    ['just under one second', 10, 10.999],
  ])('rejects a slice shorter than 1 second (%s)', (_label, start, end) => {
    expect(validateSliceBounds(start, end)).toEqual({
      ok: false,
      message: '片段时长不能少于 1 秒',
    });
  });
});

describe('resolveSliceEndAction', () => {
  const range = { startSec: 10, endSec: 20 };

  it('continues playing before the slice end', () => {
    expect(resolveSliceEndAction(10, range)).toEqual({ pause: false, resetTo: null });
    expect(resolveSliceEndAction(19.5, range)).toEqual({ pause: false, resetTo: null });
  });

  it('pauses and rewinds to the slice start exactly at the end', () => {
    expect(resolveSliceEndAction(20, range)).toEqual({ pause: true, resetTo: 10 });
  });

  it('pauses and rewinds past the end', () => {
    expect(resolveSliceEndAction(21.3, range)).toEqual({ pause: true, resetTo: 10 });
  });

  it('tolerates floating-point drift within the epsilon window', () => {
    expect(resolveSliceEndAction(20 - SLICE_TIME_EPSILON / 2, range)).toEqual({
      pause: true,
      resetTo: 10,
    });
    expect(resolveSliceEndAction(20 - SLICE_TIME_EPSILON * 4, range)).toEqual({
      pause: false,
      resetTo: null,
    });
  });

  it('treats a non-finite current time as a no-op', () => {
    expect(resolveSliceEndAction(Number.NaN, range)).toEqual({ pause: false, resetTo: null });
    expect(resolveSliceEndAction(Number.POSITIVE_INFINITY, range)).toEqual({
      pause: false,
      resetTo: null,
    });
  });
});

describe('formatTime', () => {
  it.each([
    [0, '00:00'],
    [-3, '00:00'],
    [Number.NaN, '00:00'],
    [Number.POSITIVE_INFINITY, '00:00'],
    [5, '00:05'],
    [59.99, '00:59'],
    [60, '01:00'],
    [65, '01:05'],
    [600, '10:00'],
    [3600, '60:00'],
    [3661, '61:01'],
  ])('formats %s s as %s', (sec, expected) => {
    expect(formatTime(sec)).toBe(expected);
  });
});

describe('playback rate helpers', () => {
  it('cycles 0.8 -> 1.0 -> 1.25 -> 1.5 -> 0.8', () => {
    expect(nextPlaybackRate(0.8)).toBe(1.0);
    expect(nextPlaybackRate(1.0)).toBe(1.25);
    expect(nextPlaybackRate(1.25)).toBe(1.5);
    expect(nextPlaybackRate(1.5)).toBe(0.8);
  });

  it('uses the documented rate set and default', () => {
    expect(PLAYBACK_RATES).toEqual([0.8, 1.0, 1.25, 1.5]);
    expect(DEFAULT_PLAYBACK_RATE).toBe(1.0);
  });

  it.each([
    [0.8, '0.8x'],
    [1.0, '1.0x'],
    [1.25, '1.25x'],
    [1.5, '1.5x'],
  ] as const)('formats rate %s as %s', (rate, expected) => {
    expect(formatPlaybackRate(rate)).toBe(expected);
  });
});

describe('time normalization helpers', () => {
  it('normalizes unusable durations to 0 and keeps positive durations', () => {
    expect(normalizeDuration(Number.NaN)).toBe(0);
    expect(normalizeDuration(Number.POSITIVE_INFINITY)).toBe(0);
    expect(normalizeDuration(-5)).toBe(0);
    expect(normalizeDuration(0)).toBe(0);
    expect(normalizeDuration(90.5)).toBe(90.5);
  });

  it('clamps seek targets into [0, duration]', () => {
    expect(clampSeekTime(-3, 90)).toBe(0);
    expect(clampSeekTime(30, 90)).toBe(30);
    expect(clampSeekTime(120, 90)).toBe(90);
    expect(clampSeekTime(30, 0)).toBe(30);
  });

  it('clamps invalid seek targets to 0', () => {
    expect(clampSeekTime(Number.NaN, 90)).toBe(0);
    expect(clampSeekTime(Number.POSITIVE_INFINITY, 90)).toBe(0);
    expect(clampSeekTime(Number.NEGATIVE_INFINITY, 90)).toBe(0);
  });

  it('documents the slice constants', () => {
    expect(MIN_SLICE_SPAN_SEC).toBe(1);
    expect(SLICE_TIME_EPSILON).toBeGreaterThan(0);
    expect(SLICE_TIME_EPSILON).toBeLessThan(0.01);
  });
});

describe('shouldCancelSliceForSeek', () => {
  const slice = { startSec: 10, endSec: 20 };

  it('keeps the slice for targets inside [startSec, endSec)', () => {
    expect(shouldCancelSliceForSeek(slice, 10)).toBe(false);
    expect(shouldCancelSliceForSeek(slice, 15)).toBe(false);
    expect(shouldCancelSliceForSeek(slice, 19.9)).toBe(false);
  });

  it('releases the slice for targets outside it or non-finite values', () => {
    expect(shouldCancelSliceForSeek(slice, 9.9)).toBe(true);
    expect(shouldCancelSliceForSeek(slice, 20)).toBe(true);
    expect(shouldCancelSliceForSeek(slice, 45)).toBe(true);
    expect(shouldCancelSliceForSeek(slice, Number.NaN)).toBe(false);
  });
});
