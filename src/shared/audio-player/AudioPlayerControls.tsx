/**
 * Compact single-row transport controls for the bound audio bar: play/pause
 * pill, current time, slim seek slider, duration, inline slice indicator,
 * rate toggle and optional remove button.
 */
import type { ChangeEvent, ReactElement } from 'react';
import { Pause, Play, Trash2 } from 'lucide-react';
import { clampSeekTime, formatPlaybackRate, formatTime } from './slice-controller';
import type { PlaybackRate } from './types';

export interface AudioPlayerControlsProps {
  isPlaying: boolean;
  currentSec: number;
  duration: number;
  rate: PlaybackRate;
  sliceIndicatorText: string;
  onTogglePlay: () => void;
  onSeekChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onCycleRate: () => void;
  onRemove?: () => void;
}

export function AudioPlayerControls({
  isPlaying,
  currentSec,
  duration,
  rate,
  sliceIndicatorText,
  onTogglePlay,
  onSeekChange,
  onCycleRate,
  onRemove,
}: AudioPlayerControlsProps): ReactElement {
  const seekMax = duration > 0 ? duration : 0;
  const seekValue = clampSeekTime(currentSec, duration);

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <button
        type="button"
        data-testid="audio-play-toggle"
        onClick={onTogglePlay}
        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-sky-600 px-2.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-sky-700"
      >
        {isPlaying ? (
          <Pause size={12} aria-hidden="true" />
        ) : (
          <Play size={12} aria-hidden="true" />
        )}
        <span>{isPlaying ? '暂停' : '播放'}</span>
      </button>
      <span data-testid="audio-current-time" className="shrink-0 tabular-nums text-slate-600">
        {formatTime(currentSec)}
      </span>
      <input
        data-testid="audio-seek"
        type="range"
        min={0}
        max={seekMax}
        step={0.1}
        value={seekValue}
        onChange={onSeekChange}
        aria-label="播放进度"
        className="h-1.5 min-w-[6rem] flex-1 cursor-pointer accent-sky-600"
      />
      <span data-testid="audio-duration" className="shrink-0 tabular-nums text-slate-500">
        {formatTime(duration)}
      </span>
      <span
        data-testid="audio-slice-indicator"
        title={sliceIndicatorText}
        aria-live="polite"
        className="max-w-[13rem] shrink-0 truncate rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
      >
        {sliceIndicatorText}
      </span>
      <button
        type="button"
        data-testid="audio-rate"
        onClick={onCycleRate}
        aria-label="播放速度"
        title="播放速度"
        className="h-6 shrink-0 rounded border border-slate-200 bg-white px-1.5 text-xs font-medium tabular-nums text-slate-700 hover:bg-slate-50"
      >
        {formatPlaybackRate(rate)}
      </button>
      {onRemove !== undefined && (
        <button
          type="button"
          data-testid="audio-remove-button"
          onClick={onRemove}
          className="inline-flex h-6 shrink-0 items-center gap-1 rounded border border-slate-200 bg-white px-2 text-xs text-slate-600 hover:bg-rose-50 hover:text-rose-700"
        >
          <Trash2 size={12} aria-hidden="true" />
          移除音频
        </button>
      )}
    </div>
  );
}
