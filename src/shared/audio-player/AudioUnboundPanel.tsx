/**
 * Honest unbound state for the audio bar: explains that no audio is bound and,
 * when an upload handler is provided, offers a local file picker.
 *
 * The file is handed straight to `onUpload(file)` (the parent calls the
 * provider's `uploadAudio`); failures are reported upward so the bar can show
 * them in its single `audio-error` slot.
 */
import { useCallback, useRef, type ChangeEvent, type ReactElement } from 'react';
import { Upload } from 'lucide-react';
import { describeUploadError } from './audio-player-view';

export interface AudioUnboundPanelProps {
  onUpload?: (file: File) => void | Promise<void>;
  uploadBusy: boolean;
  /** Called when a file is picked, before `onUpload` runs (clears old errors). */
  onAttempt: () => void;
  /** Called with a readable message when `onUpload` rejects. */
  onFailure: (message: string) => void;
}

export function AudioUnboundPanel({
  onUpload,
  uploadBusy,
  onAttempt,
  onFailure,
}: AudioUnboundPanelProps): ReactElement {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const openFilePicker = useCallback((): void => {
    inputRef.current?.click();
  }, []);

  const handleFileChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>): void => {
      const file = event.target.files?.[0];
      // Reset so re-picking the same file after a failure still fires `change`.
      event.target.value = '';
      if (file === undefined || onUpload === undefined) {
        return;
      }
      onAttempt();
      void (async () => {
        try {
          await onUpload(file);
        } catch (error) {
          onFailure(describeUploadError(error));
        }
      })();
    },
    [onUpload, onAttempt, onFailure],
  );

  return (
    <div
      data-testid="audio-unbound"
      className="flex flex-wrap items-center gap-2 text-xs text-slate-500"
    >
      <p className="m-0">未绑定听力音频（可点击上传本地 MP3/WAV）</p>
      {onUpload !== undefined && (
        <>
          <button
            type="button"
            data-testid="audio-upload-button"
            onClick={openFilePicker}
            disabled={uploadBusy}
            className="inline-flex h-6 items-center gap-1 rounded border border-slate-300 bg-white px-2 text-xs text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <Upload size={12} aria-hidden="true" />
            {uploadBusy ? '上传中…' : '上传本地音频'}
          </button>
          <input
            ref={inputRef}
            data-testid="audio-upload-input"
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={handleFileChange}
            disabled={uploadBusy}
          />
        </>
      )}
    </div>
  );
}
