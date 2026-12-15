import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import type { MediaAsset } from '../../../core/schema/media';
import type { DexieStorageAdapter } from '../../../core/storage';
import { MediaAssetProvider, useMediaAsset } from '../MediaAssetProvider';
import type { MediaAssetContextValue } from '../types';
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

const MATERIAL_A = 'mat-a';
const MATERIAL_B = 'mat-b';

let harness: AudioHarness;
let urls: ObjectUrlStubs;

interface SwitchableWrapper {
  Wrapper: (props: { children: ReactNode }) => ReactElement;
  setMaterialId: (next: string) => void;
}

/** A wrapper whose `materialId` can be changed between rerenders. */
function createSwitchableWrapper(adapter: DexieStorageAdapter): SwitchableWrapper {
  let materialId = MATERIAL_A;
  const Wrapper = ({ children }: { children: ReactNode }): ReactElement => (
    <MediaAssetProvider storage={adapter} materialId={materialId}>
      {children}
    </MediaAssetProvider>
  );
  return {
    Wrapper,
    setMaterialId: (next: string) => {
      materialId = next;
    },
  };
}

function setup(): {
  result: { current: MediaAssetContextValue };
  rerender: () => void;
  unmount: () => void;
  setMaterialId: (next: string) => void;
} {
  const { Wrapper, setMaterialId } = createSwitchableWrapper(harness.adapter);
  const view = renderHook(() => useMediaAsset(), { wrapper: Wrapper });
  return {
    result: view.result,
    rerender: view.rerender,
    unmount: view.unmount,
    setMaterialId,
  };
}

beforeEach(() => {
  harness = createAudioHarness('lifecycle');
  urls = installObjectUrlStubs();
});

afterEach(async () => {
  cleanup();
  restoreObjectUrlStubs();
  vi.restoreAllMocks();
  await disposeAudioHarnesses();
});

describe('material switch', () => {
  it('revokes old object URLs and hides assets from the previous material', async () => {
    await seedAudioAsset(harness.adapter, 'audio-a', MATERIAL_A);
    const { result, rerender, setMaterialId } = setup();

    const url = await result.current.getAudioUrl('audio-a');
    expect(url).toBe('blob:lexideck-test-1');

    setMaterialId(MATERIAL_B);
    rerender();

    expect(result.current.materialId).toBe(MATERIAL_B);
    await waitFor(() => {
      expect(urls.revoked).toEqual(['blob:lexideck-test-1']);
    });
    expect(await result.current.getAudioUrl('audio-a')).toBeNull();
    expect(await result.current.getAudioMeta('audio-a')).toBeNull();
    // No new URL was created for the old material's asset.
    expect(urls.created).toHaveLength(1);
    // The asset stays in storage; it is only hidden from the new material.
    expect(await harness.adapter.getMediaAsset('audio-a')).toBeDefined();
  });

  it('tags uploads with the material that was active when the upload started', async () => {
    const { result, rerender, setMaterialId } = setup();
    const originalSave = harness.adapter.saveMediaAsset.bind(harness.adapter);
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const saveSpy = vi
      .spyOn(harness.adapter, 'saveMediaAsset')
      .mockImplementation(async (asset: MediaAsset) => {
        await gate;
        return originalSave(asset);
      });

    const pending = result.current.uploadAudio(audioFile('before-switch.mp3'));
    setMaterialId(MATERIAL_B);
    rerender();
    release();
    const assetId = await pending;

    expect(saveSpy).toHaveBeenCalledTimes(1);
    const stored = requireMediaAsset(await harness.adapter.getMediaAsset(assetId), 'asset');
    expect(stored.materialId).toBe(MATERIAL_A);

    // A later upload belongs to the new material.
    const nextId = await result.current.uploadAudio(audioFile('after-switch.mp3'));
    const nextAsset = requireMediaAsset(await harness.adapter.getMediaAsset(nextId), 'next');
    expect(nextAsset.materialId).toBe(MATERIAL_B);
  });

  it('discards an in-flight URL resolution from the previous material without leaking a URL', async () => {
    await seedAudioAsset(harness.adapter, 'audio-stale', MATERIAL_A);
    const { result, rerender, setMaterialId } = setup();
    const originalGet = harness.adapter.getMediaAsset.bind(harness.adapter);
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.spyOn(harness.adapter, 'getMediaAsset').mockImplementation(async (assetId: string) => {
      await gate;
      return originalGet(assetId);
    });

    const pending = result.current.getAudioUrl('audio-stale');
    setMaterialId(MATERIAL_B);
    rerender();
    release();

    await expect(pending).resolves.toBeNull();
    expect(urls.created).toEqual([]);
    expect(urls.revoked).toEqual([]);
  });

  it('resolves the new material assets normally after the switch', async () => {
    await seedAudioAsset(harness.adapter, 'audio-b', MATERIAL_B);
    const { result, rerender, setMaterialId } = setup();

    setMaterialId(MATERIAL_B);
    rerender();
    const url = await result.current.getAudioUrl('audio-b');
    expect(url).toBe('blob:lexideck-test-1');
    expect(urls.created).toEqual(['blob:lexideck-test-1']);
  });
});

describe('unmount cleanup', () => {
  it('revokes every live object URL on unmount', async () => {
    await seedAudioAsset(harness.adapter, 'audio-u1', MATERIAL_A);
    await seedAudioAsset(harness.adapter, 'audio-u2', MATERIAL_A);
    const { result, unmount } = setup();

    const first = await result.current.getAudioUrl('audio-u1');
    const second = await result.current.getAudioUrl('audio-u2');
    expect(urls.created).toHaveLength(2);

    unmount();

    expect([...urls.revoked].sort()).toEqual([first, second].sort());
    expect(urls.revoked).toHaveLength(2);
  });

  it('drops an in-flight resolution started before unmount', async () => {
    await seedAudioAsset(harness.adapter, 'audio-unmount', MATERIAL_A);
    const { result, unmount } = setup();
    const originalGet = harness.adapter.getMediaAsset.bind(harness.adapter);
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.spyOn(harness.adapter, 'getMediaAsset').mockImplementation(async (assetId: string) => {
      await gate;
      return originalGet(assetId);
    });

    const pending = result.current.getAudioUrl('audio-unmount');
    unmount();
    release();

    await expect(pending).resolves.toBeNull();
    expect(urls.created).toEqual([]);
  });
});

describe('revokeAll', () => {
  it('revokes all cached URLs and resolves them again on the next request', async () => {
    await seedAudioAsset(harness.adapter, 'audio-r1', MATERIAL_A);
    await seedAudioAsset(harness.adapter, 'audio-r2', MATERIAL_A);
    const { result } = setup();

    const firstUrl = await result.current.getAudioUrl('audio-r1');
    const secondUrl = await result.current.getAudioUrl('audio-r2');
    expect([firstUrl, secondUrl]).toEqual(['blob:lexideck-test-1', 'blob:lexideck-test-2']);

    act(() => {
      result.current.revokeAll();
    });
    expect([...urls.revoked].sort()).toEqual([firstUrl, secondUrl].sort());

    const again = await result.current.getAudioUrl('audio-r1');
    expect(again).not.toBe(firstUrl);
    expect(urls.created).toHaveLength(3);
    expect(urls.revoked).toHaveLength(2);
  });
});
