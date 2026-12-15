import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { useMediaAsset } from '../../shared/audio-player';
import type { ListeningSyncBlock } from './types';

/**
 * Audio binding strip of the listening QuickEdit form: shows the bound asset's
 * file name and uploads/replaces it through the shared audio library.
 *
 * `useMediaAsset()` throws outside a `MediaAssetProvider`, but the generic
 * block editor host (e.g. the ingest workbench) does not necessarily mount the
 * audio provider. The hook is still called unconditionally; when no provider is
 * present the strip degrades to an honest "audio library not available" hint
 * and never crashes the whole edit form.
 *
 * Replacing an asset only rebinds `audioAssetId`; the previously bound
 * `media_assets` row is intentionally left in place. Quick edit is a draft:
 * deleting the old asset immediately would destroy the saved lesson's audio if
 * the teacher cancels the edit (orphan cleanup belongs to a later task).
 */
export interface EditAudioBindingProps {
  block: ListeningSyncBlock;
  onChange: (next: ListeningSyncBlock) => void;
}

type MediaContext = ReturnType<typeof useMediaAsset>;

function useOptionalMedia(): MediaContext | null {
  try {
    return useMediaAsset();
  } catch {
    return null;
  }
}

interface ResolvedAsset {
  assetId: string;
  fileName: string | null;
}

export function EditAudioBinding({ block, onChange }: EditAudioBindingProps): ReactNode {
  const media = useOptionalMedia();
  const assetId = block.audioAssetId;
  const [resolved, setResolved] = useState<ResolvedAsset | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const latestBlockRef = useRef(block);
  latestBlockRef.current = block;
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (media === null || assetId === undefined || assetId === '') return;
    let cancelled = false;
    void media.getAudioMeta(assetId).then(
      (meta) => {
        if (cancelled) return;
        setResolved({ assetId, fileName: meta === null ? null : meta.fileName });
      },
      () => {
        if (!cancelled) setResolved({ assetId, fileName: null });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [media, assetId]);

  const bound = assetId !== undefined && assetId !== '';
  let displayName: string;
  if (media === null) {
    displayName = bound ? '已绑定音频（当前页面未接入音频库）' : '未绑定音频';
  } else if (!bound) {
    displayName = '未绑定音频';
  } else if (resolved === null || resolved.assetId !== assetId) {
    displayName = '读取音频信息…';
  } else {
    displayName = resolved.fileName ?? `音频文件缺失（${assetId}）`;
  }

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    // Reset so picking the same file again still fires `change`.
    event.target.value = '';
    if (file === undefined || media === null) return;
    setBusy(true);
    setError(null);
    try {
      const nextAssetId = await media.uploadAudio(file);
      if (!mountedRef.current) return;
      onChange({ ...latestBlockRef.current, audioAssetId: nextAssetId });
    } catch (uploadError) {
      if (!mountedRef.current) return;
      setError(
        uploadError instanceof Error && uploadError.message !== ''
          ? uploadError.message
          : '音频上传失败，请重试。',
      );
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  };

  return (
    <div data-testid="listening-edit-audio" className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-500">听力音频</span>
        <span
          data-testid="listening-edit-audio-name"
          className="min-w-0 flex-1 truncate text-sm text-slate-800"
          title={displayName}
        >
          {displayName}
        </span>
        <input
          ref={inputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.webm"
          data-testid="listening-edit-upload-input"
          aria-label="上传听力音频文件"
          className="sr-only"
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            void handleFileChange(event);
          }}
        />
        <button
          type="button"
          data-testid="listening-edit-upload-button"
          disabled={media === null || busy}
          onClick={() => inputRef.current?.click()}
          className="rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {busy ? '上传中…' : bound ? '替换音频' : '上传音频'}
        </button>
      </div>
      {media === null ? (
        <p data-testid="listening-edit-audio-hint" className="mt-1.5 text-[11px] leading-4 text-slate-500">
          当前页面未接入音频库，无法上传或替换音频；请在讲评台或导入台的音频上下文中编辑音频绑定。
        </p>
      ) : null}
      {error !== null ? (
        <p
          data-testid="listening-edit-audio-error"
          role="alert"
          className="mt-1.5 rounded-md bg-rose-50 px-2 py-1 text-xs leading-5 text-rose-700"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
