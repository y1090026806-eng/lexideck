/**
 * Pure slice/playback helpers for the shared audio player (Task 07.1).
 *
 * No React and no DOM access live here: every rule in this module is a plain
 * function so the listening flow can be unit-tested without a browser.
 */
import { PLAYBACK_RATES, type AudioSliceRange, type PlaybackRate } from './types';

/** Tolerance (seconds) used when comparing playback time against a slice end. */
export const SLICE_TIME_EPSILON = 1e-6;

/** Minimum allowed slice length in seconds (`endSec - startSec >= 1`). */
export const MIN_SLICE_SPAN_SEC = 1;

/** Playback rate applied when the player mounts. */
export const DEFAULT_PLAYBACK_RATE: PlaybackRate = 1.0;

export type SliceBoundsResult =
  | { ok: true; startSec: number; endSec: number }
  | { ok: false; message: string };

export interface SliceEndAction {
  /** Whether playback must pause at the slice boundary. */
  pause: boolean;
  /** Time to rewind to when the slice ends; `null` while playback continues. */
  resetTo: number | null;
}

/**
 * Validates a listening-slice range before the player seeks/plays it.
 *
 * Rules: both bounds present and finite, `startSec >= 0`, `endSec > startSec`
 * and the slice spans at least one second. Errors are user-facing Chinese
 * messages so the caller can surface them verbatim in the audio bar.
 */
export function validateSliceBounds(startSec?: number, endSec?: number): SliceBoundsResult {
  if (typeof startSec !== 'number' || typeof endSec !== 'number') {
    return { ok: false, message: '片段起止时间缺失，请先标定片段范围' };
  }
  if (!Number.isFinite(startSec) || !Number.isFinite(endSec)) {
    return { ok: false, message: '片段起止时间必须是有效数字' };
  }
  if (startSec < 0) {
    return { ok: false, message: '片段开始时间不能小于 0 秒' };
  }
  if (endSec <= startSec) {
    return { ok: false, message: '片段结束时间必须大于开始时间' };
  }
  if (endSec - startSec < MIN_SLICE_SPAN_SEC) {
    return { ok: false, message: '片段时长不能少于 1 秒' };
  }
  return { ok: true, startSec, endSec };
}

/**
 * Decides what a `timeupdate` at `currentSec` means for an active slice.
 * Reaching or passing `endSec` (with a tiny tolerance for float drift) pauses
 * playback and rewinds to `startSec`.
 */
export function resolveSliceEndAction(
  currentSec: number,
  range: Pick<AudioSliceRange, 'startSec' | 'endSec'>,
): SliceEndAction {
  if (!Number.isFinite(currentSec)) {
    return { pause: false, resetTo: null };
  }
  if (currentSec >= range.endSec - SLICE_TIME_EPSILON) {
    return { pause: true, resetTo: range.startSec };
  }
  return { pause: false, resetTo: null };
}

/**
 * Whether a manual seek should release the active slice. Seeking outside
 * `[startSec, endSec)` means the teacher has taken over transport control, so
 * the next `timeupdate` must not rewind playback to the slice start.
 */
export function shouldCancelSliceForSeek(
  range: Pick<AudioSliceRange, 'startSec' | 'endSec'>,
  targetSec: number,
): boolean {
  if (!Number.isFinite(targetSec)) {
    return false;
  }
  return targetSec < range.startSec || targetSec >= range.endSec;
}

/**
 * Formats seconds as `mm:ss` for the classroom UI.
 * Negative/non-finite values render as `00:00`; hours roll into minutes
 * (`3600` -> `60:00`) so long listening tracks never show a bogus `00:00`.
 */
export function formatTime(sec: number): string {
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec <= 0) {
    return '00:00';
  }
  const totalSeconds = Math.floor(sec);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return `${mm}:${ss}`;
}

/** Formats a playback rate for the rate button: `1.0x`, `0.8x`, `1.25x`, `1.5x`. */
export function formatPlaybackRate(rate: PlaybackRate): string {
  return `${Number.isInteger(rate) ? rate.toFixed(1) : String(rate)}x`;
}

/** Next rate in the classroom cycle: 0.8 -> 1.0 -> 1.25 -> 1.5 -> 0.8. */
export function nextPlaybackRate(current: PlaybackRate): PlaybackRate {
  const index = PLAYBACK_RATES.indexOf(current);
  const nextIndex = index === -1 ? 0 : (index + 1) % PLAYBACK_RATES.length;
  return PLAYBACK_RATES[nextIndex] ?? DEFAULT_PLAYBACK_RATE;
}

/** Normalizes `HTMLMediaElement.duration` (`NaN`/`Infinity`/negative -> 0). */
export function normalizeDuration(value: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Clamps a seek target into `[0, duration]`. An unknown duration (0) only
 * clamps the lower bound so seeking still works before metadata arrives.
 */
export function clampSeekTime(sec: number, duration: number): number {
  if (!Number.isFinite(sec)) {
    return 0;
  }
  const upper = typeof duration === 'number' && Number.isFinite(duration) && duration > 0
    ? duration
    : Number.POSITIVE_INFINITY;
  return Math.min(Math.max(sec, 0), upper);
}
