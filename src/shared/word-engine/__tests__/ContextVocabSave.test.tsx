import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ContextVocabItem } from '../../../core/schema/common';
import { ClickableText } from '../ClickableText';
import { WordEngineProvider } from '../WordEngineProvider';
import type { SaveContextVocabHandler, SaveVocabOutcome } from '../types';
import { createWordEngineHarness, disposeWordEngineHarnesses } from './harness';
import type { WordEngineHarness } from './harness';

afterEach(cleanup);
afterEach(async () => {
  await disposeWordEngineHarnesses();
});

const DEFAULT_TEXT = 'The destination is far from the address.';

interface SetupOptions {
  text?: string;
  contextVocab?: ContextVocabItem[];
  onSave?: SaveContextVocabHandler;
}

function renderEngine(options: SetupOptions = {}): WordEngineHarness {
  const harness = createWordEngineHarness('vocab-save');
  render(
    <WordEngineProvider
      storage={harness.adapter}
      classId="class-1"
      materialId="material-1"
      contextVocab={options.contextVocab}
      onSaveContextVocab={options.onSave}
    >
      <ClickableText text={options.text ?? DEFAULT_TEXT} />
    </WordEngineProvider>,
  );
  return harness;
}

function token(name: string): HTMLElement {
  return screen.getByRole('button', { name });
}

function change(testId: string, value: string): void {
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
}

function openAddForm(word: string): void {
  fireEvent.click(token(word));
  fireEvent.click(screen.getByTestId('popover-add-vocab'));
}

function popover(): HTMLElement | null {
  return screen.queryByTestId('word-engine-popover');
}

