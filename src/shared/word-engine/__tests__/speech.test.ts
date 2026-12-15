import { afterEach, describe, expect, it } from 'vitest';
import { cancelSpeech, isSpeechSupported, speakWord } from '../speech';
import { installSpeechStub, type SpeechStub } from './speech-stub';

let stub: SpeechStub | null = null;

afterEach(() => {
  stub?.restore();
  stub = null;
});

describe('speech helpers without Web Speech support', () => {
  it('reports speech as unsupported and stays silent when the API is missing', () => {
    expect('speechSynthesis' in window).toBe(false);
    expect(isSpeechSupported()).toBe(false);
    expect(speakWord('address')).toBe(false);
    expect(speakWord('')).toBe(false);
    expect(() => cancelSpeech()).not.toThrow();
  });

  it('treats a speechSynthesis object without speak as unsupported', () => {
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {} });
    expect(isSpeechSupported()).toBe(false);
    expect(speakWord('address')).toBe(false);
    expect(() => cancelSpeech()).not.toThrow();
    Reflect.deleteProperty(window, 'speechSynthesis');
  });
});

describe('speech helpers with a speechSynthesis stub', () => {
  it('speaks the trimmed word through SpeechSynthesisUtterance with en-US', () => {
    stub = installSpeechStub({ withUtterance: true });
    expect(isSpeechSupported()).toBe(true);
    expect(speakWord('  address  ')).toBe(true);
    expect(stub.spoken).toEqual(['address']);
    expect(stub.utterances).toEqual([{ text: 'address', lang: 'en-US' }]);
    expect(stub.constructorCalls).toBe(1);
    expect(stub.events).toEqual(['cancel', 'speak']);
  });

  it('falls back to a plain utterance object when SpeechSynthesisUtterance is missing', () => {
    stub = installSpeechStub();
    expect(speakWord('cover')).toBe(true);
    expect(stub.utterances).toEqual([{ text: 'cover', lang: 'en-US' }]);
    expect(stub.constructorCalls).toBe(0);
  });

  it('cancels pending speech before each new utterance', () => {
    stub = installSpeechStub({ withUtterance: true });
    expect(speakWord('address')).toBe(true);
    expect(speakWord('cover')).toBe(true);
    expect(stub.events).toEqual(['cancel', 'speak', 'cancel', 'speak']);
    expect(stub.cancelCount).toBe(2);
    expect(stub.spoken).toEqual(['address', 'cover']);
  });

  it('ignores blank text without touching the speech queue', () => {
    stub = installSpeechStub({ withUtterance: true });
    expect(speakWord('   ')).toBe(false);
    expect(speakWord('')).toBe(false);
    expect(stub.events).toEqual([]);
    expect(stub.spoken).toEqual([]);
  });

  it('cancels through cancelSpeech and swallows a failing cancel', () => {
    stub = installSpeechStub({ withUtterance: true });
    cancelSpeech();
    expect(stub.events).toEqual(['cancel']);
    expect(stub.cancelCount).toBe(1);
    stub.restore();
    stub = installSpeechStub({ throwOnCancel: true });
    expect(() => cancelSpeech()).not.toThrow();
    expect(stub.spoken).toEqual([]);
  });

  it('does not crash when speechSynthesis lacks a cancel method', () => {
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak: () => {} } });
    expect(isSpeechSupported()).toBe(true);
    expect(() => cancelSpeech()).not.toThrow();
    Reflect.deleteProperty(window, 'speechSynthesis');
  });

  it('reports failure instead of throwing when speak throws', () => {
    stub = installSpeechStub({ withUtterance: true, throwOnSpeak: true });
    expect(speakWord('address')).toBe(false);
    expect(stub.spoken).toEqual([]);
    expect(stub.events).toEqual(['cancel']);
  });
});
