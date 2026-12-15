import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { CURRENT_SCHEMA_VERSION } from '../../../core/schema/common';
import { MediaAssetSchema, mediaAssetToMeta } from '../../../core/schema/media';
import type { DexieStorageAdapter } from '../../../core/storage';
import { MediaAssetProvider, useMediaAsset } from '../MediaAssetProvider';
import type { MediaAssetContextValue } from '../types';
import {
  audioFile,
  createAudioHarness,
  disposeAudioHarnesses,
  installObjectUrlStubs,
  readMediaRow,
  requireMediaAsset,
  restoreObjectUrlStubs,
  seedAudioAsset,
  type AudioHarness,
  type ObjectUrlStubs,
} from './test-utils';

const MATERIAL_ID = 'mat-provider';
const OTHER_MATERIAL_ID = 'mat-other';

let harness: AudioHarness;
let urls: ObjectUrlStubs;

function createWrapper(adapter: DexieStorageAdapter, materialId = MATERIAL_ID) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <MediaAssetProvider storage={adapter} materialId={materialId}>
        {children}
      </MediaAssetProvider>
    );
  };
}

function renderProvider(
  materialId = MATERIAL_ID,
): ReturnType<typeof renderHook<MediaAssetContextValue, unknown>> {
  return renderHook(() => useMediaAsset(), {
    wrapper: createWrapper(harness.adapter, materialId),
  });
}

beforeEach(() => {
  harness = createAudioHarness('provider');
  urls = installObjectUrlStubs();
});

afterEach(async () => {
  cleanup();
  restoreObjectUrlStubs();
  vi.restoreAllMocks();
  await disposeAudioHarnesses();
});

