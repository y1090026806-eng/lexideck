/**
 * Classroom audio bar for listening practice (Task 07.1).
 *
 * Two honest states:
 * - unbound (`audioAssetId` empty): explains that no audio is bound and, when
 *   `onUpload` is provided, offers a local file picker;
 * - bound: resolves the asset's cached object URL through `useMediaAsset()`,
 *   renders a native `<audio>` element and exposes play/pause, seek, playback
 *   rate cycling and slice playback (auto pause + rewind at the slice end).
 *
 * Transport logic lives in `useAudioPlayer`; all media-element calls are
 * jsdom-safe. No network requests, no fake progress: times come from the
 * media element itself.
 */
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useState,
  type ReactElement,
} from 'react';
import { AudioPlayerControls } from './AudioPlayerControls';
import { AudioUnboundPanel } from './AudioUnboundPanel';
import { useAudioPlayer } from './use-audio-player';
import type { AudioPlayerBarProps, AudioPlayerHandle } from './types';
import { useMediaAsset } from './MediaAssetProvider';

export const AudioPlayerBar = forwardRef<AudioPlayerHandle, AudioPlayerBarProps>(
  function AudioPlayerBar(
    {
      audioAssetId,
      activeSegmentLabel,
      onUpload,
      uploadBusy = false,
      uploadError = null,
      onTimeUpdate,
      onSliceEnd,
      onRemove,
      className,
    },
    ref,
  ): ReactElement {
    const { getAudioUrl } = useMediaAsset();
    const assetId = audioAssetId ?? '';
    const player = useAudioPlayer({
      assetId,
      getAudioUrl,
      activeSegmentLabel,
      onTimeUpdate,
      onSliceEnd,
    });
    const {
      audioRef,
      audioUrl,
      assetError,
      runtimeError,
      isUnbound,
      isPlaying,
      currentSec,
      duration,
      rate,
      sliceIndicatorText,
      clearRuntimeError,
      togglePlay,
      cycleRate,
      handleSeekChange,
      handleLoadedMetadata,
      handleTimeUpdate,
      handleEnded,
      handlePlayEvent,
      handlePauseEvent,
      play,
      pause,
      playSlice,
      seek,
      getCurrentTime,
    } = player;

    const [uploadFailure, setUploadFailure] = useState<string | null>(null);

    // A failed upload from a previous binding must not leak into the new one.
    useEffect(() => {
      setUploadFailure(null);
    }, [assetId]);

    useImperativeHandle(
      ref,
      () => ({ playSlice, play, pause, seek, getCurrentTime }),
      [playSlice, play, pause, seek, getCurrentTime],
    );

    const handleUploadAttempt = useCallback((): void => {
      setUploadFailure(null);
      clearRuntimeError();
    }, [clearRuntimeError]);

    const handleUploadFailure = useCallback((message: string): void => {
      setUploadFailure(message);
    }, []);

    const displayError = assetError ?? runtimeError ?? uploadFailure ?? uploadError;
    const rootClassName = [
      'flex flex-col gap-1.5',
      className ?? 'rounded-lg border border-slate-200 bg-white px-2.5 py-1.5',
    ]
      .filter((part): part is string => part !== undefined && part !== '')
      .join(' ');

    return (
      <div
        data-testid="audio-player"
        role="group"
        aria-label="音频播放器"
        className={rootClassName}
      >
        {displayError !== null && (
          <div
            data-testid="audio-error"
            role="alert"
            className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-sm text-rose-700"
          >
            {displayError}
          </div>
        )}

        {isUnbound ? (
          <AudioUnboundPanel
            onUpload={onUpload}
            uploadBusy={uploadBusy}
            onAttempt={handleUploadAttempt}
            onFailure={handleUploadFailure}
          />
        ) : (
          <>
            {audioUrl !== null && (
              <audio
                data-testid="audio-element"
                ref={audioRef}
                src={audioUrl}
                preload="metadata"
                className="hidden"
                onLoadedMetadata={handleLoadedMetadata}
                onDurationChange={handleLoadedMetadata}
                onTimeUpdate={handleTimeUpdate}
                onEnded={handleEnded}
                onPlay={handlePlayEvent}
                onPause={handlePauseEvent}
              />
            )}
            <AudioPlayerControls
              isPlaying={isPlaying}
              currentSec={currentSec}
              duration={duration}
              rate={rate}
              sliceIndicatorText={sliceIndicatorText}
              onTogglePlay={togglePlay}
              onSeekChange={handleSeekChange}
              onCycleRate={cycleRate}
              onRemove={onRemove}
            />
          </>
        )}
      </div>
    );
  },
);
