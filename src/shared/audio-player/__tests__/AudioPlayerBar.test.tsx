import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { MISSING_ASSET_MESSAGE } from '../audio-player-view';
import {
  BAR_MATERIAL_ID,
  buttonByTestId,
  findAudioElement,
  inputByTestId,
  renderBar,
  selectFile,
  setAudioDuration,
} from './bar-helpers';
import {
  audioFile,
  createAudioHarness,
  disposeAudioHarnesses,
  installObjectUrlStubs,
  restoreObjectUrlStubs,
  seedAudioAsset,
  type AudioHarness,
  type ObjectUrlStubs,
} from './test-utils';

let harness: AudioHarness;
let urls: ObjectUrlStubs;

beforeEach(() => {
  harness = createAudioHarness('bar');
  urls = installObjectUrlStubs();
});

afterEach(async () => {
  cleanup();
  restoreObjectUrlStubs();
  vi.restoreAllMocks();
  await disposeAudioHarnesses();
});

describe('AudioPlayerBar unbound state', () => {
  it('explains that no audio is bound and renders no playback controls', () => {
    renderBar(harness.adapter);

    const panel = screen.getByTestId('audio-unbound');
    expect(panel).toBeInTheDocument();
    expect(panel).toHaveTextContent('未绑定听力音频');
    expect(screen.queryByTestId('audio-play-toggle')).toBeNull();
    expect(screen.queryByTestId('audio-element')).toBeNull();
    expect(screen.queryByTestId('audio-upload-button')).toBeNull();
    expect(screen.queryByTestId('audio-remove-button')).toBeNull();
    expect(screen.queryByTestId('audio-error')).toBeNull();
    expect(screen.queryByTestId('audio-slice-indicator')).toBeNull();
    expect(urls.created).toEqual([]);
  });

  it('offers a file picker only with onUpload and forwards the picked file', async () => {
    const onUpload = vi.fn<(file: File) => Promise<void>>(async () => {});
    renderBar(harness.adapter, { onUpload });

    const button = buttonByTestId('audio-upload-button');
    expect(button).toHaveTextContent('上传本地音频');
    expect(button).not.toBeDisabled();
    const input = inputByTestId('audio-upload-input');
    expect(input).toHaveAttribute('accept', 'audio/*');

    selectFile(input, audioFile('lesson.mp3', 'bytes', 'audio/mpeg'));

    await waitFor(() => {
      expect(onUpload).toHaveBeenCalledTimes(1);
    });
    const picked = onUpload.mock.calls[0]?.[0];
    expect(picked).toBeInstanceOf(File);
    expect(picked?.name).toBe('lesson.mp3');
    // No audio became bound, so the honest empty state stays visible.
    expect(screen.getByTestId('audio-unbound')).toBeInTheDocument();
  });

  it('shows the busy label and disables the upload controls while uploading', () => {
    renderBar(harness.adapter, { onUpload: vi.fn(), uploadBusy: true });

    const button = buttonByTestId('audio-upload-button');
    expect(button).toHaveTextContent('上传中…');
    expect(button).toBeDisabled();
    expect(inputByTestId('audio-upload-input')).toBeDisabled();
  });

  it('renders an uploadError prop in the single alert slot', () => {
    renderBar(harness.adapter, { uploadError: '上传失败：磁盘空间不足' });

    const error = screen.getByTestId('audio-error');
    expect(error).toHaveAttribute('role', 'alert');
    expect(error).toHaveTextContent('上传失败：磁盘空间不足');
  });

  it('reports a non-Error upload rejection with the fallback message, overriding uploadError', async () => {
    const onUpload = vi.fn<(file: File) => Promise<void>>(async () => {
      throw 'network down';
    });
    renderBar(harness.adapter, { onUpload, uploadError: '旧的上传错误' });

    selectFile(inputByTestId('audio-upload-input'), audioFile());

    const error = await screen.findByTestId('audio-error');
    expect(error).toHaveTextContent('音频上传失败，请重试');
    expect(error).not.toHaveTextContent('旧的上传错误');
  });
});

