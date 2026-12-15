import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { lookupWord } from '../../../core/services/dict/lookup';
import { ClickableText } from '../ClickableText';
import { WordEngineProvider } from '../WordEngineProvider';
import { WordPopover, type ActiveWord } from '../WordPopover';
import type { AnchorRect } from '../types';
import { createWordEngineHarness, disposeWordEngineHarnesses } from './harness';
import { installSpeechStub, type SpeechStub, type SpeechStubOptions } from './speech-stub';

const TEXT = 'The teacher will address the problem. Then she will cover the topic.';
const ZERO_ANCHOR: AnchorRect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
const SENTENCE = 'The teacher will address the problem.';

let stub: SpeechStub | null = null;

afterEach(async () => {
  cleanup();
  await disposeWordEngineHarnesses();
  stub?.restore();
  stub = null;
});

function installStub(options: SpeechStubOptions = {}): SpeechStub {
  stub = installSpeechStub(options);
  return stub;
}

function clearSpeech(target: SpeechStub): void {
  target.events.length = 0;
  target.spoken.length = 0;
  target.utterances.length = 0;
}

function renderEngine(text: string = TEXT): void {
  const harness = createWordEngineHarness('tts');
  render(
    <WordEngineProvider storage={harness.adapter} classId="class-1" materialId="material-1">
      <ClickableText text={text} />
    </WordEngineProvider>,
  );
}

function openWord(word: string): HTMLElement {
  fireEvent.click(screen.getByRole('button', { name: word }));
  return screen.getByTestId('word-engine-popover');
}

function speakButton(): HTMLElement {
  return screen.getByTestId('speak-word');
}

function renderPopover(surface: string): void {
  const lookup = { ...lookupWord({ word: 'address' }), surface };
  const active: ActiveWord = {
    seq: 1,
    lookup,
    anchorRect: ZERO_ANCHOR,
    sentence: SENTENCE,
    flagged: false,
    flagBusy: false,
    saving: false,
    saved: false,
  };
  render(
    <WordPopover
      active={active}
      popoverRef={createRef<HTMLDivElement>()}
      onClose={() => {}}
      onToggleFlag={() => {}}
      onSaveSentence={() => {}}
    />,
  );
}

describe('WordEngineProvider speech', () => {
  it('speaks the clicked word with an en-US utterance and cancels earlier speech first', () => {
    const speech = installStub({ withUtterance: true });
    renderEngine();
    openWord('address');
    expect(speech.events).toEqual(['cancel']);
    expect(speech.spoken).toEqual([]);
    clearSpeech(speech);
    fireEvent.click(speakButton());
    expect(speech.events).toEqual(['cancel', 'speak']);
    expect(speech.spoken).toEqual(['address']);
    expect(speech.utterances).toEqual([{ text: 'address', lang: 'en-US' }]);
    expect(speech.constructorCalls).toBe(1);
  });

  it('speaks the exact surface form shown in the popover instead of the normalized word', () => {
    const speech = installStub({ withUtterance: true });
    renderEngine('Address the problem first.');
    openWord('Address');
    expect(screen.getByTestId('popover-word').textContent).toBe('Address');
    clearSpeech(speech);
    fireEvent.click(speakButton());
    expect(speech.spoken).toEqual(['Address']);
    expect(speech.utterances).toEqual([{ text: 'Address', lang: 'en-US' }]);
  });

  it('restarts on repeated clicks and stops the old word when switching words', () => {
    const speech = installStub({ withUtterance: true });
    renderEngine();
    openWord('address');
    clearSpeech(speech);
    fireEvent.click(speakButton());
    fireEvent.click(speakButton());
    expect(speech.events).toEqual(['cancel', 'speak', 'cancel', 'speak']);
    expect(speech.spoken).toEqual(['address', 'address']);
    clearSpeech(speech);
    openWord('cover');
    expect(speech.events).toEqual(['cancel']);
    expect(speech.spoken).toEqual([]);
    fireEvent.click(speakButton());
    expect(speech.spoken).toEqual(['cover']);
  });

  it('stops speech when the popover is closed with the close button', () => {
    const speech = installStub({ withUtterance: true });
    renderEngine();
    openWord('address');
    fireEvent.click(speakButton());
    clearSpeech(speech);
    fireEvent.click(screen.getByTestId('popover-close'));
    expect(speech.events).toEqual(['cancel']);
    expect(screen.queryByTestId('word-engine-popover')).toBeNull();
  });

  it('stops speech when Escape closes the popover', () => {
    const speech = installStub({ withUtterance: true });
    renderEngine();
    openWord('address');
    fireEvent.click(speakButton());
    clearSpeech(speech);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(speech.events).toEqual(['cancel']);
    expect(screen.queryByTestId('word-engine-popover')).toBeNull();
  });

  it('stops speech when the provider unmounts', () => {
    const speech = installStub({ withUtterance: true });
    renderEngine();
    openWord('address');
    fireEvent.click(speakButton());
    expect(speech.spoken).toEqual(['address']);
    clearSpeech(speech);
    cleanup();
    expect(speech.events).toEqual(['cancel']);
    expect(speech.spoken).toEqual([]);
  });

  it('keeps the popover usable without throwing when the browser refuses to speak', () => {
    const speech = installStub({ withUtterance: true, throwOnSpeak: true });
    renderEngine();
    openWord('address');
    clearSpeech(speech);
    expect(() => fireEvent.click(speakButton())).not.toThrow();
    expect(speech.events).toEqual(['cancel']);
    expect(speech.spoken).toEqual([]);
    expect(screen.getByTestId('base-meaning')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('disables the speak button with a clear hint when speech is unavailable', () => {
    renderEngine();
    openWord('address');
    expect(window.speechSynthesis).toBeUndefined();
    const button = speakButton();
    expect(button).toBeDisabled();
    expect(button.getAttribute('aria-label')).toBe('朗读单词');
    expect(button.textContent).toContain('朗读');
    expect(button.getAttribute('title')).toBe('当前环境不支持语音朗读');
    expect(() => fireEvent.click(button)).not.toThrow();
    expect(screen.getByTestId('word-engine-popover')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('WordPopover speech fallback', () => {
  it('falls back to lookup.word when no surface form is present', () => {
    const speech = installStub({ withUtterance: true });
    renderPopover('');
    expect(screen.getByTestId('popover-word').textContent).toBe('address');
    fireEvent.click(speakButton());
    expect(speech.events).toEqual(['cancel', 'speak']);
    expect(speech.spoken).toEqual(['address']);
    expect(speech.utterances).toEqual([{ text: 'address', lang: 'en-US' }]);
  });

  it('prefers lookup.surface when it is present', () => {
    const speech = installStub({ withUtterance: true });
    renderPopover('Address');
    expect(screen.getByTestId('popover-word').textContent).toBe('Address');
    fireEvent.click(speakButton());
    expect(speech.spoken).toEqual(['Address']);
    expect(speech.events).toEqual(['cancel', 'speak']);
  });
});
