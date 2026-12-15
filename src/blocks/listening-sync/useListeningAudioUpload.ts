import { useCallback, useState } from 'react';
import { useMediaAsset } from '../../shared/audio-player';
import type { MediaAssetContextValue } from '../../shared/audio-player';
import type { ListeningSyncBlock } from './types';

const NO_MEDIA_LIBRARY_MESSAGE = '当前页面未提供音频素材库，无法上传音频';
const UNSUPPORTED_BINDING_MESSAGE = '当前讲评台不支持保存音频绑定，无法上传音频';

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim() !== '') return error.message;
  return fallback;
}

export interface ListeningAudioUploadController {
  /** True while an upload / binding save / removal is in flight. */
  uploadBusy: boolean;
  /** Last upload / removal failure; rendered by the audio bar's `audio-error`. */
  uploadError: string | null;
  upload: (file: File) => Promise<void>;
  removeAudio: () => Promise<void>;
}

/**
 * Media assets are optional at the hook level: `useMediaAsset` throws outside
 * a `MediaAssetProvider`, so the provider lookup is guarded and turned into a
 * visible error instead of crashing the teach view.
 */
function useOptionalMediaAsset(): MediaAssetContextValue | null {
  try {
    return useMediaAsset();
  } catch {
    return null;
  }
}

/**
 * Upload / replace / remove the block's audio asset in prep mode.
 *
 * Ordering matters for data safety: the new asset is uploaded first, then the
 * block binding is persisted through `onUpdateBlock`, and only after that
 * succeeds is the previous asset removed. If persisting the binding fails the
 * freshly uploaded asset is cleaned up best-effort.
 */
export function useListeningAudioUpload(
  block: ListeningSyncBlock,
  onUpdateBlock?: (next: ListeningSyncBlock) => void | Promise<void>,
): ListeningAudioUploadController {
  const media = useOptionalMediaAsset();
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const upload = useCallback(
    async (file: File): Promise<void> => {
      if (uploadBusy) return;
      setUploadError(null);
      if (media === null) {
        setUploadError(NO_MEDIA_LIBRARY_MESSAGE);
        return;
      }
      if (onUpdateBlock === undefined) {
        setUploadError(UNSUPPORTED_BINDING_MESSAGE);
        return;
      }
      setUploadBusy(true);
      const previousId = block.audioAssetId;
      try {
        const newId = await media.uploadAudio(file);
        try {
          await onUpdateBlock({ ...block, audioAssetId: newId });
        } catch (error) {
          // Binding was not saved: do not leave the orphaned upload behind.
          await media.removeAudio(newId).catch(() => undefined);
          throw error;
        }
        // Binding is durable now; the old asset can be released.
        if (previousId !== undefined && previousId !== '' && previousId !== newId) {
          await media.removeAudio(previousId).catch(() => undefined);
        }
      } catch (error) {
        setUploadError(errorMessage(error, '音频上传失败，请重试'));
      } finally {
        setUploadBusy(false);
      }
    },
    [block, media, onUpdateBlock, uploadBusy],
  );

  const removeAudio = useCallback(async (): Promise<void> => {
    if (uploadBusy) return;
    setUploadError(null);
    const previousId = block.audioAssetId;
    if (previousId === undefined || previousId === '') return;
    if (media === null) {
      setUploadError(NO_MEDIA_LIBRARY_MESSAGE);
      return;
    }
    if (onUpdateBlock === undefined) {
      setUploadError(UNSUPPORTED_BINDING_MESSAGE);
      return;
    }
    setUploadBusy(true);
    try {
      await onUpdateBlock({ ...block, audioAssetId: undefined });
    } catch (error) {
      setUploadError(errorMessage(error, '移除音频失败，请重试'));
      setUploadBusy(false);
      return;
    }
    // Binding is gone; dropping the media row afterwards is best-effort.
    await media.removeAudio(previousId).catch(() => undefined);
    setUploadBusy(false);
  }, [block, media, onUpdateBlock, uploadBusy]);

  return { uploadBusy, uploadError, upload, removeAudio };
}
