import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { MediaAssetSchema } from '../../schema/media';
import { SchemaMigrationError } from '../../schema/migrations';
import {
  T0,
  asMediaAsset,
  countRows,
  createHarness,
  disposeHarnesses,
  legacyRecord,
  materialFixture,
  mediaFixture,
  putRaw,
  readRaw,
} from './helpers';

afterEach(disposeHarnesses);

function requireLoaded<T>(value: T | undefined, label: string): T {
  if (value === undefined) {
    throw new Error(`expected ${label} to exist`);
  }
  return value;
}

/** UTF-8 "中文" followed by raw binary bytes (NUL, 0xFF, 0xFE, 0x80, 0x7F, LF). */
const BINARY_BYTES = new Uint8Array([
  0xe4, 0xb8, 0xad, 0xe6, 0x96, 0x87, 0x00, 0xff, 0xfe, 0x80, 0x7f, 0x0a,
]);

describe('saveMediaAsset / getMediaAsset', () => {
  it('round-trips a real Blob with non-ASCII and binary bytes through fake-indexeddb', async () => {
    const h = createHarness('media-binary');
    const { adapter } = h;
    const blob = new Blob([BINARY_BYTES], { type: 'audio/mpeg' });
    const asset = mediaFixture('media-1', 'm-1', T0 + 10, blob, {
      fileName: '晨读音频.mp3',
    });
    expect(asset.size).toBeUndefined();

    await adapter.saveMediaAsset(asset);

    const loaded = requireLoaded(await adapter.getMediaAsset('media-1'), 'media-1');
    expect(loaded.schemaVersion).toBe(1);
    expect(loaded.id).toBe('media-1');
    expect(loaded.materialId).toBe('m-1');
    expect(loaded.fileName).toBe('晨读音频.mp3');
    expect(loaded.mimeType).toBe('audio/mpeg');
    expect(loaded.createdAt).toBe(T0 + 10);
    // Missing size is accepted and stays missing.
    expect(loaded.size).toBeUndefined();
    expect(MediaAssetSchema.parse(loaded)).toEqual(loaded);

    // Exact binary payload survives the structured-clone/IndexedDB round-trip.
    expect(loaded.blob.size).toBe(BINARY_BYTES.length);
    expect(loaded.blob.type).toBe('audio/mpeg');
    const loadedBytes = new Uint8Array(await loaded.blob.arrayBuffer());
    expect(loadedBytes).toEqual(BINARY_BYTES);

    const raw = requireLoaded(await readRaw(h, 'media_assets', 'media-1'), 'raw row');
    expect(raw.schemaVersion).toBe(1);
    expect(raw.materialId).toBe('m-1');
  });

  it('round-trips non-ASCII text through Blob.text() and arrayBuffer()', async () => {
    const h = createHarness('media-text');
    const text = '第一段：晨读十分钟，让自信发声。\n第二段：Mr. Chen noticed the change. 🎧';
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const originalBytes = new Uint8Array(await blob.arrayBuffer());
    expect(originalBytes.length).toBeGreaterThan(text.length); // multi-byte UTF-8

    await h.adapter.saveMediaAsset(mediaFixture('media-text', 'm-1', T0, blob));

    const loaded = requireLoaded(await h.adapter.getMediaAsset('media-text'), 'media-text');
    expect(await loaded.blob.text()).toBe(text);
    const loadedBytes = new Uint8Array(await loaded.blob.arrayBuffer());
    expect(loadedBytes).toEqual(originalBytes);
    expect(loaded.blob.size).toBe(originalBytes.length);
  });

  it('preserves an explicit size and accepts a missing one', async () => {
    const h = createHarness('media-size');
    const withSize = mediaFixture(
      'media-sized',
      'm-1',
      T0,
      new Blob(['size-check'], { type: 'audio/mpeg' }),
      { size: 10 },
    );
    await h.adapter.saveMediaAsset(withSize);
    const loaded = requireLoaded(await h.adapter.getMediaAsset('media-sized'), 'media-sized');
    expect(loaded.size).toBe(10);

    await h.adapter.saveMediaAsset(mediaFixture('media-unsized', 'm-1', T0 + 1));
    const unsized = requireLoaded(await h.adapter.getMediaAsset('media-unsized'), 'media-unsized');
    expect(unsized.size).toBeUndefined();
  });

  it('returns undefined for a missing media asset', async () => {
    const { adapter } = createHarness('media-missing');
    expect(await adapter.getMediaAsset('nope')).toBeUndefined();
    expect(await adapter.listMediaAssets('m-unknown')).toEqual([]);
  });
});

