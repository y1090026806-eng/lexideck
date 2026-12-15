import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { useCallback, useState, type ReactElement } from 'react';
import { AudioPlayerBar } from '../AudioPlayerBar';
import { useMediaAsset } from '../MediaAssetProvider';
import {
  BAR_MATERIAL_ID,
  buttonByTestId,
  findAudioElement,
  inputByTestId,
  renderInsideProvider,
  selectFile,
} from './bar-helpers';
import {
  audioFile,
  createAudioHarness,
  disposeAudioHarnesses,
  installObjectUrlStubs,
  requireMediaAsset,
  restoreObjectUrlStubs,
  seedAudioAsset,
  type AudioHarness,
  type ObjectUrlStubs,
} from './test-utils';

let harness: AudioHarness;
let urls: ObjectUrlStubs;

interface FlowHarnessProps {
  onUploaded?: (assetId: string) => void;
  onRemove?: () => void;
}

/**
 * End-to-end harness: uploads through the provider's `uploadAudio`, binds the
 * returned asset id to the bar, and removes through `removeAudio`.
 */
function FlowHarness({ onUploaded, onRemove }: FlowHarnessProps): ReactElement {
  const { uploadAudio, removeAudio } = useMediaAsset();
  const [assetId, setAssetId] = useState<string | undefined>(undefined);
  const handleUpload = useCallback(
    async (file: File): Promise<void> => {
      const id = await uploadAudio(file);
      setAssetId(id);
      onUploaded?.(id);
    },
    [uploadAudio, onUploaded],
  );
  const handleRemove = useCallback((): void => {
    if (assetId !== undefined) {
      void removeAudio(assetId);
    }
    setAssetId(undefined);
    onRemove?.();
  }, [assetId, removeAudio, onRemove]);
  return (
    <AudioPlayerBar
      audioAssetId={assetId}
      onUpload={handleUpload}
      onRemove={handleRemove}
    />
  );
}

beforeEach(() => {
  harness = createAudioHarness('bar-upload');
  urls = installObjectUrlStubs();
});

afterEach(async () => {
  cleanup();
  restoreObjectUrlStubs();
  vi.restoreAllMocks();
  await disposeAudioHarnesses();
});

