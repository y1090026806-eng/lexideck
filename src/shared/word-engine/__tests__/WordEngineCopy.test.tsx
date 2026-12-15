import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { NOT_FOUND_MESSAGE } from '../../../core/services/dict/types';
import type { ContextVocabItem } from '../../../core/schema/common';
import type { MemoryEvent } from '../../../core/storage/adapter';
import { DexieStorageAdapter } from '../../../core/storage/dexie-adapter';
import { ClickableText } from '../ClickableText';
import { WordEngineProvider } from '../WordEngineProvider';
import {
  createWordEngineHarness, disposeWordEngineHarnesses, lookupEvent, savedSentenceEvent,
  type WordEngineHarness,
} from './harness';

const LOOKUP_FILTER = { classId: 'class-1', materialId: 'material-1', type: 'WORD_LOOKUP' } as const;
const SAVED_FILTER = { classId: 'class-1', materialId: 'material-1', type: 'SAVED_SENTENCE' } as const;
const TEXT = 'The teacher will address the problem. Then she will cover the topic.';
const SENTENCE = 'The teacher will address the problem.';
const OLD_WORDING = ['卡壳词', '标记为', '句子库', '已保存'];

afterEach(cleanup);
afterEach(async () => { await disposeWordEngineHarnesses(); });

/** Adapter that holds SAVED_SENTENCE writes until the test releases them. */
class GatedSaveAdapter extends DexieStorageAdapter {
  private readonly pending: Array<() => void> = [];

  override async appendMemoryEvent(event: MemoryEvent): Promise<void> {
    if (event.type === 'SAVED_SENTENCE') {
      await new Promise<void>((resolve) => { this.pending.push(resolve); });
    }
    await super.appendMemoryEvent(event);
  }

  get pendingSaves(): number {
    return this.pending.length;
  }

  releaseSaves(): void {
    for (const resolve of this.pending.splice(0)) resolve();
  }
}

interface RenderOptions {
  text?: string;
  contextVocab?: ContextVocabItem[];
  gated?: boolean;
}

interface Rendered {
  harness: WordEngineHarness;
  gated: GatedSaveAdapter | null;
}

function renderEngine(options: RenderOptions = {}): Rendered {
  const harness = createWordEngineHarness('copy');
  const gated = options.gated === true ? new GatedSaveAdapter(harness.db, harness.dbName) : null;
  render(
    <WordEngineProvider
      storage={gated ?? harness.adapter}
      classId="class-1"
      materialId="material-1"
      contextVocab={options.contextVocab}
    >
      <ClickableText text={options.text ?? TEXT} />
    </WordEngineProvider>,
  );
  return { harness, gated };
}

function openWord(word: string): HTMLElement {
  fireEvent.click(screen.getByRole('button', { name: word }));
  return screen.getByTestId('word-engine-popover');
}

function bodyText(): string {
  return document.body.textContent ?? '';
}

function expectNoOldWording(): void {
  const text = bodyText();
  for (const old of OLD_WORDING) {
    expect(text).not.toContain(old);
  }
  // "本文语境义" is the new label; a bare "语境义：" must never appear.
  expect(text.replaceAll('本文语境义：', '')).not.toContain('语境义：');
}