describe('AudioPlayerBar bound state', () => {
  it('shows the missing-asset error without creating an object URL when the asset is gone', async () => {
    renderBar(harness.adapter, { audioAssetId: 'audio-missing' });

    const error = await screen.findByTestId('audio-error');
    expect(error).toHaveTextContent(MISSING_ASSET_MESSAGE);
    expect(screen.queryByTestId('audio-element')).toBeNull();
    expect(screen.queryByTestId('audio-unbound')).toBeNull();
    expect(buttonByTestId('audio-play-toggle')).toBeInTheDocument();
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('整段播放');
    expect(urls.created).toEqual([]);
  });

  it('resolves the asset through the provider and renders the cached blob URL', async () => {
    await seedAudioAsset(harness.adapter, 'audio-bound', BAR_MATERIAL_ID, {
      content: 'bound-audio-bytes',
    });
    renderBar(harness.adapter, { audioAssetId: 'audio-bound' });

    const audioEl = await findAudioElement();
    expect(audioEl.getAttribute('src')).toBe('blob:lexideck-test-1');
    expect(audioEl).toHaveAttribute('preload', 'metadata');
    expect(screen.queryByTestId('audio-unbound')).toBeNull();
    expect(screen.queryByTestId('audio-error')).toBeNull();
    expect(buttonByTestId('audio-play-toggle')).toHaveTextContent('播放');
    expect(screen.getByTestId('audio-current-time')).toHaveTextContent('00:00');
    expect(screen.getByTestId('audio-duration')).toHaveTextContent('00:00');
    expect(buttonByTestId('audio-rate')).toHaveTextContent('1.0x');
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('整段播放');
    expect(urls.created).toEqual(['blob:lexideck-test-1']);
    const blob = urls.blobs[0];
    if (!(blob instanceof Blob)) {
      throw new Error('expected createObjectURL to receive a Blob');
    }
    expect(await blob.text()).toBe('bound-audio-bytes');
  });

  it('shows the focused segment label when no slice is active', async () => {
    await seedAudioAsset(harness.adapter, 'audio-segment', BAR_MATERIAL_ID);
    renderBar(harness.adapter, {
      audioAssetId: 'audio-segment',
      activeSegmentLabel: '第二题',
    });

    await findAudioElement();
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('当前段：第二题');
  });

  it('toggles playback through the button and reflects external play/pause events', async () => {
    await seedAudioAsset(harness.adapter, 'audio-toggle', BAR_MATERIAL_ID);
    renderBar(harness.adapter, { audioAssetId: 'audio-toggle' });
    const audioEl = await findAudioElement();
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined);
    const pauseSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => {});
    const toggle = buttonByTestId('audio-play-toggle');

    fireEvent.click(toggle);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(toggle).toHaveTextContent('暂停');

    fireEvent.click(toggle);
    expect(pauseSpy).toHaveBeenCalledTimes(1);
    expect(toggle).toHaveTextContent('播放');

    fireEvent.play(audioEl);
    expect(toggle).toHaveTextContent('暂停');
    fireEvent.pause(audioEl);
    expect(toggle).toHaveTextContent('播放');
  });

  it('surfaces a play() rejection in audio-error and clears it on the next attempt', async () => {
    await seedAudioAsset(harness.adapter, 'audio-denied', BAR_MATERIAL_ID);
    renderBar(harness.adapter, { audioAssetId: 'audio-denied' });
    await findAudioElement();
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockRejectedValueOnce(new Error('NotAllowedError'))
      .mockResolvedValue(undefined);

    fireEvent.click(buttonByTestId('audio-play-toggle'));

    const error = await screen.findByTestId('audio-error');
    expect(error).toHaveTextContent('音频播放失败：NotAllowedError');
    await waitFor(() => {
      expect(buttonByTestId('audio-play-toggle')).toHaveTextContent('播放');
    });

    fireEvent.click(buttonByTestId('audio-play-toggle'));
    await waitFor(() => {
      expect(screen.queryByTestId('audio-error')).toBeNull();
    });
    expect(playSpy).toHaveBeenCalledTimes(2);
    expect(buttonByTestId('audio-play-toggle')).toHaveTextContent('暂停');
  });

  it('formats the loaded duration and clamps seeks to it', async () => {
    await seedAudioAsset(harness.adapter, 'audio-seek', BAR_MATERIAL_ID);
    renderBar(harness.adapter, { audioAssetId: 'audio-seek' });
    const audioEl = await findAudioElement();
    setAudioDuration(audioEl, 90);

    await waitFor(() => {
      expect(screen.getByTestId('audio-duration')).toHaveTextContent('01:30');
    });
    const seek = inputByTestId('audio-seek');
    expect(seek).toHaveAttribute('max', '90');

    fireEvent.change(seek, { target: { value: '30' } });
    expect(audioEl.currentTime).toBe(30);
    expect(screen.getByTestId('audio-current-time')).toHaveTextContent('00:30');

    fireEvent.change(seek, { target: { value: '120' } });
    expect(audioEl.currentTime).toBe(90);
    expect(screen.getByTestId('audio-current-time')).toHaveTextContent('01:30');
  });

  it('cycles 1.0x -> 1.25x -> 1.5x -> 0.8x -> 1.0x and applies the rate to the element', async () => {
    await seedAudioAsset(harness.adapter, 'audio-rate', BAR_MATERIAL_ID);
    renderBar(harness.adapter, { audioAssetId: 'audio-rate' });
    const audioEl = await findAudioElement();
    const rateButton = buttonByTestId('audio-rate');
    expect(rateButton).toHaveTextContent('1.0x');
    expect(audioEl.playbackRate).toBe(1);

    fireEvent.click(rateButton);
    expect(rateButton).toHaveTextContent('1.25x');
    await waitFor(() => {
      expect(audioEl.playbackRate).toBe(1.25);
    });

    fireEvent.click(rateButton);
    expect(rateButton).toHaveTextContent('1.5x');
    await waitFor(() => {
      expect(audioEl.playbackRate).toBe(1.5);
    });

    fireEvent.click(rateButton);
    expect(rateButton).toHaveTextContent('0.8x');
    await waitFor(() => {
      expect(audioEl.playbackRate).toBe(0.8);
    });

    fireEvent.click(rateButton);
    expect(rateButton).toHaveTextContent('1.0x');
    await waitFor(() => {
      expect(audioEl.playbackRate).toBe(1);
    });
  });

  it('shows the remove button only when onRemove is provided and calls it', async () => {
    await seedAudioAsset(harness.adapter, 'audio-remove', BAR_MATERIAL_ID);
    renderBar(harness.adapter, { audioAssetId: 'audio-remove' });
    await findAudioElement();
    expect(screen.queryByTestId('audio-remove-button')).toBeNull();
    cleanup();

    const onRemove = vi.fn();
    await seedAudioAsset(harness.adapter, 'audio-remove-2', BAR_MATERIAL_ID);
    renderBar(harness.adapter, { audioAssetId: 'audio-remove-2', onRemove });
    await findAudioElement();

    const removeButton = buttonByTestId('audio-remove-button');
    expect(removeButton).toHaveTextContent('移除音频');
    fireEvent.click(removeButton);
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('moves to the end of the track and notifies onTimeUpdate when playback ends', async () => {
    await seedAudioAsset(harness.adapter, 'audio-ended', BAR_MATERIAL_ID);
    const onTimeUpdate = vi.fn<(currentSec: number) => void>();
    renderBar(harness.adapter, { audioAssetId: 'audio-ended', onTimeUpdate });
    const audioEl = await findAudioElement();
    setAudioDuration(audioEl, 90);

    fireEvent.ended(audioEl);

    await waitFor(() => {
      expect(screen.getByTestId('audio-current-time')).toHaveTextContent('01:30');
    });
    expect(onTimeUpdate).toHaveBeenLastCalledWith(90);
    expect(buttonByTestId('audio-play-toggle')).toHaveTextContent('播放');
  });
});