describe('AudioPlayerBar upload flow', () => {
  it('uploads a local file through the provider and binds the new asset to the bar', async () => {
    const uploaded: string[] = [];
    renderInsideProvider(
      harness.adapter,
      <FlowHarness onUploaded={(id) => uploaded.push(id)} />,
    );
    expect(screen.getByTestId('audio-unbound')).toBeInTheDocument();

    selectFile(
      inputByTestId('audio-upload-input'),
      audioFile('lesson.mp3', 'raw-audio-bytes', 'audio/mpeg'),
    );

    const audioEl = await findAudioElement();
    expect(audioEl.getAttribute('src')).toBe('blob:lexideck-test-1');
    expect(screen.queryByTestId('audio-unbound')).toBeNull();
    expect(screen.queryByTestId('audio-error')).toBeNull();
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('整段播放');
    expect(uploaded).toHaveLength(1);

    const assetId = uploaded[0] ?? '';
    const stored = requireMediaAsset(await harness.adapter.getMediaAsset(assetId), 'asset');
    expect(assetId).toMatch(/^audio-/);
    expect(stored.materialId).toBe(BAR_MATERIAL_ID);
    expect(stored.fileName).toBe('lesson.mp3');
    expect(stored.mimeType).toBe('audio/mpeg');
    expect(await stored.blob.text()).toBe('raw-audio-bytes');
    expect(await harness.db.media_assets.count()).toBe(1);

    const blobArg = urls.blobs[0];
    if (!(blobArg instanceof Blob)) {
      throw new Error('expected createObjectURL to receive a Blob');
    }
    expect(await blobArg.text()).toBe('raw-audio-bytes');

    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined);
    fireEvent.click(buttonByTestId('audio-play-toggle'));
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(buttonByTestId('audio-play-toggle')).toHaveTextContent('暂停');
  });

  it('surfaces the provider validation error and keeps the unbound state for a non-audio file', async () => {
    renderInsideProvider(harness.adapter, <FlowHarness />);

    selectFile(
      inputByTestId('audio-upload-input'),
      new File(['not audio'], 'notes.txt', { type: 'audio/mpeg' }),
    );

    const error = await screen.findByTestId('audio-error');
    expect(error).toHaveTextContent('仅支持 MP3 / WAV / M4A / OGG / AAC / WEBM 音频文件，请重新选择');
    expect(screen.getByTestId('audio-unbound')).toBeInTheDocument();
    expect(screen.queryByTestId('audio-element')).toBeNull();
    expect(await harness.db.media_assets.count()).toBe(0);
    expect(urls.created).toEqual([]);
  });

  it('surfaces the provider validation error for a mismatched MIME type', async () => {
    renderInsideProvider(harness.adapter, <FlowHarness />);

    selectFile(
      inputByTestId('audio-upload-input'),
      new File(['not audio'], 'fake.mp3', { type: 'text/plain' }),
    );

    const error = await screen.findByTestId('audio-error');
    expect(error).toHaveTextContent('音频文件类型不受支持或与扩展名不匹配，请选择有效的音频文件');
    expect(screen.getByTestId('audio-unbound')).toBeInTheDocument();
    expect(await harness.db.media_assets.count()).toBe(0);
  });

  it('clears a previous upload error and succeeds when a valid file is picked next', async () => {
    renderInsideProvider(harness.adapter, <FlowHarness />);
    const input = inputByTestId('audio-upload-input');

    selectFile(input, new File(['not audio'], 'notes.txt', { type: 'audio/mpeg' }));
    const error = await screen.findByTestId('audio-error');
    expect(error).toHaveTextContent('仅支持');

    selectFile(input, audioFile('retry.mp3', 'retry-bytes', 'audio/mpeg'));

    const audioEl = await findAudioElement();
    await waitFor(() => {
      expect(screen.queryByTestId('audio-error')).toBeNull();
    });
    expect(audioEl.getAttribute('src')).toBe('blob:lexideck-test-1');
    expect(screen.queryByTestId('audio-unbound')).toBeNull();
    expect(await harness.db.media_assets.count()).toBe(1);
  });

  it('removes the bound asset through the parent, revoking its URL and showing the unbound state', async () => {
    const onRemove = vi.fn();
    const uploaded: string[] = [];
    renderInsideProvider(
      harness.adapter,
      <FlowHarness onUploaded={(id) => uploaded.push(id)} onRemove={onRemove} />,
    );

    selectFile(
      inputByTestId('audio-upload-input'),
      audioFile('removable.mp3', 'removable-bytes', 'audio/mpeg'),
    );
    const audioEl = await findAudioElement();
    const url = audioEl.getAttribute('src') ?? '';
    expect(url).toBe('blob:lexideck-test-1');

    fireEvent.click(buttonByTestId('audio-remove-button'));

    expect(onRemove).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.getByTestId('audio-unbound')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('audio-element')).toBeNull();
    await waitFor(() => {
      expect(urls.revoked).toContain(url);
    });
    await waitFor(async () => {
      expect(await harness.db.media_assets.count()).toBe(0);
    });
    const assetId = uploaded[0] ?? '';
    expect(await harness.adapter.getMediaAsset(assetId)).toBeUndefined();
  });

  it('shows the bound audio immediately when mounted with an existing asset id', async () => {
    const seeded = await seedAudioAsset(harness.adapter, 'audio-existing', BAR_MATERIAL_ID, {
      content: 'existing-audio',
    });
    renderInsideProvider(
      harness.adapter,
      <AudioPlayerBar audioAssetId={seeded.id} onUpload={vi.fn()} />,
    );

    const audioEl = await findAudioElement();
    expect(audioEl.getAttribute('src')).toBe('blob:lexideck-test-1');
    expect(screen.queryByTestId('audio-unbound')).toBeNull();
    expect(screen.queryByTestId('audio-upload-button')).toBeNull();
    expect(screen.queryByTestId('audio-remove-button')).toBeNull();
    expect(screen.queryByTestId('audio-error')).toBeNull();
  });
});