describe('WordEngineProvider user-facing copy', () => {
  it('labels the context meaning, familiar-word badge and actions with the agreed copy', () => {
    const contextVocab: ContextVocabItem[] = [
      { word: 'address', lemma: 'address', contextMeaning: '处理（问题）', baseMeaning: '地址；演说',
        isFamiliarWordNewMeaning: true, note: 'address the problem 意为“着手处理”' },
    ];
    renderEngine({ contextVocab });
    openWord('address');

    const context = screen.getByTestId('context-meaning');
    expect(context.textContent).toContain('本文语境义：');
    expect(context.textContent).toContain('处理（问题）');
    expect(context.getAttribute('aria-label')).toBe('本文语境义：处理（问题）');
    expect(screen.getByRole('note').getAttribute('aria-label')).toBe('本文语境义：处理（问题）');
    expect(screen.getByTestId('familiar-badge').textContent).toBe('熟词生义');
    expect(screen.getByTestId('base-meaning').textContent).toContain('基础义：');
    expect(screen.getByTestId('base-meaning').textContent).toContain('地址；演说');
    expect(screen.getByTestId('word-note').textContent).toContain('address the problem 意为“着手处理”');

    const toggle = screen.getByTestId('toggle-tricky');
    expect(toggle.textContent).toBe('☆ 标为熟词生义');
    expect(toggle.getAttribute('aria-label')).toBe('标为熟词生义');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    const save = screen.getByTestId('save-sentence');
    expect(save.textContent).toBe('收藏整句');
    expect(save.getAttribute('aria-label')).toBe('收藏整句');
    const speak = screen.getByTestId('speak-word');
    expect(speak.textContent).toContain('朗读');
    expect(speak.getAttribute('aria-label')).toBe('朗读单词');

    expect(bodyText()).toContain('本文语境义：');
    expectNoOldWording();
  });

  it('keeps the old wording out of the honest fallback state for an unknown word', () => {
    renderEngine({ text: 'This is zzzz here.' });
    openWord('zzzz');
    expect(screen.getByTestId('not-found').textContent).toBe(NOT_FOUND_MESSAGE);
    expect(screen.getByTestId('toggle-tricky').textContent).toBe('☆ 标为熟词生义');
    expect(screen.getByTestId('save-sentence').textContent).toBe('收藏整句');
    expect(screen.getByTestId('save-sentence')).not.toBeDisabled();
    expect(screen.getByTestId('speak-word').textContent).toContain('朗读');
    expect(screen.queryByTestId('familiar-badge')).toBeNull();
    expect(screen.queryByTestId('context-meaning')).toBeNull();
    expectNoOldWording();
  });

  it('keeps 收藏整句 available for a dictionary-only word without inventing a context label', () => {
    renderEngine();
    openWord('address');
    expect(screen.queryByTestId('context-meaning')).toBeNull();
    expect(screen.getByTestId('base-meaning').textContent).toContain('词典义：');
    expect(screen.getByTestId('toggle-tricky').textContent).toBe('☆ 标为熟词生义');
    expect(screen.getByTestId('save-sentence').textContent).toBe('收藏整句');
    expect(bodyText()).not.toContain('本文语境义');
    expectNoOldWording();
  });

  it('flips the familiar-word action copy and pressed state when toggled', async () => {
    const { harness } = renderEngine();
    openWord('address');
    const toggle = (): HTMLElement => screen.getByTestId('toggle-tricky');
    fireEvent.click(toggle());
    await waitFor(() => {
      expect(toggle().textContent).toBe('★ 已标为熟词生义');
      expect(toggle().getAttribute('aria-label')).toBe('取消标为熟词生义');
      expect(toggle().getAttribute('aria-pressed')).toBe('true');
    });
    await waitFor(async () => {
      const events = await harness.adapter.queryMemoryEvents(LOOKUP_FILTER);
      expect(events).toHaveLength(1);
      expect(lookupEvent(events).flaggedAsTricky).toBe(true);
    });
    fireEvent.click(toggle());
    await waitFor(() => {
      expect(toggle().textContent).toBe('☆ 标为熟词生义');
      expect(toggle().getAttribute('aria-label')).toBe('标为熟词生义');
      expect(toggle().getAttribute('aria-pressed')).toBe('false');
    });
    await waitFor(async () => {
      const events = await harness.adapter.queryMemoryEvents(LOOKUP_FILTER);
      expect(events).toHaveLength(1);
      expect(lookupEvent(events).flaggedAsTricky).toBe(false);
    });
    expectNoOldWording();
  });

  it('shows 收藏中… while the sentence is saving and 已收藏整句 once stored', async () => {
    const { harness, gated } = renderEngine({ gated: true });
    if (gated === null) throw new Error('gated adapter expected');
    openWord('address');
    const save = (): HTMLElement => screen.getByTestId('save-sentence');
    fireEvent.click(save());
    expect(save().textContent).toBe('收藏中…');
    expect(save()).toBeDisabled();
    await waitFor(() => expect(gated.pendingSaves).toBe(1));
    expect(save().textContent).toBe('收藏中…');
    expect(save().getAttribute('aria-label')).toBe('收藏整句');
    gated.releaseSaves();
    await waitFor(() => {
      expect(save().textContent).toBe('已收藏整句');
      expect(save().getAttribute('aria-label')).toBe('已收藏整句');
      expect(save()).toBeDisabled();
    });
    const saved = savedSentenceEvent(await harness.adapter.queryMemoryEvents(SAVED_FILTER));
    expect(saved.sentence).toBe(SENTENCE);
    expect(saved.classId).toBe('class-1');
    expect(saved.materialId).toBe('material-1');
    expectNoOldWording();
  });
});
