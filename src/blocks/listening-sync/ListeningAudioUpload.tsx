import { useRef } from 'react';
import type { ChangeEvent, ReactNode } from 'react';

export interface ListeningAudioUploadProps {
  /** Whether the block is currently bound to an audio asset. */
  hasAudio: boolean;
  uploadBusy: boolean;
  /** Called with the chosen local audio file; errors surface through the audio bar. */
  onUpload: (file: File) => void | Promise<void>;
}

/**
 * Prep-mode "边听边标界" audio strip. It reuses the same upload controller as
 * the player bar's unbound panel, so the block binding follows the exact same
 * upload → persist → clean-up-old-asset path. Errors are shown once, in the
 * audio bar's `audio-error` region.
 */
export function ListeningAudioUpload({
  hasAudio,
  uploadBusy,
  onUpload,
}: ListeningAudioUploadProps): ReactNode {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    // Allow picking the same file again after a failed attempt.
    event.target.value = '';
    if (file !== undefined) void onUpload(file);
  };

  return (
    <div
      data-testid="listening-audio-upload"
      className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-3 py-2 text-xs text-slate-600"
    >
      <span className="font-semibold text-slate-700">备课音频</span>
      <span>
        {hasAudio ? '已绑定音频，可重新上传替换' : '尚未绑定音频，请上传本地 MP3/WAV'}
      </span>
      <button
        type="button"
        data-testid="listening-audio-upload-button"
        disabled={uploadBusy}
        onClick={() => inputRef.current?.click()}
        className="rounded-md border border-indigo-300 bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-800 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {uploadBusy ? '上传中…' : hasAudio ? '更换音频' : '上传音频'}
      </button>
      <input
        ref={inputRef}
        data-testid="listening-audio-upload-input"
        type="file"
        accept="audio/*"
        aria-label="选择题块音频文件"
        className="sr-only"
        disabled={uploadBusy}
        onChange={handleChange}
      />
    </div>
  );
}
