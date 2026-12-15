/**
 * Prep-mode audio binding through the teach view: upload / replace / remove
 * and their failure paths. Runs against the real MediaAssetProvider + Dexie
 * harness, so asset rows and cleanup are asserted against actual storage.
 */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ListeningSyncBlock } from '../types';
import {
  audioFile,
  createTeachHarness,
  disposeTeachHarnesses,
  findAudioElement,
  inputByTestId,
  installMediaPlaybackStubs,
  installObjectUrlStubs,
  renderTeachView,
  restoreObjectUrlStubs,
  seedAudioAsset,
  selectFile,
  type TeachHarness,
} from './teach-harness';
import { MATERIAL_ID, makeListeningBlock } from './teach-fixtures';

const OLD_AUDIO_ID = 'audio-old-binding';

let harness: TeachHarness;

beforeEach(() => {
  harness = createTeachHarness('teach-audio-upload');
  installMediaPlaybackStubs();
  installObjectUrlStubs();
});

afterEach(async () => {
  cleanup();
  restoreObjectUrlStubs();
  vi.restoreAllMocks();
  await disposeTeachHarnesses();
});

function mediaCount(): Promise<number> {
  return harness.db.media_assets.count();
}

describe('TeachView audio binding', () => {
  it('binds an uploaded file from the player bar picker and mounts the audio element', async () => {
    const block = makeListeningBlock();
    let persisted: ListeningSyncBlock | null = null;
    const onUpdateBlock = vi.fn(async (next: ListeningSyncBlock) => {
      persisted = next;
    });
    const { rerender } = renderTeachView(harness.adapter, { block, onUpdateBlock });
    expect(screen.getByTestId('audio-unbound')).toBeInTheDocument();

    selectFile(inputByTestId('audio-upload-input'), audioFile('lesson-one.mp3', 'one-bytes'));
    await waitFor(() => expect(onUpdateBlock).toHaveBeenCalledTimes(1));

    if (persisted === null) throw new Error('expected onUpdateBlock to persist the binding');
    const next: ListeningSyncBlock = persisted;
    const newId = next.audioAssetId;
    expect(newId).toBeTruthy();
    expect(newId?.startsWith('audio-')).toBe(true);
    expect(next.title).toBe(block.title);
    expect(next.segments).toEqual(block.segments);

    const row = await harness.db.media_assets.get(newId ?? '');
    expect(row?.materialId).toBe(MATERIAL_ID);
    expect(row?.fileName).toBe('lesson-one.mp3');
    expect(row?.mimeType).toBe('audio/mpeg');

    // Simulate the parent persisting the binding: the bar swaps to the player.
    rerender({ block: next });
    const audio = await findAudioElement();
    expect(audio.getAttribute('src')).toMatch(/^blob:/);
    expect(screen.queryByTestId('audio-unbound')).toBeNull();
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('当前段：Text 1');
    expect(onUpdateBlock).toHaveBeenCalledTimes(1);
  });

  it('replaces a bound file and removes the old asset only after the new binding is saved', async () => {
    await seedAudioAsset(harness.adapter, OLD_AUDIO_ID, MATERIAL_ID, { fileName: 'old.mp3' });
    const block = makeListeningBlock({ audioAssetId: OLD_AUDIO_ID });
    let persisted: ListeningSyncBlock | null = null;
    const onUpdateBlock = vi.fn(async (next: ListeningSyncBlock) => {
      persisted = next;
    });
    const { rerender } = renderTeachView(harness.adapter, {
      block,
      mode: 'prep',
      onUpdateBlock,
    });
    await findAudioElement();
    expect(screen.getByTestId('listening-audio-upload')).toHaveTextContent(
      '已绑定音频，可重新上传替换',
    );

    selectFile(
      inputByTestId('listening-audio-upload-input'),
      audioFile('new-lesson.mp3', 'new-audio-bytes'),
    );
    await waitFor(() => expect(onUpdateBlock).toHaveBeenCalledTimes(1));

    if (persisted === null) throw new Error('expected onUpdateBlock to persist the new binding');
    const next: ListeningSyncBlock = persisted;
    const newId = next.audioAssetId;
    expect(newId).toBeTruthy();
    expect(newId).not.toBe(OLD_AUDIO_ID);
    expect(next.segments).toEqual(block.segments);

    const newRow = await harness.db.media_assets.get(newId ?? '');
    expect(newRow?.fileName).toBe('new-lesson.mp3');
    // Old row is released once the binding is durable.
    await waitFor(async () => {
      expect(await harness.db.media_assets.get(OLD_AUDIO_ID)).toBeUndefined();
    });
    expect(await mediaCount()).toBe(1);

    rerender({ block: next });
    const audio = await findAudioElement();
    expect(audio.getAttribute('src')).toMatch(/^blob:/);
  });

  it('removes the binding and deletes the asset row when 移除音频 is clicked', async () => {
    await seedAudioAsset(harness.adapter, OLD_AUDIO_ID, MATERIAL_ID);
    const block = makeListeningBlock({ audioAssetId: OLD_AUDIO_ID });
    let persisted: ListeningSyncBlock | null = null;
    const onUpdateBlock = vi.fn(async (next: ListeningSyncBlock) => {
      persisted = next;
    });
    const { rerender } = renderTeachView(harness.adapter, {
      block,
      mode: 'prep',
      onUpdateBlock,
    });
    await findAudioElement();

    fireEvent.click(screen.getByTestId('audio-remove-button'));
    await waitFor(() => expect(onUpdateBlock).toHaveBeenCalledTimes(1));
    if (persisted === null) throw new Error('expected onUpdateBlock to clear the binding');
    const next: ListeningSyncBlock = persisted;
    expect(next.audioAssetId).toBeUndefined();
    expect(next.segments).toEqual(block.segments);
    await waitFor(async () => {
      expect(await harness.db.media_assets.get(OLD_AUDIO_ID)).toBeUndefined();
    });
    expect(await mediaCount()).toBe(0);

    rerender({ block: next });
    expect(screen.getByTestId('audio-unbound')).toBeInTheDocument();
    expect(screen.queryByTestId('audio-element')).toBeNull();
    expect(screen.getByTestId('listening-audio-upload')).toHaveTextContent(
      '尚未绑定音频，请上传本地 MP3/WAV',
    );
  });

  it('rejects an unsupported file through the single audio-error region and saves nothing', async () => {
    const block = makeListeningBlock();
    const onUpdateBlock = vi.fn();
    renderTeachView(harness.adapter, { block, mode: 'prep', onUpdateBlock });

    selectFile(
      inputByTestId('audio-upload-input'),
      new File(['plain text'], 'notes.txt', { type: 'text/plain' }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('audio-error')).toHaveTextContent(
        '仅支持 MP3 / WAV / M4A / OGG / AAC / WEBM 音频文件，请重新选择',
      ),
    );
    expect(onUpdateBlock).not.toHaveBeenCalled();
    expect(await mediaCount()).toBe(0);
    // Other slots of the single error region do not duplicate the message.
    expect(screen.getAllByTestId('audio-error')).toHaveLength(1);
  });

  it('cleans up the uploaded asset when persisting the binding fails', async () => {
    const block = makeListeningBlock();
    const onUpdateBlock = vi.fn(async () => {
      throw new Error('保存失败');
    });
    renderTeachView(harness.adapter, { block, mode: 'prep', onUpdateBlock });

    selectFile(inputByTestId('audio-upload-input'), audioFile('lesson.mp3', 'bytes'));
    await waitFor(() =>
      expect(screen.getByTestId('audio-error')).toHaveTextContent('保存失败'),
    );
    // The orphaned upload must not linger after the binding failed.
    await waitFor(async () => {
      expect(await mediaCount()).toBe(0);
    });
    expect(screen.getByTestId('audio-unbound')).toBeInTheDocument();
  });

  it('keeps the asset and binding when removing the audio fails to persist', async () => {
    await seedAudioAsset(harness.adapter, OLD_AUDIO_ID, MATERIAL_ID);
    const block = makeListeningBlock({ audioAssetId: OLD_AUDIO_ID });
    const onUpdateBlock = vi.fn(async () => {
      throw new Error('');
    });
    renderTeachView(harness.adapter, { block, mode: 'prep', onUpdateBlock });
    await findAudioElement();

    fireEvent.click(screen.getByTestId('audio-remove-button'));
    await waitFor(() =>
      expect(screen.getByTestId('audio-error')).toHaveTextContent('移除音频失败，请重试'),
    );
    expect(await harness.db.media_assets.get(OLD_AUDIO_ID)).toBeDefined();
    expect(screen.getByTestId('audio-element')).toBeInTheDocument();
  });

  it('hides the destructive remove control in classroom mode and only shows it in prep mode', async () => {
    await seedAudioAsset(harness.adapter, OLD_AUDIO_ID, MATERIAL_ID);
    const block = makeListeningBlock({ audioAssetId: OLD_AUDIO_ID });
    const { rerender } = renderTeachView(harness.adapter, { block });
    await findAudioElement();
    expect(screen.queryByTestId('audio-remove-button')).toBeNull();
    expect(screen.queryByTestId('listening-audio-upload')).toBeNull();

    rerender({ block, mode: 'prep' });
    expect(await screen.findByTestId('audio-remove-button')).toBeInTheDocument();
    expect(screen.getByTestId('listening-audio-upload')).toBeInTheDocument();
  });

  it('reports unbound audio honestly instead of the not-ready message when playing a segment', async () => {
    const block = makeListeningBlock();
    renderTeachView(harness.adapter, { block });
    expect(screen.getByTestId('audio-unbound')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('listening-play-segment'));
    expect(screen.getByTestId('listening-calibration-error')).toHaveTextContent(
      '尚未绑定听力音频，请先在备课态上传音频',
    );
    expect(screen.queryByTestId('audio-error')).toBeNull();
  });
});
