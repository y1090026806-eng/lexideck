/**
 * Presentational transport controls for the bound audio bar: play/pause
 * toggle, current time, seek slider, duration, rate cycle, optional remove
 * button and the slice/segment indicator.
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
    <>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button
          type="button"
          data-testid="audio-play-toggle"
          onClick={onTogglePlay}
          className="inline-flex items-center gap-1 rounded bg-indigo-600 px-2 py-1 text-white hover:bg-indigo-700"
        >
          {isPlaying ? (
            <Pause size={14} aria-hidden="true" />
          ) : (
            <Play size={14} aria-hidden="true" />
          )}
          <span>{isPlaying ? '暂停' : '播放'}</span>
        </button>
        <span data-testid="audio-current-time" className="tabular-nums text-slate-700">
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
          className="h-1 min-w-[8rem] flex-1"
        />
        <span data-testid="audio-duration" className="tabular-nums text-slate-700">
          {formatTime(duration)}
        </span>
        <button
          type="button"
          data-testid="audio-rate"
          onClick={onCycleRate}
          aria-label="播放速度"
          title="播放速度"
          className="rounded border border-slate-300 px-2 py-1 tabular-nums text-slate-700 hover:bg-slate-100"
        >
          {formatPlaybackRate(rate)}
        </button>
        {onRemove !== undefined && (
          <button
            type="button"
            data-testid="audio-remove-button"
            onClick={onRemove}
            className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-slate-700 hover:bg-rose-50 hover:text-rose-700"
          >
            <Trash2 size={14} aria-hidden="true" />
            移除音频
          </button>
        )}
      </div>
      <div
        data-testid="audio-slice-indicator"
        className="text-xs text-slate-500"
        aria-live="polite"
      >
        {sliceIndicatorText}
      </div>
    </>
  );
}
