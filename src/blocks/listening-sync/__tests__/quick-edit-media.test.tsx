import { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MediaAssetProvider } from '../../../shared/audio-player';
import {
  DexieStorageAdapter,
  createLexiDeckDB,
  type LexiDeckDB,
} from '../../../core/storage';
import type { ListeningSyncBlock } from '../types';
import { QuickEditView } from '../QuickEditView';
import { blockWith, deepFreeze, listeningBlock } from './edit-fixtures';

/**
 * Real-provider tests for the listening QuickEdit audio strip: a real
 * `MediaAssetProvider` backed by a real Dexie/IndexedDB adapter (unique DB per
 * test) uploads through the `listening-edit-upload-input`, persists the blob in
 * `media_assets` and rebinds only `audioAssetId`.
 */

const MATERIAL_ID = 'material-listen-1';

interface MediaHarness {
  dbName: string;
  db: LexiDeckDB;
  adapter: DexieStorageAdapter;
}

const activeHarnesses: MediaHarness[] = [];
let harnessCounter = 0;

function createHarness(): MediaHarness {
  harnessCounter += 1;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const dbName = `lexideck-listen-edit-${harnessCounter}-${token}`;
  const db = createLexiDeckDB(dbName);
  const harness: MediaHarness = { dbName, db, adapter: new DexieStorageAdapter(db, dbName) };
  activeHarnesses.push(harness);
  return harness;
}

async function disposeHarnesses(): Promise<void> {
  for (const harness of activeHarnesses.splice(0)) {
    harness.adapter.close();
    await harness.db.delete();
  }
}

const originalCreateUrl = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
const originalRevokeUrl = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
const createdUrls: string[] = [];
const revokedUrls: string[] = [];
let urlCounter = 0;

function installUrlStubs(): void {
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: (): string => {
      urlCounter += 1;
      const url = `blob:listening-test-${urlCounter}`;
      createdUrls.push(url);
      return url;
    },
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    writable: true,
    value: (url: string): void => {
      revokedUrls.push(url);
    },
  });
}

function restoreUrlStubs(): void {
  if (originalCreateUrl === undefined) Reflect.deleteProperty(URL, 'createObjectURL');
  else Object.defineProperty(URL, 'createObjectURL', originalCreateUrl);
  if (originalRevokeUrl === undefined) Reflect.deleteProperty(URL, 'revokeObjectURL');
  else Object.defineProperty(URL, 'revokeObjectURL', originalRevokeUrl);
}

beforeEach(() => {
  urlCounter = 0;
  createdUrls.length = 0;
  revokedUrls.length = 0;
  installUrlStubs();
});

afterEach(async () => {
  cleanup();
  restoreUrlStubs();
  await disposeHarnesses();
});

interface MediaCalls {
  calls: ListeningSyncBlock[];
  last: () => ListeningSyncBlock;
  harness: MediaHarness;
}

function renderWithProvider(
  initial: ListeningSyncBlock,
  harness: MediaHarness = createHarness(),
): MediaCalls {
  const frozen = deepFreeze(initial);
  const calls: ListeningSyncBlock[] = [];
  function Host() {
    const [block, setBlock] = useState<ListeningSyncBlock>(frozen);
    return (
      <MediaAssetProvider storage={harness.adapter} materialId={MATERIAL_ID}>
        <QuickEditView
          block={block}
          onChange={(next) => {
            calls.push(next);
            setBlock(next);
          }}
        />
      </MediaAssetProvider>
    );
  }
  render(<Host />);
  const last = (): ListeningSyncBlock => {
    const value = calls[calls.length - 1];
    if (value === undefined) throw new Error('onChange was not called');
    return value;
  };
  return { calls, last, harness };
}

function pickFile(file: File): void {
  fireEvent.change(screen.getByTestId('listening-edit-upload-input'), {
    target: { files: [file] },
  });
}

function audioError(): HTMLElement | null {
  return screen.queryByTestId('listening-edit-audio-error');
}

