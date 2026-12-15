import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { lookupWord } from '../../../core/services/dict/lookup';
import { NOT_FOUND_MESSAGE } from '../../../core/services/dict/types';
import { DexieStorageAdapter } from '../../../core/storage/dexie-adapter';
import type { ContextVocabItem } from '../../../core/schema/common';
import { ClickableText } from '../ClickableText';
import { computePopoverPosition } from '../popover-position';
import { WordEngineProvider } from '../WordEngineProvider';
import {
  createWordEngineHarness, disposeWordEngineHarnesses, lookupEvent, savedSentenceEvent, waitForEvents,
  type WordEngineHarness,
} from './harness';

afterEach(cleanup);
afterEach(async () => { await disposeWordEngineHarnesses(); });

const LOOKUP_FILTER = { classId: 'class-1', materialId: 'material-1', type: 'WORD_LOOKUP' } as const;
const SAVED_FILTER = { classId: 'class-1', materialId: 'material-1', type: 'SAVED_SENTENCE' } as const;
const TEXT = 'The teacher will address the problem. Then she will cover the topic.';

interface RenderOptions { text?: string; contextVocab?: ContextVocabItem[]; }

function renderEngine(options: RenderOptions = {}): WordEngineHarness {
  const harness = createWordEngineHarness('provider');
  render(
    <WordEngineProvider
      storage={harness.adapter}
      classId="class-1"
      materialId="material-1"
      contextVocab={options.contextVocab}
    >
      <ClickableText text={options.text ?? TEXT} />
    </WordEngineProvider>,
  );
  return harness;
}

function popover(): HTMLElement {
  return screen.getByTestId('word-engine-popover');
}

function openWord(word: string): HTMLElement {
  fireEvent.click(screen.getByRole('button', { name: word }));
  return popover();
}

function mockRect(element: Element, left: number, top: number, width: number, height: number): void {
  const rect: DOMRect = { left, top, right: left + width, bottom: top + height, width, height, x: left, y: top, toJSON: () => ({}) };
  Object.defineProperty(element, 'getBoundingClientRect', { configurable: true, value: () => rect });
}

/** Adapter whose writes fail, to prove recording errors never break the lookup UI. */
class FailingAdapter extends DexieStorageAdapter {
  override async appendMemoryEvent(): Promise<void> {
    throw new Error('storage offline');
  }
}