describe('listMediaAssets', () => {
  it('lists only the requested material in chronological order (createdAt asc, then id asc)', async () => {
    const h = createHarness('media-list');
    const { adapter } = h;
    const blob = (): Blob => new Blob(['audio'], { type: 'audio/mpeg' });
    await adapter.saveMediaAsset(mediaFixture('m-late', 'm-1', T0 + 300, blob()));
    await adapter.saveMediaAsset(mediaFixture('m-tie-b', 'm-1', T0 + 200, blob()));
    await adapter.saveMediaAsset(mediaFixture('other', 'm-2', T0 + 50, blob()));
    await adapter.saveMediaAsset(mediaFixture('m-early', 'm-1', T0 + 100, blob()));
    await adapter.saveMediaAsset(mediaFixture('m-tie-a', 'm-1', T0 + 200, blob()));

    expect((await adapter.listMediaAssets('m-1')).map((item) => item.id)).toEqual([
      'm-early',
      'm-tie-a',
      'm-tie-b',
      'm-late',
    ]);
    expect((await adapter.listMediaAssets('m-2')).map((item) => item.id)).toEqual([
      'other',
    ]);
    // Every listed asset is migrated and carries its real Blob.
    for (const item of await adapter.listMediaAssets('m-1')) {
      expect(item.schemaVersion).toBe(1);
      expect(item.blob.size).toBeGreaterThan(0);
    }
  });
});

describe('deleteMediaAsset', () => {
  it('deletes exactly the requested asset and treats a missing id as a no-op', async () => {
    const h = createHarness('media-delete');
    const { adapter } = h;
    await adapter.saveMediaAsset(mediaFixture('media-1', 'm-1', T0));
    await adapter.saveMediaAsset(mediaFixture('media-2', 'm-1', T0 + 1));

    await adapter.deleteMediaAsset('media-1');

    expect(await adapter.getMediaAsset('media-1')).toBeUndefined();
    expect((await adapter.listMediaAssets('m-1')).map((item) => item.id)).toEqual([
      'media-2',
    ]);
    expect(await countRows(h, 'media_assets')).toBe(1);

    await expect(adapter.deleteMediaAsset('does-not-exist')).resolves.toBeUndefined();
    expect((await adapter.listMediaAssets('m-1')).map((item) => item.id)).toEqual([
      'media-2',
    ]);
    expect(await countRows(h, 'media_assets')).toBe(1);
  });
});

