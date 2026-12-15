import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import * as wordEngine from '..';
import { lookupWord } from '../../../core/services/dict/lookup';
import { ClickableText } from '../ClickableText';
import { WordEngineProvider } from '../WordEngineProvider';
import {
  createWordEngineHarness,
  disposeWordEngineHarnesses,
  lookupEvent,
  waitForEvents,
} from './harness';
import type { WordEngineHarness } from './harness';

afterEach(cleanup);
afterEach(async () => {
  await disposeWordEngineHarnesses();
});

const LOOKUP_FILTER = { classId: 'class-1', materialId: 'material-1', type: 'WORD_LOOKUP' } as const;

interface RenderOptions {
  blockId?: string;
  textBlockId?: string;
  enabled?: boolean;
}

function renderInProvider(text: string, options: RenderOptions = {}): WordEngineHarness {
  const harness = createWordEngineHarness('click');
  render(
    <WordEngineProvider
      storage={harness.adapter}
      classId="class-1"
      materialId="material-1"
      blockId={options.blockId}
      enabled={options.enabled}
    >
      <ClickableText text={text} blockId={options.textBlockId} />
    </WordEngineProvider>,
  );
  return harness;
}

function tokenNames(): (string | null)[] {
  return screen.getAllByTestId('word-token').map((el) => el.getAttribute('data-word'));
}

