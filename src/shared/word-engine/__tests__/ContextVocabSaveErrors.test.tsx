import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

const DEFAULT_TEXT = 'The destination is also an address.';

interface Deferred<T> {
  promise: Promise<T>;
  resolve(value: T): void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

interface SetupOptions {
  text?: string;
  onSave: SaveContextVocabHandler;
}

function renderEngine(options: SetupOptions): WordEngineHarness {
  const harness = createWordEngineHarness('vocab-errors');
  render(
    <WordEngineProvider
      storage={harness.adapter}
      classId="class-1"
      materialId="material-1"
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

function popover(): HTMLElement | null {
  return screen.queryByTestId('word-engine-popover');
}

function openAddForm(word: string): void {
  fireEvent.click(token(word));
  fireEvent.click(screen.getByTestId('popover-add-vocab'));
}

function fillDestination(meaning: string, note: string): void {
  change('popover-vocab-context-meaning', meaning);
  change('popover-vocab-note', note);
  fireEvent.click(screen.getByTestId('popover-vocab-familiar'));
}

describe('WordEngineProvider context-vocab save failures', () => {
  it('shows the message from ok:false, keeps the form and values, and retries successfully', async () => {
    let calls = 0;
    const onSave = vi.fn(async (item: ContextVocabItem): Promise<SaveVocabOutcome> => {
      calls += 1;
      expect(item.contextMeaning).toBe('目的地；终点');
      return calls === 1 ? { ok: false, message: '保存失败：资料正在被占用' } : { ok: true };
    });
    renderEngine({ onSave });

    openAddForm('destination');
    fillDestination('目的地；终点', 'a popular destination');
    fireEvent.click(screen.getByTestId('popover-save-vocab'));

    await waitFor(() => {
      expect(screen.getByTestId('popover-vocab-error').textContent).toBe('保存失败：资料正在被占用');
    });
    expect(popover()).toBeInTheDocument();
    expect(screen.getByTestId('popover-vocab-form')).toBeInTheDocument();
    expect(screen.getByTestId('popover-vocab-word')).toHaveValue('destination');
    expect(screen.getByTestId('popover-vocab-context-meaning')).toHaveValue('目的地；终点');
    expect(screen.getByTestId('popover-vocab-note')).toHaveValue('a popular destination');
    expect(screen.getByTestId('popover-vocab-familiar')).toBeChecked();
    expect(screen.getByTestId('popover-save-vocab')).toBeEnabled();
    expect(screen.getByTestId('popover-cancel-vocab')).toBeEnabled();
    expect(onSave).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('popover-save-vocab'));
    await waitFor(() => {
      expect(popover()).toBeNull();
    });
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(onSave).toHaveBeenNthCalledWith(2, {
      word: 'destination',
      lemma: 'destination',
      contextMeaning: '目的地；终点',
      isFamiliarWordNewMeaning: true,
      note: 'a popular destination',
    });
  });

  it('shows the fallback message when ok:false has no message', async () => {
    const onSave = vi.fn(async (): Promise<SaveVocabOutcome> => ({ ok: false }));
    renderEngine({ onSave });

    openAddForm('destination');
    change('popover-vocab-context-meaning', '目的地');
    fireEvent.click(screen.getByTestId('popover-save-vocab'));

    await waitFor(() => {
      expect(screen.getByTestId('popover-vocab-error').textContent).toBe('保存失败，请重试');
    });
    expect(popover()).toBeInTheDocument();
    expect(screen.getByTestId('popover-vocab-form')).toBeInTheDocument();
    expect(screen.getByTestId('popover-vocab-context-meaning')).toHaveValue('目的地');
  });

  it('shows a generic Chinese error when the callback throws and keeps the form', async () => {
    const onSave = vi.fn(async (): Promise<SaveVocabOutcome> => {
      throw new Error('storage offline');
    });
    renderEngine({ onSave });

    openAddForm('destination');
    fillDestination('目的地', 'a popular destination');
    fireEvent.click(screen.getByTestId('popover-save-vocab'));

    await waitFor(() => {
      expect(screen.getByTestId('popover-vocab-error').textContent).toBe('保存失败，请重试');
    });
    expect(screen.getByTestId('popover-vocab-error').textContent).not.toContain('storage offline');
    expect(popover()).toBeInTheDocument();
    expect(screen.getByTestId('popover-vocab-form')).toBeInTheDocument();
    expect(screen.getByTestId('popover-vocab-context-meaning')).toHaveValue('目的地');
    expect(screen.getByTestId('popover-vocab-note')).toHaveValue('a popular destination');
    expect(screen.getByTestId('popover-vocab-familiar')).toBeChecked();
    expect(screen.getByTestId('popover-save-vocab')).toBeEnabled();
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('disables save, cancel and fields while saving and closes once ok:true resolves', async () => {
    const pending = deferred<SaveVocabOutcome>();
    const onSave = vi.fn((): Promise<SaveVocabOutcome> => pending.promise);
    renderEngine({ onSave });

    openAddForm('destination');
    change('popover-vocab-context-meaning', '目的地');
    fireEvent.click(screen.getByTestId('popover-save-vocab'));

    expect(screen.getByTestId('popover-save-vocab')).toBeDisabled();
    expect(screen.getByTestId('popover-save-vocab').textContent).toBe('保存中…');
    expect(screen.getByTestId('popover-cancel-vocab')).toBeDisabled();
    expect(screen.getByTestId('popover-vocab-word')).toBeDisabled();
    expect(screen.getByTestId('popover-vocab-context-meaning')).toBeDisabled();
    expect(screen.getByTestId('popover-vocab-note')).toBeDisabled();
    expect(screen.getByTestId('popover-vocab-familiar')).toBeDisabled();

    fireEvent.click(screen.getByTestId('popover-save-vocab'));
    fireEvent.click(screen.getByTestId('popover-cancel-vocab'));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('popover-vocab-form')).toBeInTheDocument();

    await act(async () => {
      pending.resolve({ ok: true });
      await pending.promise;
    });
    await waitFor(() => {
      expect(popover()).toBeNull();
    });
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('ignores a late save result after the popover closed and another word opened', async () => {
    const pending = deferred<SaveVocabOutcome>();
    const onSave = vi.fn((): Promise<SaveVocabOutcome> => pending.promise);
    renderEngine({ onSave });

    openAddForm('destination');
    change('popover-vocab-context-meaning', '目的地');
    fireEvent.click(screen.getByTestId('popover-save-vocab'));
    expect(onSave).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(popover()).toBeNull();

    fireEvent.click(token('address'));
    expect(screen.getByTestId('popover-word').textContent).toBe('address');

    await act(async () => {
      pending.resolve({ ok: true });
      await pending.promise;
    });

    expect(popover()).toBeInTheDocument();
    expect(screen.getByTestId('popover-word').textContent).toBe('address');
    expect(screen.getByTestId('popover-add-vocab')).toBeInTheDocument();
    expect(screen.queryByTestId('popover-vocab-form')).toBeNull();
  });
});
