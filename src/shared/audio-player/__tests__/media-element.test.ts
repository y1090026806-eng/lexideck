import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AUDIO_NOT_READY_MESSAGE,
  describePlayError,
  safePauseAudio,
  safePlayAudio,
  safeSetAudioTime,
  safeSetPlaybackRate,
} from '../media-element';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('describePlayError', () => {
  it('prefixes a readable Error message and falls back for non-Error rejections', () => {
    expect(describePlayError(new Error('NotAllowedError'))).toBe('音频播放失败：NotAllowedError');
    expect(describePlayError(new Error('  '))).toBe('音频播放失败，请检查浏览器音频权限后重试');
    expect(describePlayError('boom')).toBe('音频播放失败，请检查浏览器音频权限后重试');
    expect(describePlayError(null)).toBe('音频播放失败，请检查浏览器音频权限后重试');
  });
});

describe('safePlayAudio', () => {
  it('reports a not-ready error and returns false when there is no audio element', () => {
    const onError = vi.fn();
    expect(safePlayAudio(null, onError)).toBe(false);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(AUDIO_NOT_READY_MESSAGE);
  });

  it('invokes play() and returns true when playback starts', () => {
    const audio = document.createElement('audio');
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined);
    const onError = vi.fn();

    expect(safePlayAudio(audio, onError)).toBe(true);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it('treats a synchronous throw as a handled failure without throwing', () => {
    const audio = document.createElement('audio');
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => {
      throw new Error('blocked');
    });
    const onError = vi.fn();

    expect(safePlayAudio(audio, onError)).toBe(false);
    expect(onError).toHaveBeenCalledWith('音频播放失败：blocked');
  });

  it('routes a rejected play() promise to onError while returning true synchronously', async () => {
    const audio = document.createElement('audio');
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValueOnce(
      new Error('NotAllowedError'),
    );
    const onError = vi.fn();

    expect(safePlayAudio(audio, onError)).toBe(true);
    expect(onError).not.toHaveBeenCalled();
    await vi.waitFor(() => {
      expect(onError).toHaveBeenCalledWith('音频播放失败：NotAllowedError');
    });
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('accepts jsdom play() returning undefined as success', () => {
    const audio = document.createElement('audio');
    // jsdom's real play() is a non-thenable no-op, unlike the lib.dom typing.
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(
      () => undefined as unknown as Promise<void>,
    );
    const onError = vi.fn();
    expect(safePlayAudio(audio, onError)).toBe(true);
    expect(onError).not.toHaveBeenCalled();
  });
});

describe('safePauseAudio', () => {
  it('calls pause() on the element and ignores a missing element', () => {
    const audio = document.createElement('audio');
    const pauseSpy = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    expect(() => safePauseAudio(null)).not.toThrow();
    expect(() => safePauseAudio(audio)).not.toThrow();
    expect(pauseSpy).toHaveBeenCalledTimes(1);
  });

  it('swallows a synchronous pause() failure', () => {
    const audio = document.createElement('audio');
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {
      throw new Error('detached');
    });
    expect(() => safePauseAudio(audio)).not.toThrow();
  });
});

describe('safeSetAudioTime', () => {
  it('sets currentTime and ignores a missing element', () => {
    const audio = document.createElement('audio');
    expect(() => safeSetAudioTime(null, 12)).not.toThrow();
    expect(() => safeSetAudioTime(audio, 12)).not.toThrow();
    expect(audio.currentTime).toBe(12);
  });

  it('swallows a seek failure', () => {
    const audio = document.createElement('audio');
    Object.defineProperty(audio, 'currentTime', {
      configurable: true,
      get: () => 0,
      set: () => {
        throw new Error('seek not supported yet');
      },
    });
    expect(() => safeSetAudioTime(audio, 30)).not.toThrow();
  });
});

describe('safeSetPlaybackRate', () => {
  it('sets playbackRate and ignores a missing element', () => {
    const audio = document.createElement('audio');
    expect(() => safeSetPlaybackRate(null, 1.25)).not.toThrow();
    expect(() => safeSetPlaybackRate(audio, 1.25)).not.toThrow();
    expect(audio.playbackRate).toBe(1.25);
  });

  it('swallows a rate failure', () => {
    const audio = document.createElement('audio');
    Object.defineProperty(audio, 'playbackRate', {
      configurable: true,
      get: () => 1,
      set: () => {
        throw new Error('rate not supported');
      },
    });
    expect(() => safeSetPlaybackRate(audio, 1.5)).not.toThrow();
  });
});