describe('ClickableText', () => {
  it('renders the original text character for character', () => {
    const text = "Hello, world!  It's a well-known fact.\nNew line — with “quotes” and 123.";
    render(<ClickableText text={text} />);
    expect(screen.getByTestId('clickable-text').textContent).toBe(text);
  });

  it('wraps only word tokens as focusable buttons and keeps punctuation outside', () => {
    const text = "Hello, world!  It's a well-known fact.";
    render(<ClickableText text={text} />);
    expect(tokenNames()).toEqual(['Hello', 'world', "It's", 'a', 'well-known', 'fact']);
    for (const token of screen.getAllByTestId('word-token')) {
      expect(token.getAttribute('role')).toBe('button');
      expect(token.tabIndex).toBe(0);
    }
    expect(screen.getByTestId('clickable-text').textContent).toBe(text);
  });

  it('keeps apostrophes and hyphens inside tokens and records exact offsets', () => {
    const text = "First, don't stop: it's a well-known teacher's duty!\nSecond line?";
    render(<ClickableText text={text} />);
    expect(tokenNames()).toEqual([
      'First', "don't", 'stop', "it's", 'a', 'well-known', "teacher's", 'duty', 'Second', 'line',
    ]);
    let previousEnd = -1;
    for (const token of screen.getAllByTestId('word-token')) {
      const word = token.getAttribute('data-word') ?? '';
      const start = Number(token.getAttribute('data-token-start'));
      const end = Number(token.getAttribute('data-token-end'));
      expect(text.slice(start, end)).toBe(word);
      expect(end - start).toBe(word.length);
      expect(start).toBeGreaterThan(previousEnd);
      previousEnd = end;
    }
  });

  it('accepts curly apostrophes inside tokens', () => {
    render(<ClickableText text="The teacher’s book is new." />);
    expect(tokenNames()).toEqual(['The', 'teacher’s', 'book', 'is', 'new']);
    expect(screen.getByTestId('clickable-text').textContent).toBe('The teacher’s book is new.');
  });

  it('produces no tokens for numbers and punctuation but preserves the text', () => {
    const text = '12345 — ... !? 3.14';
    render(<ClickableText text={text} />);
    expect(screen.queryAllByTestId('word-token')).toHaveLength(0);
    expect(screen.getByTestId('clickable-text').textContent).toBe(text);
  });

  it('renders empty text without tokens', () => {
    render(<ClickableText text="" />);
    expect(screen.getByTestId('clickable-text').textContent).toBe('');
    expect(screen.queryAllByTestId('word-token')).toHaveLength(0);
  });

  it('forwards as, className and aria-label props', () => {
    const { rerender } = render(
      <ClickableText as="p" className="prose" aria-label="短文" text="Hi there." />,
    );
    const container = screen.getByTestId('clickable-text');
    expect(container.tagName).toBe('P');
    expect(container.className).toBe('prose');
    expect(container.getAttribute('aria-label')).toBe('短文');
    rerender(<ClickableText ariaLabel="备选标签" text="Hi there." />);
    const next = screen.getByTestId('clickable-text');
    expect(next.tagName).toBe('SPAN');
    expect(next.getAttribute('aria-label')).toBe('备选标签');
  });

  it('is a safe no-op when rendered without a provider', () => {
    const { container } = render(<ClickableText text="Click address and cover." />);
    fireEvent.click(screen.getByRole('button', { name: 'address' }));
    fireEvent.keyDown(screen.getByRole('button', { name: 'cover' }), { key: 'Enter' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(container.textContent).toBe('Click address and cover.');
  });

  it('opens the popover and records the containing sentence for a clicked word', async () => {
    const harness = renderInProvider(
      "The teacher's well-known address is here. Don't forget it!",
    );
    fireEvent.click(screen.getByRole('button', { name: 'address' }));
    expect(screen.getByTestId('word-engine-popover')).toBeInTheDocument();
    expect(screen.getByTestId('popover-word').textContent).toBe('address');
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 1);
    const event = lookupEvent(events);
    expect(event.word).toBe('address');
    expect(event.lemma).toBe('address');
    expect(event.sentence).toBe("The teacher's well-known address is here.");
    expect(event.classId).toBe('class-1');
    expect(event.materialId).toBe('material-1');
  });

  it('resolves an irregular past form (felt -> feel) from the real dictionary', async () => {
    const harness = renderInProvider('First sentence. He felt tired after the long run.');
    fireEvent.click(screen.getByRole('button', { name: 'felt' }));
    expect(screen.getByTestId('popover-word').textContent).toBe('felt');
    const expected = lookupWord({ word: 'felt' });
    expect(expected.found).toBe(true);
    expect(expected.lemma).toBe('feel');
    const meaning = expected.baseMeaning ?? expected.dictionaryMeaning ?? '';
    expect(meaning.length).toBeGreaterThan(0);
    expect(screen.getByTestId('base-meaning').textContent).toContain(meaning);
    const event = lookupEvent(await waitForEvents(harness.adapter, LOOKUP_FILTER, 1));
    expect(event.word).toBe('felt');
    expect(event.lemma).toBe('feel');
    expect(event.sentence).toBe('He felt tired after the long run.');
  });

  it('resolves a plural form (addresses -> address) from the real dictionary', async () => {
    const harness = renderInProvider('She addresses the problem in class.');
    fireEvent.click(screen.getByRole('button', { name: 'addresses' }));
    expect(screen.getByTestId('popover-word').textContent).toBe('addresses');
    const expected = lookupWord({ word: 'addresses' });
    expect(expected.found).toBe(true);
    expect(expected.lemma).toBe('address');
    const event = lookupEvent(await waitForEvents(harness.adapter, LOOKUP_FILTER, 1));
    expect(event.word).toBe('addresses');
    expect(event.lemma).toBe('address');
    expect(event.sentence).toBe('She addresses the problem in class.');
  });

  it('opens on Enter and Space but not on other keys', () => {
    renderInProvider('The teacher will address the problem.');
    const token = screen.getByRole('button', { name: 'address' });
    expect(fireEvent.keyDown(token, { key: 'a' })).toBe(true);
    expect(screen.queryByTestId('word-engine-popover')).toBeNull();
    expect(fireEvent.keyDown(token, { key: 'Enter' })).toBe(false);
    expect(screen.getByTestId('popover-word').textContent).toBe('address');
    fireEvent.click(screen.getByTestId('popover-close'));
    expect(screen.queryByTestId('word-engine-popover')).toBeNull();
    expect(fireEvent.keyDown(token, { key: ' ' })).toBe(false);
    expect(screen.getByTestId('popover-word').textContent).toBe('address');
  });

  it('uses the ClickableText blockId over the provider default', async () => {
    const harness = renderInProvider('The teacher will address the problem.', {
      blockId: 'block-provider',
      textBlockId: 'block-text',
    });
    fireEvent.click(screen.getByRole('button', { name: 'address' }));
    const event = lookupEvent(await waitForEvents(harness.adapter, LOOKUP_FILTER, 1));
    expect(event.blockId).toBe('block-text');
  });

  it('falls back to the provider blockId when ClickableText has none', async () => {
    const harness = renderInProvider('The teacher will address the problem.', {
      blockId: 'block-provider',
    });
    fireEvent.click(screen.getByRole('button', { name: 'address' }));
    const event = lookupEvent(await waitForEvents(harness.adapter, LOOKUP_FILTER, 1));
    expect(event.blockId).toBe('block-provider');
  });

  it('does not open or record when the provider is disabled', async () => {
    const harness = renderInProvider('The teacher will address the problem.', { enabled: false });
    fireEvent.click(screen.getByRole('button', { name: 'address' }));
    expect(screen.queryByTestId('word-engine-popover')).toBeNull();
    await waitForEvents(harness.adapter, LOOKUP_FILTER, 0);
  });

  it('exports the public word-engine surface from the barrel', () => {
    expect(typeof wordEngine.WordEngineProvider).toBe('function');
    expect(typeof wordEngine.useWordEngine).toBe('function');
    expect(typeof wordEngine.ClickableText).toBe('function');
    expect(typeof wordEngine.extractSentenceAt).toBe('function');
    expect(typeof wordEngine.computePopoverPosition).toBe('function');
    expect(wordEngine.POPOVER_WIDTH).toBe(320);
    expect(wordEngine.POPOVER_ESTIMATED_HEIGHT).toBe(220);
    expect(wordEngine.POPOVER_MARGIN).toBe(8);
    expect(wordEngine.POPOVER_GAP).toBe(8);
  });
});