describe('WordEngineProvider popover', () => {
  it('renders the real dictionary entry for address in a body portal', () => {
    renderEngine();
    const el = openWord('address');
    const expected = lookupWord({ word: 'address' });
    expect(expected.found).toBe(true);
    expect(expected.source).toBe('core-dict');
    expect(el.parentElement).toBe(document.body);
    expect(el.getAttribute('role')).toBe('dialog');
    expect(el.getAttribute('aria-label')).toBe('查词结果');
    expect(el.style.position).toBe('fixed');
    expect(screen.getByTestId('popover-word').textContent).toBe('address');
    expect(screen.getByTestId('popover-phonetic').textContent).toBe(expected.phonetic);
    expect(screen.getByTestId('popover-pos').textContent).toBe(expected.pos);
    expect(screen.getByTestId('base-meaning').textContent).toContain(expected.dictionaryMeaning ?? '');
    expect(screen.getByTestId('collocations').textContent).toContain(expected.collocations[0] ?? '');
    expect(screen.getByTestId('familiar-badge').textContent).toBe('熟词生义');
    expect(screen.queryByTestId('context-meaning')).toBeNull();
    expect(screen.queryByTestId('dictionary-meaning')).toBeNull();
    expect(screen.queryByTestId('word-note')).toBeNull();
  });

  it('shows the context meaning first while keeping the base meaning, note and badge', () => {
    const contextVocab: ContextVocabItem[] = [
      { word: 'address', lemma: 'address', contextMeaning: '处理（问题）', baseMeaning: '地址；演说',
        isFamiliarWordNewMeaning: true, note: 'address the problem 意为“着手处理”' },
    ];
    renderEngine({ contextVocab });
    openWord('address');
    const expected = lookupWord({ word: 'address', contextVocab });
    expect(expected.source).toBe('contextVocab');
    expect(expected.dictionaryMeaning).toBeTruthy();
    expect(screen.getByTestId('context-meaning').textContent).toContain('本文语境义：');
    expect(screen.getByTestId('context-meaning').textContent).toContain('处理（问题）');
    expect(screen.getByTestId('base-meaning').textContent).toContain('基础义：');
    expect(screen.getByTestId('base-meaning').textContent).toContain('地址；演说');
    expect(screen.getByTestId('familiar-badge').textContent).toBe('熟词生义');
    expect(screen.getByTestId('word-note').textContent).toContain('address the problem 意为“着手处理”');
    const dict = expected.dictionaryMeaning ?? '';
    if (dict !== '地址；演说' && dict !== '处理（问题）') {
      expect(screen.getByTestId('dictionary-meaning').textContent).toContain(dict);
    } else {
      expect(screen.queryByTestId('dictionary-meaning')).toBeNull();
    }
  });

  it('shows a context-only word honestly without invented dictionary fields', () => {
    const contextVocab: ContextVocabItem[] = [{ word: 'lexideck', lemma: 'lexideck', contextMeaning: '本地优先的讲评工作台', isFamiliarWordNewMeaning: false }];
    renderEngine({ text: 'Welcome to lexideck today.', contextVocab });
    openWord('lexideck');
    expect(lookupWord({ word: 'lexideck' }).found).toBe(false);
    expect(screen.getByTestId('context-meaning').textContent).toContain('本地优先的讲评工作台');
    for (const id of ['base-meaning', 'dictionary-meaning', 'collocations', 'familiar-badge', 'popover-phonetic', 'popover-pos', 'word-note']) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
  });

  it('uses the dictionary meaning as base meaning for a context item without baseMeaning', () => {
    const contextVocab: ContextVocabItem[] = [{ word: 'address', lemma: 'address', contextMeaning: '处理（问题）', isFamiliarWordNewMeaning: false }];
    renderEngine({ contextVocab });
    openWord('address');
    const expected = lookupWord({ word: 'address', contextVocab });
    expect(expected.baseMeaning).toBe(expected.dictionaryMeaning);
    expect(screen.getByTestId('context-meaning').textContent).toContain('处理（问题）');
    expect(screen.getByTestId('base-meaning').textContent).toContain('基础义：');
    expect(screen.getByTestId('base-meaning').textContent).toContain(expected.dictionaryMeaning ?? '');
    expect(screen.queryByTestId('dictionary-meaning')).toBeNull();
    expect(screen.queryByTestId('familiar-badge')).toBeNull();
  });

  it('renders the honest fallback message for an unknown word', () => {
    renderEngine({ text: 'This is zzzz here.' });
    openWord('zzzz');
    expect(lookupWord({ word: 'zzzz' }).found).toBe(false);
    expect(screen.getByTestId('not-found').textContent).toBe(NOT_FOUND_MESSAGE);
    expect(screen.getByTestId('popover-word').textContent).toBe('zzzz');
    for (const id of ['context-meaning', 'base-meaning', 'dictionary-meaning', 'collocations', 'familiar-badge', 'popover-phonetic', 'popover-pos', 'word-note']) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
  });

  it('replaces the content in place when another word is clicked (one popover)', async () => {
    const harness = renderEngine();
    openWord('address');
    openWord('cover');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByTestId('popover-word').textContent).toBe('cover');
    expect(screen.queryByTestId('context-meaning')).toBeNull();
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 2);
    const wordEvents = events.flatMap((event) => (event.type === 'WORD_LOOKUP' ? [event] : []));
    expect(wordEvents.map((event) => event.lemma).sort()).toEqual(['address', 'cover']);
    const byLemma = new Map(wordEvents.map((event) => [event.lemma, event.sentence]));
    expect(byLemma.get('address')).toBe('The teacher will address the problem.');
    expect(byLemma.get('cover')).toBe('Then she will cover the topic.');
  });

  it('closes on the close button, Escape, outside pointer, and stays open on inside clicks', () => {
    renderEngine();
    const el = openWord('address');
    fireEvent.mouseDown(el);
    fireEvent.mouseDown(screen.getByTestId('popover-word'));
    expect(screen.getByTestId('word-engine-popover')).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId('word-engine-popover')).toBeNull();
    openWord('address');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('word-engine-popover')).toBeNull();
    openWord('address');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('word-engine-popover')).toBeNull();
    openWord('address');
    fireEvent.click(screen.getByTestId('popover-close'));
    expect(screen.queryByTestId('word-engine-popover')).toBeNull();
    openWord('address');
    fireEvent(popover(), new Event('pointerdown', { bubbles: true }));
    expect(screen.getByTestId('word-engine-popover')).toBeInTheDocument();
    fireEvent(document.body, new Event('pointerdown', { bubbles: true }));
    expect(screen.queryByTestId('word-engine-popover')).toBeNull();
  });

  it('closes on outside scroll or resize but not on scrolling inside the popover', () => {
    renderEngine();
    openWord('address');
    fireEvent.scroll(screen.getByTestId('popover-word'));
    expect(screen.getByTestId('word-engine-popover')).toBeInTheDocument();
    fireEvent.scroll(document.body);
    expect(screen.queryByTestId('word-engine-popover')).toBeNull();
    openWord('address');
    fireEvent.scroll(window);
    expect(screen.queryByTestId('word-engine-popover')).toBeNull();
    openWord('address');
    fireEvent.resize(window);
    expect(screen.queryByTestId('word-engine-popover')).toBeNull();
  });

  it('positions the popover from the clicked token rect with shared geometry', () => {
    renderEngine();
    const token = screen.getByRole('button', { name: 'address' });
    mockRect(token, 900, 700, 60, 20);
    fireEvent.click(token);
    const expected = computePopoverPosition(
      { left: 900, top: 700, right: 960, bottom: 720, width: 60, height: 20 },
      { width: window.innerWidth, height: window.innerHeight },
    );
    const el = popover();
    expect(el.getAttribute('data-placement')).toBe(expected.placement);
    expect(el.style.left).toBe(`${expected.left}px`);
    expect(el.style.top).toBe(`${expected.top}px`);
    expect(el.style.width).toBe('320px');
  });
});