describe('media schema versions and migration', () => {
  it('stamps schemaVersion 1 for input lacking it without mutating the input or losing bytes', async () => {
    const h = createHarness('media-stamp');
    const blob = new Blob([BINARY_BYTES], { type: 'audio/mpeg' });
    const legacy = legacyRecord(mediaFixture('media-legacy', 'm-1', T0 + 5, blob, { size: 12 }));
    expect(legacy).not.toHaveProperty('schemaVersion');

    await h.adapter.saveMediaAsset(asMediaAsset(legacy));

    expect(legacy).not.toHaveProperty('schemaVersion');
    expect(legacy.size).toBe(12);
    const loaded = requireLoaded(await h.adapter.getMediaAsset('media-legacy'), 'media-legacy');
    expect(loaded.schemaVersion).toBe(1);
    expect(loaded.size).toBe(12);
    expect(new Uint8Array(await loaded.blob.arrayBuffer())).toEqual(BINARY_BYTES);
    expect((await readRaw(h, 'media_assets', 'media-legacy'))?.schemaVersion).toBe(1);
  });

  it('migrates a legacy raw row without schemaVersion on read', async () => {
    const h = createHarness('media-legacy-read');
    const blob = new Blob([BINARY_BYTES], { type: 'audio/mpeg' });
    await putRaw(h, 'media_assets', legacyRecord(mediaFixture('media-legacy', 'm-1', T0, blob)));

    const loaded = requireLoaded(await h.adapter.getMediaAsset('media-legacy'), 'media-legacy');
    expect(loaded.schemaVersion).toBe(1);
    expect(new Uint8Array(await loaded.blob.arrayBuffer())).toEqual(BINARY_BYTES);
    const listed = await h.adapter.listMediaAssets('m-1');
    expect(listed.map((item) => item.id)).toEqual(['media-legacy']);
    expect(listed[0]?.schemaVersion).toBe(1);
    // Reading does not rewrite the legacy row.
    expect((await readRaw(h, 'media_assets', 'media-legacy'))?.schemaVersion).toBeUndefined();
  });

  it('rejects invalid blobs and metadata, and future schemaVersion rows', async () => {
    const h = createHarness('media-invalid');
    const { adapter } = h;
    const good = mediaFixture('media-bad', 'm-1', T0);
    const spoofedBlob = {
      size: 3,
      type: 'audio/mpeg',
      slice: () => ({}),
      [Symbol.toStringTag]: 'Blob',
    };

    await expect(
      adapter.saveMediaAsset(asMediaAsset({ ...good, blob: 'not-a-blob' })),
    ).rejects.toBeInstanceOf(ZodError);
    await expect(
      adapter.saveMediaAsset(asMediaAsset({ ...good, blob: null })),
    ).rejects.toBeInstanceOf(ZodError);
    await expect(
      adapter.saveMediaAsset(asMediaAsset({ ...good, blob: spoofedBlob })),
    ).rejects.toBeInstanceOf(ZodError);
    await expect(
      adapter.saveMediaAsset(asMediaAsset({ ...good, size: -1 })),
    ).rejects.toBeInstanceOf(ZodError);
    await expect(
      adapter.saveMediaAsset({ ...good, schemaVersion: 2 }),
    ).rejects.toBeInstanceOf(SchemaMigrationError);

    expect(await countRows(h, 'media_assets')).toBe(0);
    expect(await adapter.getMediaAsset('media-bad')).toBeUndefined();

    // A future-version row persisted directly is rejected on get, quarantined
    // on list, and never downgraded.
    const blob = new Blob(['future'], { type: 'audio/mpeg' });
    await putRaw(h, 'media_assets', {
      ...mediaFixture('media-future', 'm-1', T0, blob),
      schemaVersion: 2,
    });
    await expect(adapter.getMediaAsset('media-future')).rejects.toBeInstanceOf(
      SchemaMigrationError,
    );
    await expect(adapter.listMediaAssets('m-1')).resolves.toEqual([]);
    expect(adapter.listQuarantined()).toEqual([
      expect.objectContaining({ table: 'media_assets', id: 'media-future' }),
    ]);
    expect((await readRaw(h, 'media_assets', 'media-future'))?.schemaVersion).toBe(2);
  });
});

describe('deleteMaterial cascade for media', () => {
  it('removes only the deleted material media assets', async () => {
    const h = createHarness('media-cascade');
    const { adapter } = h;
    await adapter.saveMaterial(materialFixture('m-1'));
    await adapter.saveMaterial(materialFixture('m-2'));
    await adapter.saveMediaAsset(mediaFixture('media-1a', 'm-1', T0));
    await adapter.saveMediaAsset(mediaFixture('media-1b', 'm-1', T0 + 1));
    await adapter.saveMediaAsset(mediaFixture('media-2a', 'm-2', T0));

    await adapter.deleteMaterial('m-1');

    expect(await adapter.listMediaAssets('m-1')).toEqual([]);
    expect(await adapter.getMediaAsset('media-1a')).toBeUndefined();
    expect(await adapter.getMediaAsset('media-1b')).toBeUndefined();
    expect((await adapter.listMediaAssets('m-2')).map((item) => item.id)).toEqual([
      'media-2a',
    ]);
    expect(await countRows(h, 'media_assets')).toBe(1);
  });
});
