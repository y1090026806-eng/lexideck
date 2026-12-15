import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import type { MediaAsset } from '../../../core/schema/media';
import type { AudioPlayerHandle } from '../types';
import {
  BAR_MATERIAL_ID,
  buttonByTestId,
  findAudioElement,
  renderBar,
  setAudioDuration,
} from './bar-helpers';
import {
  createAudioHarness,
  disposeAudioHarnesses,
  installObjectUrlStubs,
  restoreObjectUrlStubs,
  seedAudioAsset,
  type AudioHarness,
} from './test-utils';

let harness: AudioHarness;

beforeEach(() => {
  harness = createAudioHarness('bar-slice');
  installObjectUrlStubs();
});

afterEach(async () => {
  cleanup();
  restoreObjectUrlStubs();
  vi.restoreAllMocks();
  await disposeAudioHarnesses();
});

function requireHandle(ref: { current: AudioPlayerHandle | null }): AudioPlayerHandle {
  if (ref.current === null) {
    throw new Error('expected AudioPlayerBar to expose an imperative handle');
  }
  return ref.current;
}

describe('AudioPlayerBar slice playback', () => {
  it('plays a slice from its start, reports it, and pauses/rewinds at the slice end', async () => {
    const ref = createRef<AudioPlayerHandle>();
    const onTimeUpdate = vi.fn<(currentSec: number) => void>();
    const onSliceEnd = vi.fn();
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined);
    const pauseSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => {});
    await seedAudioAsset(harness.adapter, 'audio-slice', BAR_MATERIAL_ID);
    renderBar(
      harness.adapter,
      { audioAssetId: 'audio-slice', onTimeUpdate, onSliceEnd },
      { ref },
    );
    const audioEl = await findAudioElement();
    setAudioDuration(audioEl, 90);
    const handle = requireHandle(ref);

    act(() => {
      handle.playSlice(10, 20, '第一段');
    });

    expect(audioEl.currentTime).toBe(10);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(buttonByTestId('audio-play-toggle')).toHaveTextContent('暂停');
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('第一段（00:10-00:20）');

    // Mid-slice: keep playing and report the time.
    audioEl.currentTime = 19.5;
    fireEvent.timeUpdate(audioEl);
    expect(pauseSpy).not.toHaveBeenCalled();
    expect(onSliceEnd).not.toHaveBeenCalled();
    expect(screen.getByTestId('audio-current-time')).toHaveTextContent('00:19');
    expect(onTimeUpdate).toHaveBeenLastCalledWith(19.5);
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('第一段（00:10-00:20）');

    // Crossing the end: pause, rewind to the slice start, clear the slice.
    audioEl.currentTime = 20.2;
    fireEvent.timeUpdate(audioEl);
    expect(pauseSpy).toHaveBeenCalledTimes(1);
    expect(audioEl.currentTime).toBe(10);
    expect(screen.getByTestId('audio-current-time')).toHaveTextContent('00:10');
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('整段播放');
    expect(onSliceEnd).toHaveBeenCalledTimes(1);
    expect(onTimeUpdate).toHaveBeenLastCalledWith(10);
    expect(buttonByTestId('audio-play-toggle')).toHaveTextContent('播放');
    expect(handle.getCurrentTime()).toBe(10);
  });

  it('shows a validation error for invalid slice bounds without seeking or playing', async () => {
    const ref = createRef<AudioPlayerHandle>();
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined);
    await seedAudioAsset(harness.adapter, 'audio-invalid', BAR_MATERIAL_ID);
    renderBar(harness.adapter, { audioAssetId: 'audio-invalid' }, { ref });
    const audioEl = await findAudioElement();
    setAudioDuration(audioEl, 90);
    const handle = requireHandle(ref);

    act(() => {
      handle.playSlice(20, 20);
    });

    expect(screen.getByTestId('audio-error')).toHaveTextContent(
      '片段结束时间必须大于开始时间',
    );
    expect(playSpy).not.toHaveBeenCalled();
    expect(audioEl.currentTime).toBe(0);
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('整段播放');

    // A valid slice afterwards clears the error and starts playback.
    act(() => {
      handle.playSlice(2, 5);
    });
    await waitFor(() => {
      expect(screen.queryByTestId('audio-error')).toBeNull();
    });
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('片段（00:02-00:05）');
  });

  it('treats the track ending before the slice boundary as a finished slice', async () => {
    const ref = createRef<AudioPlayerHandle>();
    const onTimeUpdate = vi.fn<(currentSec: number) => void>();
    const onSliceEnd = vi.fn();
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined);
    const pauseSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => {});
    await seedAudioAsset(harness.adapter, 'audio-short', BAR_MATERIAL_ID);
    renderBar(
      harness.adapter,
      { audioAssetId: 'audio-short', onTimeUpdate, onSliceEnd },
      { ref },
    );
    const audioEl = await findAudioElement();
    setAudioDuration(audioEl, 30);
    const handle = requireHandle(ref);

    act(() => {
      handle.playSlice(10, 60, '长片段');
    });
    expect(playSpy).toHaveBeenCalledTimes(1);
    audioEl.currentTime = 28;
    fireEvent.ended(audioEl);

    expect(pauseSpy).toHaveBeenCalledTimes(1);
    expect(audioEl.currentTime).toBe(10);
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('整段播放');
    expect(screen.getByTestId('audio-current-time')).toHaveTextContent('00:10');
    expect(onSliceEnd).toHaveBeenCalledTimes(1);
    expect(onTimeUpdate).toHaveBeenLastCalledWith(10);
    expect(buttonByTestId('audio-play-toggle')).toHaveTextContent('播放');
  });

  it('exposes play, pause, seek and getCurrentTime through the ref', async () => {
    const ref = createRef<AudioPlayerHandle>();
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined);
    const pauseSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => {});
    await seedAudioAsset(harness.adapter, 'audio-handle', BAR_MATERIAL_ID);
    renderBar(harness.adapter, { audioAssetId: 'audio-handle' }, { ref });
    const audioEl = await findAudioElement();
    setAudioDuration(audioEl, 90);
    const handle = requireHandle(ref);

    act(() => {
      handle.play();
    });
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(buttonByTestId('audio-play-toggle')).toHaveTextContent('暂停');

    act(() => {
      handle.seek(42);
    });
    expect(audioEl.currentTime).toBe(42);
    expect(screen.getByTestId('audio-current-time')).toHaveTextContent('00:42');
    expect(handle.getCurrentTime()).toBe(42);

    // Seeking past the loaded duration clamps to the duration.
    act(() => {
      handle.seek(500);
    });
    expect(audioEl.currentTime).toBe(90);
    expect(screen.getByTestId('audio-current-time')).toHaveTextContent('01:30');

    act(() => {
      handle.pause();
    });
    expect(pauseSpy).toHaveBeenCalledTimes(1);
    expect(buttonByTestId('audio-play-toggle')).toHaveTextContent('播放');
  });

  it('reports a not-ready error when play or playSlice is requested before audio resolves', async () => {
    const ref = createRef<AudioPlayerHandle>();
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined);
    vi.spyOn(harness.adapter, 'getMediaAsset').mockImplementation(
      () => new Promise<MediaAsset | undefined>(() => {}),
    );
    renderBar(harness.adapter, { audioAssetId: 'audio-pending' }, { ref });
    await screen.findByTestId('audio-play-toggle');
    expect(screen.queryByTestId('audio-element')).toBeNull();
    const handle = requireHandle(ref);

    act(() => {
      handle.playSlice(1, 5, '待加载片段');
    });
    expect(screen.getByTestId('audio-error')).toHaveTextContent('音频尚未加载完成，请稍后再试');
    expect(playSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('整段播放');

    act(() => {
      handle.play();
    });
    expect(screen.getByTestId('audio-error')).toHaveTextContent('音频尚未加载完成，请稍后再试');
    expect(playSpy).not.toHaveBeenCalled();
  });

  it('clears the active slice when the user seeks outside it (seek takes over transport)', async () => {
    const ref = createRef<AudioPlayerHandle>();
    const onSliceEnd = vi.fn();
    const pauseSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    await seedAudioAsset(harness.adapter, 'audio-slice-seek', BAR_MATERIAL_ID);
    renderBar(
      harness.adapter,
      { audioAssetId: 'audio-slice-seek', onSliceEnd },
      { ref },
    );
    const audioEl = await findAudioElement();
    setAudioDuration(audioEl, 60);
    const handle = requireHandle(ref);

    act(() => {
      handle.playSlice(0, 12, '第一段');
    });
    // Seeking inside the active slice keeps it alive.
    fireEvent.change(screen.getByTestId('audio-seek'), { target: { value: '8' } });
    expect(audioEl.currentTime).toBe(8);
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('第一段（00:00-00:12）');

    // Seeking past the slice end releases the slice: no rewind on the next timeupdate.
    fireEvent.change(screen.getByTestId('audio-seek'), { target: { value: '30' } });
    expect(audioEl.currentTime).toBe(30);
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('整段播放');
    audioEl.currentTime = 30;
    fireEvent.timeUpdate(audioEl);
    expect(audioEl.currentTime).toBe(30);
    expect(screen.getByTestId('audio-current-time')).toHaveTextContent('00:30');
    expect(pauseSpy).not.toHaveBeenCalled();
    expect(onSliceEnd).not.toHaveBeenCalled();
  });
});
