/**
 * Web Speech API helpers for the word popover.
 *
 * Pure and SSR/jsdom safe: when `speechSynthesis` is missing or partial,
 * `speakWord` reports `false` instead of throwing, and the popover simply
 * disables its speak button. Speech is a progressive enhancement and must
 * never break the lookup UI.
 */

interface UtteranceLike {
  text: string;
  lang: string;
}

interface SpeechSynthLike {
  speak(utterance: unknown): void;
  cancel?(): void;
}

function getSynth(): SpeechSynthLike | null {
  if (typeof window === 'undefined') return null;
  const synth = window.speechSynthesis as SpeechSynthLike | undefined;
  if (!synth || typeof synth.speak !== 'function') return null;
  return synth;
}

/** True when the current environment exposes a usable `speechSynthesis.speak`. */
export function isSpeechSupported(): boolean {
  return getSynth() !== null;
}

/** Stop any speech in progress. Safe on unsupported environments and on unmount. */
export function cancelSpeech(): void {
  const synth = getSynth();
  if (synth === null || typeof synth.cancel !== 'function') return;
  try {
    synth.cancel();
  } catch {
    // Speech is optional; a failing cancel must never break the popover.
  }
}

/**
 * Speak `text` (usually the lookup surface form) and report whether the
 * utterance was handed to the browser. Cancels pending speech first so a
 * second click restarts instead of queueing; returns `false` without throwing
 * when speech is unsupported, `text` is blank, or the browser call fails.
 */
export function speakWord(text: string): boolean {
  const synth = getSynth();
  const word = text.trim();
  if (synth === null || word.length === 0) return false;
  try {
    if (typeof synth.cancel === 'function') synth.cancel();
    const UtteranceCtor = window.SpeechSynthesisUtterance;
    let utterance: SpeechSynthesisUtterance | UtteranceLike;
    if (typeof UtteranceCtor === 'function') {
      const instance = new UtteranceCtor(word);
      instance.lang = 'en-US';
      utterance = instance;
    } else {
      // Some environments stub only `speechSynthesis`; a plain object suffices.
      utterance = { text: word, lang: 'en-US' };
    }
    synth.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
