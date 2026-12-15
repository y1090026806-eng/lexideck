/**
 * jsdom-safe wrappers around the handful of `HTMLMediaElement` controls the
 * classroom audio bar needs.
 *
 * jsdom implements `play()`/`pause()` as logged "not implemented" no-ops (and
 * real browsers may throw synchronously or reject the returned promise because
 * of autoplay policies), so the UI must treat every call as best-effort and
 * surface a readable error instead of crashing the lesson.
 */

/** Error shown when playback is requested before the audio element is ready. */
export const AUDIO_NOT_READY_MESSAGE = '音频尚未加载完成，请稍后再试';

const DEFAULT_PLAY_ERROR = '音频播放失败，请检查浏览器音频权限后重试';

/** Turns a rejected `play()` reason into a concise, user-facing Chinese message. */
export function describePlayError(error: unknown): string {
  if (error instanceof Error && error.message.trim() !== '') {
    return `音频播放失败：${error.message.trim()}`;
  }
  return DEFAULT_PLAY_ERROR;
}

/**
 * Starts playback without ever throwing.
 * Returns `true` when `play()` was invoked; a synchronous throw or a rejected
 * promise is routed to `onError` so the caller can show `audio-error`.
 */
export function safePlayAudio(
  audio: HTMLAudioElement | null,
  onError: (message: string) => void,
): boolean {
  if (audio === null) {
    onError(AUDIO_NOT_READY_MESSAGE);
    return false;
  }
  try {
    const result: unknown = audio.play();
    if (result !== null && typeof result === 'object' && 'then' in result) {
      const thenable = result as PromiseLike<unknown>;
      Promise.resolve(thenable).catch((error: unknown) => {
        onError(describePlayError(error));
      });
    }
    return true;
  } catch (error) {
    onError(describePlayError(error));
    return false;
  }
}

/** Pauses playback without ever throwing (jsdom "not implemented" is harmless). */
export function safePauseAudio(audio: HTMLAudioElement | null): void {
  if (audio === null) {
    return;
  }
  try {
    audio.pause();
  } catch {
    // Pausing is best-effort; a detached/unseekable element must not break UI.
  }
}

/** Sets `currentTime` without ever throwing. */
export function safeSetAudioTime(audio: HTMLAudioElement | null, sec: number): void {
  if (audio === null) {
    return;
  }
  try {
    audio.currentTime = sec;
  } catch {
    // Some media implementations reject seeks before metadata; UI state still
    // advances and the next playable seek will retry.
  }
}

/** Sets `playbackRate` without ever throwing. */
export function safeSetPlaybackRate(audio: HTMLAudioElement | null, rate: number): void {
  if (audio === null) {
    return;
  }
  try {
    audio.playbackRate = rate;
  } catch {
    // Unsupported rate on odd media elements: keep the label state only.
  }
}
