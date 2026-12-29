/**
 * Playback state and transport logic for `AudioPlayerBar`.
 *
 * Kept in a hook so the bar component stays a thin view: this module owns the
 * media-element ref, current time / duration / rate / playing state, active
 * slice tracking and every imperative handle method (`play`, `pause`, `seek`,
 * `playSlice`, `getCurrentTime`). All media-element calls go through the
 * jsdom-safe wrappers in `media-element.ts`.
 */
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type RefObject } from 'react';
import {
  AUDIO_NOT_READY_MESSAGE,
  safePauseAudio,
  safePlayAudio,
  safeSetAudioTime,
  safeSetPlaybackRate,
} from './media-element';
import {
  DEFAULT_PLAYBACK_RATE,
  clampSeekTime,
  nextPlaybackRate,
  normalizeDuration,
  resolveSliceEndAction,
  shouldCancelSliceForSeek,
  validateSliceBounds,
} from './slice-controller';
import { buildSliceIndicatorText } from './audio-player-view';
import type { AudioSliceRange, PlaybackRate } from './types';
import { useAudioAssetUrl } from './use-audio-asset-url';

export interface AudioPlayerOptions {
  assetId: string;
  getAudioUrl: (assetId: string) => Promise<string | null>;
  activeSegmentLabel?: string;
  onTimeUpdate?: (currentSec: number) => void;
  onSliceEnd?: () => void;
}

export interface AudioPlayerModel {
  audioRef: RefObject<HTMLAudioElement>;
  audioUrl: string | null;
  assetError: string | null;
  runtimeError: string | null;
  isUnbound: boolean;
  isPlaying: boolean;
  currentSec: number;
  duration: number;
  rate: PlaybackRate;
  sliceIndicatorText: string;
  clearRuntimeError: () => void;
  togglePlay: () => void;
  cycleRate: () => void;
  handleSeekChange: (event: ChangeEvent<HTMLInputElement>) => void;
  handleLoadedMetadata: () => void;
  handleTimeUpdate: () => void;
  handleEnded: () => void;
  handlePlayEvent: () => void;
  handlePauseEvent: () => void;
  play: () => void;
  pause: () => void;
  playSlice: (startSec: number, endSec: number, label?: string) => void;
  seek: (sec: number) => void;
  getCurrentTime: () => number;
}