describe('uploadAudio', () => {
  it('validates and persists the audio file into media_assets with schemaVersion and blob bytes', async () => {
    const { result } = renderProvider();
    expect(result.current.materialId).toBe(MATERIAL_ID);

    const file = audioFile('晨读听力.mp3', '晨读音频内容', 'audio/mpeg');
    const assetId = await result.current.uploadAudio(file);

    expect(assetId).toMatch(/^audio-/);
    const stored = requireMediaAsset(
      await harness.adapter.getMediaAsset(assetId),
      'uploaded asset',
    );
    expect(stored.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(stored.id).toBe(assetId);
    expect(stored.materialId).toBe(MATERIAL_ID);
    expect(stored.fileName).toBe('晨读听力.mp3');
    expect(stored.mimeType).toBe('audio/mpeg');
    expect(stored.size).toBe(file.size);
    expect(typeof stored.createdAt).toBe('number');
    expect(stored.createdAt).toBeGreaterThan(0);
    expect(stored.blob.type).toBe('audio/mpeg');
    expect(await stored.blob.text()).toBe('晨读音频内容');
    expect(MediaAssetSchema.parse(stored)).toEqual(stored);

    // The row really lives in the real Dexie `media_assets` table.
    const raw = requireMediaAsset(await readMediaRow(harness, assetId), 'raw row');
    expect(raw.materialId).toBe(MATERIAL_ID);
    expect(raw.blob.size).toBe(file.size);
    expect(await harness.db.media_assets.count()).toBe(1);
  });

  it('falls back to the extension-derived MIME type when File.type is empty', async () => {
    const { result } = renderProvider();
    const assetId = await result.current.uploadAudio(
      new File(['m4a-bytes'], 'lecture.M4A', { type: '' }),
    );
    const stored = requireMediaAsset(await harness.adapter.getMediaAsset(assetId), 'asset');
    expect(stored.mimeType).toBe('audio/mp4');
    expect(stored.fileName).toBe('lecture.M4A');
  });

  it('rejects invalid files with the validation message and stores nothing', async () => {
    const { result } = renderProvider();

    await expect(
      result.current.uploadAudio(new File(['data'], 'notes.txt', { type: 'audio/mpeg' })),
    ).rejects.toThrow('仅支持');
    await expect(
      result.current.uploadAudio(new File([], 'empty.mp3', { type: 'audio/mpeg' })),
    ).rejects.toThrow('音频文件为空，请重新选择有效文件');
    await expect(
      result.current.uploadAudio(new File(['data'], 'fake.mp3', { type: 'text/plain' })),
    ).rejects.toThrow('音频文件类型不受支持或与扩展名不匹配');

    expect(await harness.db.media_assets.count()).toBe(0);
    expect(await harness.adapter.listMediaAssets(MATERIAL_ID)).toEqual([]);
  });

  it('gives concurrent uploads distinct ids and persists every asset', async () => {
    const { result } = renderProvider();
    const [first, second] = await Promise.all([
      result.current.uploadAudio(audioFile('a.mp3', 'aaa')),
      result.current.uploadAudio(audioFile('b.mp3', 'bbb')),
    ]);
    expect(first).not.toBe(second);
    const assets = await harness.adapter.listMediaAssets(MATERIAL_ID);
    expect(assets.map((asset) => asset.id).sort()).toEqual([first, second].sort());
  });
});

describe('getAudioUrl', () => {
  it('creates a blob URL from the stored blob and reuses it for repeated requests', async () => {
    await seedAudioAsset(harness.adapter, 'audio-seed', MATERIAL_ID, {
      content: 'cached-bytes',
    });
    const { result } = renderProvider();

    const first = await result.current.getAudioUrl('audio-seed');
    expect(first).toBe('blob:lexideck-test-1');
    expect(urls.created).toEqual(['blob:lexideck-test-1']);
    expect(urls.blobs).toHaveLength(1);
    const blob = urls.blobs[0];
    if (!(blob instanceof Blob)) {
      throw new Error('expected createObjectURL to receive a Blob');
    }
    expect(await blob.text()).toBe('cached-bytes');
    expect(blob.type).toBe('audio/mpeg');

    const second = await result.current.getAudioUrl('audio-seed');
    expect(second).toBe(first);
    expect(urls.created).toHaveLength(1);
  });

  it('returns null for empty, unknown and foreign-material asset ids without creating URLs', async () => {
    await seedAudioAsset(harness.adapter, 'audio-foreign', OTHER_MATERIAL_ID);
    const { result } = renderProvider();

    expect(await result.current.getAudioUrl('')).toBeNull();
    expect(await result.current.getAudioUrl('audio-missing')).toBeNull();
    expect(await result.current.getAudioUrl('audio-foreign')).toBeNull();
    expect(urls.created).toEqual([]);
    // The foreign asset is untouched in storage.
    expect(await harness.adapter.getMediaAsset('audio-foreign')).toBeDefined();
  });

  it('dedupes concurrent requests for the same asset into one object URL', async () => {
    await seedAudioAsset(harness.adapter, 'audio-dedupe', MATERIAL_ID);
    const { result } = renderProvider();
    const [first, second, third] = await Promise.all([
      result.current.getAudioUrl('audio-dedupe'),
      result.current.getAudioUrl('audio-dedupe'),
      result.current.getAudioUrl('audio-dedupe'),
    ]);
    expect(first).toBe('blob:lexideck-test-1');
    expect(second).toBe(first);
    expect(third).toBe(first);
    expect(urls.created).toHaveLength(1);
  });

  it('rejects when the environment has no createObjectURL support', async () => {
    await seedAudioAsset(harness.adapter, 'audio-unsupported', MATERIAL_ID);
    const { result } = renderProvider();
    expect(Reflect.deleteProperty(URL, 'createObjectURL')).toBe(true);
    await expect(result.current.getAudioUrl('audio-unsupported')).rejects.toThrow(
      '当前环境不支持 URL.createObjectURL，无法生成音频播放地址',
    );
    expect(urls.created).toEqual([]);
  });

  it('maps a createObjectURL failure to a readable error and retries on the next call', async () => {
    await seedAudioAsset(harness.adapter, 'audio-retry', MATERIAL_ID);
    const { result } = renderProvider();
    const stub = URL.createObjectURL;
    URL.createObjectURL = (() => {
      throw new Error('blob store unavailable');
    }) as typeof URL.createObjectURL;

    await expect(result.current.getAudioUrl('audio-retry')).rejects.toThrow(
      '无法生成音频播放地址，请检查浏览器是否支持本地音频播放',
    );
    expect(urls.created).toEqual([]);

    // The failure was not cached: a later call resolves normally.
    URL.createObjectURL = stub;
    expect(await result.current.getAudioUrl('audio-retry')).toBe('blob:lexideck-test-1');
    expect(urls.created).toEqual(['blob:lexideck-test-1']);
  });
});

describe('getAudioMeta', () => {
  it('returns JSON-safe metadata equal to mediaAssetToMeta for this material', async () => {
    const seeded = await seedAudioAsset(harness.adapter, 'audio-meta', MATERIAL_ID, {
      fileName: '听力.mp3',
      content: 'meta-bytes',
    });
    const { result } = renderProvider();

    const meta = await result.current.getAudioMeta('audio-meta');
    expect(meta).toEqual(mediaAssetToMeta(seeded));
    expect(meta).toMatchObject({
      id: 'audio-meta',
      materialId: MATERIAL_ID,
      fileName: '听力.mp3',
      mimeType: 'audio/mpeg',
      size: seeded.blob.size,
    });
    expect(meta).not.toHaveProperty('blob');
    expect(JSON.parse(JSON.stringify(meta))).toEqual(meta);
  });

  it('returns null for empty, unknown and foreign-material asset ids', async () => {
    await seedAudioAsset(harness.adapter, 'audio-foreign', OTHER_MATERIAL_ID);
    const { result } = renderProvider();
    expect(await result.current.getAudioMeta('')).toBeNull();
    expect(await result.current.getAudioMeta('audio-missing')).toBeNull();
    expect(await result.current.getAudioMeta('audio-foreign')).toBeNull();
  });
});

describe('removeAudio', () => {
  it('revokes the cached URL and deletes the asset row', async () => {
    await seedAudioAsset(harness.adapter, 'audio-remove', MATERIAL_ID);
    const { result } = renderProvider();
    const url = await result.current.getAudioUrl('audio-remove');
    expect(url).toBe('blob:lexideck-test-1');

    await result.current.removeAudio('audio-remove');

    expect(urls.revoked).toEqual(['blob:lexideck-test-1']);
    expect(await harness.adapter.getMediaAsset('audio-remove')).toBeUndefined();
    expect(await harness.db.media_assets.count()).toBe(0);
    // Nothing is left to resolve: no new URL is created.
    expect(await result.current.getAudioUrl('audio-remove')).toBeNull();
    expect(urls.created).toHaveLength(1);
  });

  it('treats empty and unknown ids as no-ops', async () => {
    const { result } = renderProvider();
    await expect(result.current.removeAudio('')).resolves.toBeUndefined();
    await expect(result.current.removeAudio('audio-unknown')).resolves.toBeUndefined();
    expect(urls.revoked).toEqual([]);
    expect(await harness.db.media_assets.count()).toBe(0);
  });

  it('never deletes an asset owned by another material', async () => {
    await seedAudioAsset(harness.adapter, 'audio-foreign', OTHER_MATERIAL_ID);
    const { result } = renderProvider();

    await result.current.removeAudio('audio-foreign');

    expect(await harness.adapter.getMediaAsset('audio-foreign')).toBeDefined();
    expect(await harness.db.media_assets.count()).toBe(1);
    expect(urls.revoked).toEqual([]);
  });

  it('still revokes a cached URL when the stored row already disappeared', async () => {
    await seedAudioAsset(harness.adapter, 'audio-vanished', MATERIAL_ID);
    const { result } = renderProvider();
    const url = await result.current.getAudioUrl('audio-vanished');
    await harness.adapter.deleteMediaAsset('audio-vanished');

    await expect(result.current.removeAudio('audio-vanished')).resolves.toBeUndefined();
    expect(urls.revoked).toEqual([url]);
  });
});

describe('useMediaAsset outside a provider', () => {
  it('throws a readable error explaining the provider requirement', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useMediaAsset())).toThrow(/MediaAssetProvider/);
    consoleError.mockRestore();
  });

  it('exposes the current materialId as part of the context value', () => {
    const { result } = renderProvider(OTHER_MATERIAL_ID);
    expect(result.current.materialId).toBe(OTHER_MATERIAL_ID);
  });
});
