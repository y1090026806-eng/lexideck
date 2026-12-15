/**
 * Resolves an asset id to its cached object URL through `useMediaAsset()`'s
 * `getAudioUrl`, keeping the previous resolution from landing after a rebind.
 */
import { useEffect, useState } from 'react';
import { MISSING_ASSET_MESSAGE, describeLoadError } from './audio-player-view';

export interface AudioAssetUrlState {
  /** Cached `blob:` URL, or `null` while unbound/loading/missing. */
  url: string | null;
  /** User-facing resolution error (`null` when unbound, loading or ready). */
  error: string | null;
}

export function useAudioAssetUrl(
  assetId: string,
  getAudioUrl: (assetId: string) => Promise<string | null>,
): AudioAssetUrlState {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setUrl(null);
    setError(null);
    if (assetId === '') {
      return () => {
        cancelled = true;
      };
    }
    void (async () => {
      try {
        const resolved = await getAudioUrl(assetId);
        if (cancelled) {
          return;
        }
        if (resolved === null) {
          setError(MISSING_ASSET_MESSAGE);
          return;
        }
        setUrl(resolved);
      } catch (failure) {
        if (!cancelled) {
          setError(describeLoadError(failure));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [assetId, getAudioUrl]);

  return { url, error };
}
