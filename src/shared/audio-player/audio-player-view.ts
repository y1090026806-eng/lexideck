/**
 * Pure presentation/error helpers shared by the audio bar pieces.
 * No React, no DOM: plain functions that are easy to unit-test.
 */
import type { AudioSliceRange } from './types';
import { formatTime } from './slice-controller';

/** Shown when the bound `audioAssetId` no longer resolves to an asset of this material. */
export const MISSING_ASSET_MESSAGE = '音频资源不存在或已被移除，请重新上传本地音频';

/** Fallback when resolving the object URL fails without a readable message. */
export const LOAD_FAILED_MESSAGE = '音频加载失败，请重新上传本地音频';

/** Fallback when `onUpload(file)` rejects without a readable message. */
export const UPLOAD_FAILED_MESSAGE = '音频上传失败，请重试';

/** Extracts a readable Chinese message from a URL-resolution failure. */
export function describeLoadError(error: unknown): string {
  return error instanceof Error && error.message.trim() !== ''
    ? error.message
    : LOAD_FAILED_MESSAGE;
}

/** Extracts a readable Chinese message from an upload failure. */
export function describeUploadError(error: unknown): string {
  return error instanceof Error && error.message.trim() !== ''
    ? error.message
    : UPLOAD_FAILED_MESSAGE;
}

/**
 * Text for `audio-slice-indicator`: the active slice's label + time range while
 * a slice is playing, otherwise `当前段：<label>` or the honest `整段播放`.
 */
export function buildSliceIndicatorText(
  activeSlice: AudioSliceRange | null,
  activeSegmentLabel?: string,
): string {
  if (activeSlice !== null) {
    const label =
      activeSlice.label !== undefined && activeSlice.label !== '' ? activeSlice.label : '片段';
    return `${label}（${formatTime(activeSlice.startSec)}-${formatTime(activeSlice.endSec)}）`;
  }
  if (activeSegmentLabel !== undefined && activeSegmentLabel !== '') {
    return `当前段：${activeSegmentLabel}`;
  }
  return '整段播放';
}