describe('WordEngineProvider recording controls', () => {
  it('flags and unflags the same recorded event from the popover buttons', async () => {
    const harness = renderEngine();
    openWord('address');
    const initial = lookupEvent(await waitForEvents(harness.adapter, LOOKUP_FILTER, 1));
    expect(initial.flaggedAsTricky).toBe(false);
    const toggle = (): HTMLElement => screen.getByTestId('toggle-tricky');
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
    expect(toggle().getAttribute('aria-label')).toBe('标为熟词生义');
    fireEvent.click(toggle());
    await waitFor(async () => {
      const latest = await harness.adapter.queryMemoryEvents({ ...LOOKUP_FILTER, lemma: 'address' });
      expect(lookupEvent(latest).flaggedAsTricky).toBe(true);
    });
    await waitFor(() => {
      expect(toggle().getAttribute('aria-pressed')).toBe('true');
      expect(toggle().getAttribute('aria-label')).toBe('取消标为熟词生义');
    });
    expect(await harness.adapter.queryMemoryEvents(LOOKUP_FILTER)).toHaveLength(1);
    fireEvent.click(toggle());
    await waitFor(async () => {
      const latest = await harness.adapter.queryMemoryEvents({ ...LOOKUP_FILTER, lemma: 'address' });
      expect(lookupEvent(latest).flaggedAsTricky).toBe(false);
    });
    await waitFor(() => expect(toggle().getAttribute('aria-pressed')).toBe('false'));
    const after = await harness.adapter.queryMemoryEvents(LOOKUP_FILTER);
    expect(after).toHaveLength(1);
    expect(lookupEvent(after).id).toBe(initial.id);
  });

  it('saves the containing sentence once and survives reopening the same sentence', async () => {
    const harness = renderEngine();
    openWord('address');
    expect(screen.getByTestId('save-sentence').textContent).toBe('收藏整句');
    fireEvent.click(screen.getByTestId('save-sentence'));
    const saved = savedSentenceEvent(await waitForEvents(harness.adapter, SAVED_FILTER, 1));
    expect(saved.sentence).toBe('The teacher will address the problem.');
    expect(saved.classId).toBe('class-1');
    expect(saved.materialId).toBe('material-1');
    await waitFor(() => {
      const b = screen.getByTestId('save-sentence');
      expect([b.textContent, b.getAttribute('aria-label'), b.hasAttribute('disabled')]).toEqual(['已收藏整句', '已收藏整句', true]);
    });
    fireEvent.click(screen.getByTestId('popover-close'));
    openWord('address');
    fireEvent.click(screen.getByTestId('save-sentence'));
    await waitFor(() => expect(screen.getByTestId('save-sentence').textContent).toBe('已收藏整句'));
    expect(await harness.adapter.queryMemoryEvents(SAVED_FILTER)).toHaveLength(1);
  });

  it('keeps the popover usable and surfaces errors when recording writes fail', async () => {
    const harness = createWordEngineHarness('failing');
    const failing = new FailingAdapter(harness.db, harness.dbName);
    render(
      <WordEngineProvider storage={failing} classId="class-1" materialId="material-1">
        <ClickableText text={TEXT} />
      </WordEngineProvider>,
    );
    openWord('address');
    expect(screen.getByTestId('popover-word').textContent).toBe('address');
    expect(screen.getByTestId('base-meaning').textContent).toContain(lookupWord({ word: 'address' }).dictionaryMeaning ?? '');
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByTestId('toggle-tricky'));
    await waitFor(() => {
      expect(screen.getByTestId('flag-error').textContent).toBe('标记失败，请重试');
      expect(screen.getByTestId('toggle-tricky').getAttribute('aria-pressed')).toBe('false');
      expect(screen.getByTestId('toggle-tricky')).not.toBeDisabled();
    });
    fireEvent.click(screen.getByTestId('save-sentence'));
    await waitFor(() => {
      expect(screen.getByTestId('save-error').textContent).toBe('保存失败，请重试');
      expect(screen.getByTestId('save-sentence')).not.toBeDisabled();
      expect(screen.getByTestId('save-sentence').textContent).toBe('收藏整句');
    });
    expect(await harness.adapter.queryMemoryEvents(LOOKUP_FILTER)).toHaveLength(0);
    expect(await harness.adapter.queryMemoryEvents(SAVED_FILTER)).toHaveLength(0);
  });
});
