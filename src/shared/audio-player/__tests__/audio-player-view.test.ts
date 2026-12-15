import { describe, expect, it } from 'vitest';
import {
  LOAD_FAILED_MESSAGE,
  MISSING_ASSET_MESSAGE,
  UPLOAD_FAILED_MESSAGE,
  buildSliceIndicatorText,
  describeLoadError,
  describeUploadError,
} from '../audio-player-view';

describe('error messages', () => {
  it('keeps the honest user-facing defaults distinct and non-empty', () => {
    for (const message of [MISSING_ASSET_MESSAGE, LOAD_FAILED_MESSAGE, UPLOAD_FAILED_MESSAGE]) {
      expect(typeof message).toBe('string');
      expect(message.trim().length).toBeGreaterThan(0);
    }
    expect(new Set([MISSING_ASSET_MESSAGE, LOAD_FAILED_MESSAGE, UPLOAD_FAILED_MESSAGE]).size).toBe(3);
    expect(MISSING_ASSET_MESSAGE).toContain('重新上传');
  });

  it('describeLoadError prefers the failure message and falls back when unreadable', () => {
    expect(describeLoadError(new Error('IndexedDB 打开失败'))).toBe('IndexedDB 打开失败');
    expect(describeLoadError(new Error('   '))).toBe(LOAD_FAILED_MESSAGE);
    expect(describeLoadError(new Error(''))).toBe(LOAD_FAILED_MESSAGE);
    expect(describeLoadError('string failure')).toBe(LOAD_FAILED_MESSAGE);
    expect(describeLoadError(null)).toBe(LOAD_FAILED_MESSAGE);
    expect(describeLoadError(undefined)).toBe(LOAD_FAILED_MESSAGE);
  });

  it('describeUploadError prefers the failure message and falls back when unreadable', () => {
    expect(describeUploadError(new Error('音频文件为空，请重新选择有效文件'))).toBe(
      '音频文件为空，请重新选择有效文件',
    );
    expect(describeUploadError(new Error('  '))).toBe(UPLOAD_FAILED_MESSAGE);
    expect(describeUploadError({ reason: 'quota' })).toBe(UPLOAD_FAILED_MESSAGE);
    expect(describeUploadError(undefined)).toBe(UPLOAD_FAILED_MESSAGE);
  });
});

describe('buildSliceIndicatorText', () => {
  it('reports whole-track playback without a slice or segment label', () => {
    expect(buildSliceIndicatorText(null)).toBe('整段播放');
    expect(buildSliceIndicatorText(null, '')).toBe('整段播放');
  });

  it('shows the focused segment label when no slice is active', () => {
    expect(buildSliceIndicatorText(null, '第二题')).toBe('当前段：第二题');
  });

  it('shows the slice label and time range while a slice is active', () => {
    expect(
      buildSliceIndicatorText({ label: '第一段', startSec: 5, endSec: 12 }, '第二题'),
    ).toBe('第一段（00:05-00:12）');
    expect(buildSliceIndicatorText({ startSec: 0, endSec: 65 }, '第二题')).toBe(
      '片段（00:00-01:05）',
    );
    expect(buildSliceIndicatorText({ label: '', startSec: 3, endSec: 4 })).toBe(
      '片段（00:03-00:04）',
    );
  });
});

describe('describePlayError fallback path', () => {
  it('keeps a plain error message as the fallback for non-Error rejections', async () => {
    const { describePlayError } = await import('../media-element');
    expect(describePlayError(new Error('NotAllowedError'))).toBe('音频播放失败：NotAllowedError');
    expect(describePlayError('boom')).toBe('音频播放失败，请检查浏览器音频权限后重试');
    expect(describePlayError(undefined)).toBe('音频播放失败，请检查浏览器音频权限后重试');
  });
});
