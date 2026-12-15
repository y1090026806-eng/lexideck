/**
 * Page-scoped media asset library (Task 07.1).
 *
 * The provider is the only place that talks to `IStorageAdapter` for audio:
 * it validates + persists uploads into the `media_assets` table, resolves
 * cached `blob:` URLs for playback and revokes every object URL when an asset
 * is removed, the material changes or the provider unmounts.
 *
 * Audio bytes stay in IndexedDB (`MediaAsset.blob`); only the asset id is ever
 * persisted on `Material.audioAssetId` / listening blocks.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactElement,
  type ReactNode,
} from 'react';
import type { IStorageAdapter } from '../../core/storage/adapter';
import type { MediaAsset, MediaAssetMeta } from '../../core/schema/media';
import { mediaAssetToMeta } from '../../core/schema/media';
import { CURRENT_SCHEMA_VERSION } from '../../core/schema/common';
import type { MediaAssetContextValue } from './types';
import { generateMediaAssetId, resolveAudioMimeType, validateAudioFile } from './media-validation';

export interface MediaAssetProviderProps {
  storage: IStorageAdapter;
  materialId: string;
  children: ReactNode;
}

const MediaAssetContext = createContext<MediaAssetContextValue | null>(null);

function revokeObjectUrlSafe(url: string): void {
  if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') {
    return;
  }
  try {
    URL.revokeObjectURL(url);
  } catch {
    // Revoking is best-effort cleanup and must never break unmount/switch flows.
  }
}

export function MediaAssetProvider({
  storage,
  materialId,
  children,
}: MediaAssetProviderProps): ReactElement {
  // Latest material id for async guards; updated on render so effects that run
  // after a material switch already see the new owner.
  const materialIdRef = useRef(materialId);
  materialIdRef.current = materialId;

  /** Live object URLs keyed by asset id (revoked on remove/switch/unmount). */
  const urlsRef = useRef<Map<string, string>>(new Map());
  /** Resolved URL promises keyed by asset id (dedupes concurrent requests). */
  const cacheRef = useRef<Map<string, Promise<string | null>>>(new Map());
  /** Per-asset tokens so `removeAudio` can invalidate in-flight resolutions. */
  const assetTokensRef = useRef<Map<string, number>>(new Map());
  /** Global generation bumped whenever every cached URL is revoked. */
  const generationRef = useRef(0);

  const revokeAllInternal = useCallback((): void => {
    for (const url of urlsRef.current.values()) {
      revokeObjectUrlSafe(url);
    }
    urlsRef.current.clear();
    cacheRef.current.clear();
    generationRef.current += 1;
  }, []);

  // Revoke everything on material switch and on unmount. Child effects clean
  // up before parent effects, so a child re-requesting the new material's URL
  // runs after this cleanup and never receives a revoked URL.
  useEffect(() => {
    return () => {
      revokeAllInternal();
    };
  }, [materialId, revokeAllInternal]);

  const uploadAudio = useCallback(
    async (file: File): Promise<string> => {
      const validation = validateAudioFile(file);
      if (!validation.ok) {
        throw new Error(validation.message);
      }
      const ownerMaterialId = materialIdRef.current;
      const asset: MediaAsset = {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        id: generateMediaAssetId(),
        materialId: ownerMaterialId,
        fileName: file.name,
        mimeType: resolveAudioMimeType(file),
        size: file.size,
        createdAt: Date.now(),
        blob: file,
      };
      await storage.saveMediaAsset(asset);
      return asset.id;
    },
    [storage],
  );

  const getAudioUrl = useCallback(
    async (assetId: string): Promise<string | null> => {
      if (assetId === '') {
        return null;
      }
      if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
        throw new Error('当前环境不支持 URL.createObjectURL，无法生成音频播放地址');
      }
      const cached = cacheRef.current.get(assetId);
      if (cached !== undefined) {
        return cached;
      }
      const requestGeneration = generationRef.current;
      const requestMaterialId = materialIdRef.current;
      const requestToken = assetTokensRef.current.get(assetId) ?? 0;

      const isStale = (): boolean =>
        materialIdRef.current !== requestMaterialId ||
        generationRef.current !== requestGeneration ||
        (assetTokensRef.current.get(assetId) ?? 0) !== requestToken;

      const resolve = async (): Promise<string | null> => {
        const asset = await storage.getMediaAsset(assetId);
        if (isStale() || asset === undefined || asset.materialId !== requestMaterialId) {
          return null;
        }
        const alreadyCreated = urlsRef.current.get(assetId);
        if (alreadyCreated !== undefined) {
          return alreadyCreated;
        }
        let url: string;
        try {
          url = URL.createObjectURL(asset.blob);
        } catch {
          throw new Error('无法生成音频播放地址，请检查浏览器是否支持本地音频播放');
        }
        // The material may have switched or the asset been removed while the
        // URL was being created: never leak an object URL, return null instead.
        if (isStale()) {
          revokeObjectUrlSafe(url);
          return null;
        }
        urlsRef.current.set(assetId, url);
        return url;
      };

      let tracked: Promise<string | null> | null = null;
      tracked = resolve().catch((error: unknown) => {
        // Do not cache failures: a later retry must be able to resolve again.
        if (tracked !== null && cacheRef.current.get(assetId) === tracked) {
          cacheRef.current.delete(assetId);
        }
        throw error;
      });
      cacheRef.current.set(assetId, tracked);
      return tracked;
    },
    [storage],
  );

  const getAudioMeta = useCallback(
    async (assetId: string): Promise<MediaAssetMeta | null> => {
      if (assetId === '') {
        return null;
      }
      const asset = await storage.getMediaAsset(assetId);
      if (asset === undefined || asset.materialId !== materialIdRef.current) {
        return null;
      }
      return mediaAssetToMeta(asset);
    },
    [storage],
  );

  const removeAudio = useCallback(
    async (assetId: string): Promise<void> => {
      if (assetId === '') {
        return;
      }
      const ownerMaterialId = materialIdRef.current;
      // Invalidate before any await so in-flight resolutions return null.
      assetTokensRef.current.set(assetId, (assetTokensRef.current.get(assetId) ?? 0) + 1);
      cacheRef.current.delete(assetId);
      const cachedUrl = urlsRef.current.get(assetId);
      if (cachedUrl !== undefined) {
        urlsRef.current.delete(assetId);
        revokeObjectUrlSafe(cachedUrl);
      }
      const asset = await storage.getMediaAsset(assetId);
      if (asset === undefined || asset.materialId !== ownerMaterialId) {
        return;
      }
      await storage.deleteMediaAsset(assetId);
    },
    [storage],
  );

  const value = useMemo<MediaAssetContextValue>(
    () => ({
      materialId,
      uploadAudio,
      getAudioUrl,
      getAudioMeta,
      removeAudio,
      revokeAll: revokeAllInternal,
    }),
    [materialId, uploadAudio, getAudioUrl, getAudioMeta, removeAudio, revokeAllInternal],
  );

  return <MediaAssetContext.Provider value={value}>{children}</MediaAssetContext.Provider>;
}

/**
 * Access the page's media asset library. Throws a readable error when used
 * outside `MediaAssetProvider`; consumers that may render without a provider
 * (e.g. the quick-edit strip) catch that error and degrade honestly.
 */
export function useMediaAsset(): MediaAssetContextValue {
  const context = useContext(MediaAssetContext);
  if (context === null) {
    throw new Error(
      'useMediaAsset 必须在 <MediaAssetProvider> 内使用：请先在页面外层挂载 MediaAssetProvider 并提供 storage 与 materialId',
    );
  }
  return context;
}