export function useAudioPlayer(options: AudioPlayerOptions): AudioPlayerModel {
  const { assetId, getAudioUrl, activeSegmentLabel, onTimeUpdate, onSliceEnd } = options;
  const { url: audioUrl, error: assetError } = useAudioAssetUrl(assetId, getAudioUrl);

  const audioRef = useRef<HTMLAudioElement>(null);
  const activeSliceRef = useRef<AudioSliceRange | null>(null);
  const currentSecRef = useRef(0);
  const durationRef = useRef(0);
  const isPlayingRef = useRef(false);
  const onTimeUpdateRef = useRef(onTimeUpdate);
  onTimeUpdateRef.current = onTimeUpdate;
  const onSliceEndRef = useRef(onSliceEnd);
  onSliceEndRef.current = onSliceEnd;

  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [currentSec, setCurrentSec] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState<PlaybackRate>(DEFAULT_PLAYBACK_RATE);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeSlice, setActiveSlice] = useState<AudioSliceRange | null>(null);

  const setPlaying = useCallback((next: boolean): void => {
    isPlayingRef.current = next;
    setIsPlaying(next);
  }, []);

  const applyTime = useCallback((sec: number): void => {
    currentSecRef.current = sec;
    setCurrentSec(sec);
  }, []);

  const clearSlice = useCallback((): void => {
    activeSliceRef.current = null;
    setActiveSlice(null);
  }, []);

  const seekInternal = useCallback(
    (sec: number): number => {
      const target = clampSeekTime(sec, durationRef.current);
      safeSetAudioTime(audioRef.current, target);
      applyTime(target);
      return target;
    },
    [applyTime],
  );

  const seek = useCallback(
    (sec: number): void => {
      seekInternal(sec);
    },
    [seekInternal],
  );

  // Playback state belongs to one bound asset: reset it whenever the binding
  // changes (the URL-resolution effect clears its own error separately).
  useEffect(() => {
    activeSliceRef.current = null;
    currentSecRef.current = 0;
    durationRef.current = 0;
    isPlayingRef.current = false;
    setActiveSlice(null);
    setCurrentSec(0);
    setDuration(0);
    setRuntimeError(null);
    setIsPlaying(false);
  }, [assetId]);

  // The rate label may change before/after the audio element mounts, so apply
  // the selected rate whenever either changes.
  useEffect(() => {
    safeSetPlaybackRate(audioRef.current, rate);
  }, [rate, audioUrl]);

  const handlePlayError = useCallback(
    (message: string): void => {
      setPlaying(false);
      setRuntimeError(message);
    },
    [setPlaying],
  );

  const startPlayback = useCallback((): boolean => {
    const started = safePlayAudio(audioRef.current, handlePlayError);
    if (started) {
      setPlaying(true);
    }
    return started;
  }, [handlePlayError, setPlaying]);

  const play = useCallback((): void => {
    setRuntimeError(null);
    startPlayback();
  }, [startPlayback]);

  const pause = useCallback((): void => {
    safePauseAudio(audioRef.current);
    setPlaying(false);
  }, [setPlaying]);

  const togglePlay = useCallback((): void => {
    if (isPlayingRef.current) {
      safePauseAudio(audioRef.current);
      setPlaying(false);
      return;
    }
    setRuntimeError(null);
    startPlayback();
  }, [setPlaying, startPlayback]);

  const playSlice = useCallback(
    (startSec: number, endSec: number, label?: string): void => {
      const validation = validateSliceBounds(startSec, endSec);
      if (!validation.ok) {
        setRuntimeError(validation.message);
        return;
      }
      if (audioRef.current === null) {
        handlePlayError(AUDIO_NOT_READY_MESSAGE);
        return;
      }
      setRuntimeError(null);
      const slice: AudioSliceRange = { startSec: validation.startSec, endSec: validation.endSec };
      if (label !== undefined && label !== '') {
        slice.label = label;
      }
      activeSliceRef.current = slice;
      setActiveSlice(slice);
      seekInternal(validation.startSec);
      startPlayback();
    },
    [handlePlayError, seekInternal, startPlayback],
  );

  const getCurrentTime = useCallback((): number => {
    const audio = audioRef.current;
    if (audio !== null && Number.isFinite(audio.currentTime)) {
      return audio.currentTime;
    }
    return currentSecRef.current;
  }, []);
  const clearRuntimeError = useCallback((): void => {
    setRuntimeError(null);
  }, []);
  const cycleRate = useCallback((): void => {
    setRate((previous) => nextPlaybackRate(previous));
  }, []);

  const handleSeekChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>): void => {
      const next = Number(event.target.value);
      if (!Number.isFinite(next)) return;
      const slice = activeSliceRef.current;
      if (slice !== null && shouldCancelSliceForSeek(slice, next)) clearSlice();
      const target = seekInternal(next);
      onTimeUpdateRef.current?.(target);
    },
    [clearSlice, seekInternal],
  );

  const handleLoadedMetadata = useCallback((): void => {
    const next = normalizeDuration(audioRef.current?.duration ?? 0);
    durationRef.current = next;
    setDuration(next);
  }, []);

  const handleTimeUpdate = useCallback((): void => {
    const audio = audioRef.current;
    if (audio === null) {
      return;
    }
    const raw = audio.currentTime;
    const time = Number.isFinite(raw) ? raw : 0;
    const slice = activeSliceRef.current;
    if (slice !== null) {
      const action = resolveSliceEndAction(time, slice);
      if (action.pause && action.resetTo !== null) {
        safePauseAudio(audio);
        seekInternal(action.resetTo);
        setPlaying(false);
        clearSlice();
        onTimeUpdateRef.current?.(action.resetTo);
        onSliceEndRef.current?.();
        return;
      }
    }
    applyTime(time);
    onTimeUpdateRef.current?.(time);
  }, [applyTime, clearSlice, seekInternal, setPlaying]);

  const handleEnded = useCallback((): void => {
    const audio = audioRef.current;
    setPlaying(false);
    const slice = activeSliceRef.current;
    if (slice !== null) {
      // The track ended before the slice boundary: treat it as a finished slice.
      safePauseAudio(audio);
      seekInternal(slice.startSec);
      clearSlice();
      onTimeUpdateRef.current?.(slice.startSec);
      onSliceEndRef.current?.();
      return;
    }
    const end = normalizeDuration(audio?.duration ?? 0) || durationRef.current;
    const finalTime = end > 0 ? end : currentSecRef.current;
    applyTime(finalTime);
    onTimeUpdateRef.current?.(finalTime);
  }, [applyTime, clearSlice, seekInternal, setPlaying]);

  const handlePlayEvent = useCallback((): void => {
    setPlaying(true);
  }, [setPlaying]);

  const handlePauseEvent = useCallback((): void => {
    setPlaying(false);
  }, [setPlaying]);

  return {
    audioRef,
    audioUrl,
    assetError,
    runtimeError,
    isUnbound: assetId === '',
    isPlaying,
    currentSec,
    duration,
    rate,
    sliceIndicatorText: buildSliceIndicatorText(activeSlice, activeSegmentLabel),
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
  };
}