describe('QuickEditView audio upload with a real MediaAssetProvider', () => {
  it('uploads an mp3, persists the blob and rebinds only audioAssetId', async () => {
    const { calls, last, harness } = renderWithProvider(listeningBlock);
    const name = screen.getByTestId('listening-edit-audio-name');
    const button = screen.getByTestId('listening-edit-upload-button');
    expect(name).toHaveTextContent('未绑定音频');
    expect(button).toHaveTextContent('上传音频');
    expect(button).toBeEnabled();
    expect(screen.queryByTestId('listening-edit-audio-hint')).not.toBeInTheDocument();

    const file = new File(['lexideck-listen-bytes'], 'listen.mp3', { type: 'audio/mpeg' });
    pickFile(file);
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent('上传中…');

    await waitFor(() => expect(calls).toHaveLength(1));
    const next = last();
    const assetId = next.audioAssetId;
    expect(assetId).toBeDefined();
    expect(assetId).toMatch(/^audio-/);
    expect(next.title).toBe(listeningBlock.title);
    expect(next.segments).toBe(listeningBlock.segments);
    expect(JSON.stringify(next)).not.toContain('lexideck-listen-bytes');

    const stored = assetId === undefined ? undefined : await harness.adapter.getMediaAsset(assetId);
    expect(stored).toBeDefined();
    expect(stored?.materialId).toBe(MATERIAL_ID);
    expect(stored?.fileName).toBe('listen.mp3');
    expect(stored?.mimeType).toBe('audio/mpeg');
    expect(stored?.blob.size).toBe(file.size);
    expect(await stored?.blob.text()).toBe('lexideck-listen-bytes');

    await waitFor(() => expect(name).toHaveTextContent('listen.mp3'));
    expect(button).toHaveTextContent('替换音频');
    expect(button).toBeEnabled();
    expect(audioError()).not.toBeInTheDocument();
  });

  it('replaces the bound asset and keeps the old media_assets row in place', async () => {
    const harness = createHarness();
    const oldBlob = new Blob(['old-audio-bytes'], { type: 'audio/mpeg' });
    await harness.adapter.saveMediaAsset({
      schemaVersion: 1,
      id: 'audio-old',
      materialId: MATERIAL_ID,
      fileName: 'old-lesson.mp3',
      mimeType: 'audio/mpeg',
      size: oldBlob.size,
      createdAt: Date.now(),
      blob: oldBlob,
    });
    const { calls, last } = renderWithProvider(blockWith({ audioAssetId: 'audio-old' }), harness);
    const name = screen.getByTestId('listening-edit-audio-name');
    await waitFor(() => expect(name).toHaveTextContent('old-lesson.mp3'));
    expect(screen.getByTestId('listening-edit-upload-button')).toHaveTextContent('替换音频');

    pickFile(new File(['new-audio-bytes'], 'new-lesson.mp3', { type: 'audio/mpeg' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    const newId = last().audioAssetId;
    expect(newId).toBeDefined();
    expect(newId).not.toBe('audio-old');
    await waitFor(() => expect(name).toHaveTextContent('new-lesson.mp3'));

    // Replacing a draft binding never deletes the previously bound asset.
    const oldRow = await harness.adapter.getMediaAsset('audio-old');
    expect(oldRow).toBeDefined();
    expect(oldRow?.fileName).toBe('old-lesson.mp3');
    expect(await oldRow?.blob.text()).toBe('old-audio-bytes');
    expect(screen.getByTestId('listening-edit-upload-button')).toHaveTextContent('替换音频');
  });

  it('rejects empty and non-audio files honestly, then clears the error on a valid upload', async () => {
    const { calls, harness } = renderWithProvider(listeningBlock);
    pickFile(new File([], 'empty.mp3', { type: 'audio/mpeg' }));
    await waitFor(() => expect(audioError()).toHaveTextContent('音频文件为空，请重新选择有效文件'));
    expect(calls).toHaveLength(0);

    pickFile(new File(['not audio'], 'notes.txt', { type: 'text/plain' }));
    await waitFor(() =>
      expect(audioError()).toHaveTextContent('仅支持 MP3 / WAV / M4A / OGG / AAC / WEBM 音频文件，请重新选择'),
    );
    pickFile(new File(['not audio'], 'listen.mp3', { type: 'text/plain' }));
    await waitFor(() =>
      expect(audioError()).toHaveTextContent('音频文件类型不受支持或与扩展名不匹配，请选择有效的音频文件'),
    );
    expect(calls).toHaveLength(0);
    expect(await harness.db.media_assets.count()).toBe(0);
    expect(screen.getByTestId('listening-edit-audio-name')).toHaveTextContent('未绑定音频');

    pickFile(new File(['fresh-bytes'], 'listen.mp3', { type: 'audio/mpeg' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(audioError()).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId('listening-edit-audio-name')).toHaveTextContent('listen.mp3'),
    );
  });

  it('reports a save failure honestly without binding the block', async () => {
    const harness = createHarness();
    const { calls } = renderWithProvider(listeningBlock, harness);
    const spy = vi
      .spyOn(harness.adapter, 'saveMediaAsset')
      .mockRejectedValueOnce(new Error('本地存储写入音频失败'));
    pickFile(new File(['bytes'], 'listen.mp3', { type: 'audio/mpeg' }));
    await waitFor(() =>
      expect(audioError()).toHaveTextContent('本地存储写入音频失败'),
    );
    expect(calls).toHaveLength(0);
    expect(screen.getByTestId('listening-edit-audio-name')).toHaveTextContent('未绑定音频');
    expect(await harness.db.media_assets.count()).toBe(0);
    await waitFor(() => expect(screen.getByTestId('listening-edit-upload-button')).toBeEnabled());
    expect(screen.getByTestId('listening-edit-upload-button')).toHaveTextContent('上传音频');
    spy.mockRestore();
  });

  it('shows a dangling audio id as missing and recovers on the next upload', async () => {
    const { calls, last } = renderWithProvider(blockWith({ audioAssetId: 'audio-missing' }));
    const name = screen.getByTestId('listening-edit-audio-name');
    await waitFor(() => expect(name).toHaveTextContent('音频文件缺失（audio-missing）'));
    expect(screen.getByTestId('listening-edit-upload-button')).toHaveTextContent('替换音频');

    pickFile(new File(['bytes'], 'recovered.mp3', { type: 'audio/mpeg' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(last().audioAssetId).toMatch(/^audio-/);
    expect(last().audioAssetId).not.toBe('audio-missing');
    await waitFor(() => expect(name).toHaveTextContent('recovered.mp3'));
  });

  it('defaults a blank MIME type from the mp3 extension and stores the bytes', async () => {
    const { calls, last, harness } = renderWithProvider(listeningBlock);
    const content = 'blank-mime-bytes';
    pickFile(new File([content], 'listen.mp3', { type: '' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    const id = last().audioAssetId;
    expect(id).toBeDefined();
    const stored = id === undefined ? undefined : await harness.adapter.getMediaAsset(id);
    expect(stored?.mimeType).toBe('audio/mpeg');
    expect(stored?.blob.size).toBe(content.length);
    expect(await stored?.blob.text()).toBe(content);
    expect(createdUrls).toEqual([]);
    expect(revokedUrls).toEqual([]);
  });
});
