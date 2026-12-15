/**
 * Deterministic Web Speech API stub for tests.
 *
 * Only the browser speech surface is replaced (`speechSynthesis` and, when
 * requested, `SpeechSynthesisUtterance`); lookups, the dictionary and storage
 * stay real. jsdom ships neither API, so tests that do not install this stub
 * exercise the graceful-degradation path.
 */

export interface SpeechStubOptions {
  /** Expose a `SpeechSynthesisUtterance` constructor like real browsers do. */
  withUtterance?: boolean;
  throwOnSpeak?: boolean;
  throwOnCancel?: boolean;
}

export interface UtteranceRecord {
  text: string;
  lang: string;
}

export interface SpeechStub {
  readonly spoken: string[];
  /** Ordered log of `cancel` / `speak` calls. */
  readonly events: string[];
  readonly utterances: UtteranceRecord[];
  readonly cancelCount: number;
  readonly constructorCalls: number;
  restore(): void;
}

const NAMES = ['speechSynthesis', 'SpeechSynthesisUtterance'] as const;

export function installSpeechStub(options: SpeechStubOptions = {}): SpeechStub {
  const originals = NAMES.map((name) => Object.getOwnPropertyDescriptor(window, name));
  const spoken: string[] = [];
  const events: string[] = [];
  const utterances: UtteranceRecord[] = [];
  let cancelCount = 0;
  let constructorCalls = 0;

  const synth = {
    speak(utterance: unknown): void {
      if (options.throwOnSpeak === true) throw new Error('speech failed');
      const record = utterance as { text?: unknown; lang?: unknown };
      const text = typeof record.text === 'string' ? record.text : '';
      const lang = typeof record.lang === 'string' ? record.lang : '';
      spoken.push(text);
      utterances.push({ text, lang });
      events.push('speak');
    },
    cancel(): void {
      if (options.throwOnCancel === true) throw new Error('cancel failed');
      cancelCount += 1;
      events.push('cancel');
    },
  };

  class FakeUtterance {
    text: string;
    lang = '';

    constructor(text: string) {
      constructorCalls += 1;
      this.text = text;
    }
  }

  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth });
  if (options.withUtterance === true) {
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance });
  }

  return {
    spoken,
    events,
    utterances,
    get cancelCount(): number {
      return cancelCount;
    },
    get constructorCalls(): number {
      return constructorCalls;
    },
    restore(): void {
      NAMES.forEach((name, index) => {
        const original = originals[index];
        if (original === undefined) {
          Reflect.deleteProperty(window, name);
        } else {
          Object.defineProperty(window, name, original);
        }
      });
    },
  };
}