describe('WordEngineProvider context-vocab saving', () => {
  it('does not render the add-vocab entry when no save callback is supplied', () => {
    renderEngine({ text: 'The xyzzy is far from the address.' });
    fireEvent.click(token('xyzzy'));
    expect(screen.getByTestId('not-found')).toBeInTheDocument();
    expect(popover()).toBeInTheDocument();
    expect(screen.queryByTestId('popover-add-vocab')).toBeNull();
    expect(screen.queryByTestId('popover-vocab-form')).toBeNull();
  });

  it('adds a missing word from the not-found popover and closes after ok:true', async () => {
    const onSave = vi.fn(async (): Promise<SaveVocabOutcome> => ({ ok: true }));
    renderEngine({ onSave });

    openAddForm('destination');
    expect(screen.getByTestId('popover-vocab-word')).toHaveValue('destination');
    expect(screen.getByTestId('popover-vocab-lemma')).toHaveValue('destination');
    expect(screen.getByTestId('popover-vocab-context-meaning')).toHaveValue('');
    expect(screen.getByTestId('popover-vocab-familiar')).not.toBeChecked();

    change('popover-vocab-phonetic', '/ˌdestɪˈneɪʃn/');
    change('popover-vocab-pos', 'n.');
    change('popover-vocab-context-meaning', '目的地；终点');
    change('popover-vocab-note', 'a popular tourist destination');
    fireEvent.click(screen.getByTestId('popover-vocab-familiar'));
    expect(screen.getByTestId('popover-vocab-familiar')).toBeChecked();

    fireEvent.click(screen.getByTestId('popover-save-vocab'));
    await waitFor(() => {
      expect(popover()).toBeNull();
    });

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({
      word: 'destination',
      lemma: 'destination',
      phonetic: '/ˌdestɪˈneɪʃn/',
      pos: 'n.',
      contextMeaning: '目的地；终点',
      isFamiliarWordNewMeaning: true,
      note: 'a popular tourist destination',
    });
  });

  it('prefills word as clicked, lowercases the default lemma and omits blank optional fields', async () => {
    const onSave = vi.fn(async (): Promise<SaveVocabOutcome> => ({ ok: true }));
    renderEngine({ text: 'Destination is a big word.', onSave });

    openAddForm('Destination');
    expect(screen.getByTestId('popover-vocab-word')).toHaveValue('Destination');
    expect(screen.getByTestId('popover-vocab-lemma')).toHaveValue('destination');

    change('popover-vocab-context-meaning', '目的地');
    fireEvent.click(screen.getByTestId('popover-save-vocab'));
    await waitFor(() => {
      expect(popover()).toBeNull();
    });

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({
      word: 'Destination',
      lemma: 'destination',
      contextMeaning: '目的地',
      isFamiliarWordNewMeaning: false,
    });
  });

  it('offers the form for a dictionary word and keeps its familiar flag by default', async () => {
    const onSave = vi.fn(async (): Promise<SaveVocabOutcome> => ({ ok: true }));
    renderEngine({ text: 'Please address the problem.', onSave });

    fireEvent.click(token('address'));
    expect(screen.getByTestId('familiar-badge')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('popover-add-vocab'));
    expect(screen.getByTestId('popover-vocab-word')).toHaveValue('address');
    expect(screen.getByTestId('popover-vocab-lemma')).toHaveValue('address');
    expect(screen.getByTestId('popover-vocab-familiar')).toBeChecked();

    change('popover-vocab-context-meaning', '处理（问题）');
    fireEvent.click(screen.getByTestId('popover-save-vocab'));
    await waitFor(() => {
      expect(popover()).toBeNull();
    });

    expect(onSave).toHaveBeenCalledWith({
      word: 'address',
      lemma: 'address',
      contextMeaning: '处理（问题）',
      isFamiliarWordNewMeaning: true,
    });
  });

  it('cancels without calling the callback and resets the form on reopen', () => {
    const onSave = vi.fn(async (): Promise<SaveVocabOutcome> => ({ ok: true }));
    renderEngine({ onSave });

    openAddForm('destination');
    change('popover-vocab-context-meaning', '目的地');
    change('popover-vocab-note', '临时笔记');
    fireEvent.click(screen.getByTestId('popover-cancel-vocab'));

    expect(screen.queryByTestId('popover-vocab-form')).toBeNull();
    expect(screen.getByTestId('popover-add-vocab')).toBeInTheDocument();
    expect(popover()).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('popover-add-vocab'));
    expect(screen.getByTestId('popover-vocab-word')).toHaveValue('destination');
    expect(screen.getByTestId('popover-vocab-context-meaning')).toHaveValue('');
    expect(screen.getByTestId('popover-vocab-note')).toHaveValue('');
    expect(screen.getByTestId('popover-vocab-familiar')).not.toBeChecked();
  });

  it('requires a non-blank context meaning and does not call the callback for a blank form', async () => {
    const onSave = vi.fn(async (): Promise<SaveVocabOutcome> => ({ ok: true }));
    renderEngine({ onSave });

    openAddForm('destination');
    fireEvent.click(screen.getByTestId('popover-save-vocab'));
    expect(screen.getByTestId('popover-vocab-error').textContent).toBe('请填写本文语境义');
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByTestId('popover-vocab-form')).toBeInTheDocument();

    change('popover-vocab-context-meaning', '   ');
    fireEvent.click(screen.getByTestId('popover-save-vocab'));
    expect(screen.getByTestId('popover-vocab-error').textContent).toBe('请填写本文语境义');
    expect(onSave).not.toHaveBeenCalled();

    change('popover-vocab-context-meaning', '目的地');
    fireEvent.click(screen.getByTestId('popover-save-vocab'));
    await waitFor(() => {
      expect(popover()).toBeNull();
    });
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('keeps the callback result from a synchronous handler working', async () => {
    const calls: ContextVocabItem[] = [];
    const onSave = vi.fn((item: ContextVocabItem): SaveVocabOutcome => {
      calls.push(item);
      return { ok: true };
    });
    renderEngine({ text: 'The destination is far.', onSave });

    openAddForm('destination');
    change('popover-vocab-context-meaning', '目的地');
    fireEvent.click(screen.getByTestId('popover-save-vocab'));
    await waitFor(() => {
      expect(popover()).toBeNull();
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual({
      word: 'destination',
      lemma: 'destination',
      contextMeaning: '目的地',
      isFamiliarWordNewMeaning: false,
    });
  });

  it('prefills an existing context-vocab item and preserves its base meaning when edited', async () => {
    const onSave = vi.fn(async (): Promise<SaveVocabOutcome> => ({ ok: true }));
    const existing: ContextVocabItem = {
      word: 'destination',
      lemma: 'destination',
      phonetic: '/ˌdestɪˈneɪʃn/',
      pos: 'n.',
      contextMeaning: '目的地',
      baseMeaning: 'the place someone is going to',
      note: 'a popular tourist destination',
      isFamiliarWordNewMeaning: true,
    };
    renderEngine({ contextVocab: [existing], onSave });

    fireEvent.click(token('destination'));
    const entry = screen.getByTestId('popover-add-vocab');
    expect(entry).toHaveTextContent('编辑本篇重点词');
    fireEvent.click(entry);
    expect(screen.getByTestId('popover-vocab-word')).toHaveValue('destination');
    expect(screen.getByTestId('popover-vocab-lemma')).toHaveValue('destination');
    expect(screen.getByTestId('popover-vocab-phonetic')).toHaveValue('/ˌdestɪˈneɪʃn/');
    expect(screen.getByTestId('popover-vocab-pos')).toHaveValue('n.');
    expect(screen.getByTestId('popover-vocab-context-meaning')).toHaveValue('目的地');
    expect(screen.getByTestId('popover-vocab-note')).toHaveValue('a popular tourist destination');
    expect(screen.getByTestId('popover-vocab-familiar')).toBeChecked();
    expect(screen.getByTestId('popover-vocab-existing')).toBeInTheDocument();

    change('popover-vocab-context-meaning', '目的地；终点');
    fireEvent.click(screen.getByTestId('popover-save-vocab'));
    await waitFor(() => {
      expect(popover()).toBeNull();
    });

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({
      word: 'destination',
      lemma: 'destination',
      phonetic: '/ˌdestɪˈneɪʃn/',
      pos: 'n.',
      contextMeaning: '目的地；终点',
      baseMeaning: 'the place someone is going to',
      note: 'a popular tourist destination',
      isFamiliarWordNewMeaning: true,
    });
  });
});
