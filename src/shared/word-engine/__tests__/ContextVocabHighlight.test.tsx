import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ContextVocabItem } from '../../../core/schema/common';
import { ClickableText } from '../ClickableText';
import { WordEngineProvider } from '../WordEngineProvider';
import { createWordEngineHarness, disposeWordEngineHarnesses } from './harness';

afterEach(cleanup);
afterEach(async () => {
  await disposeWordEngineHarnesses();
});

const DEFAULT_TEXT = 'Our destination is a quiet village near the address.';
const BASE_CLASS = 'cursor-pointer rounded px-0.5 hover:bg-amber-100 focus:bg-amber-100 focus:outline-none';

const VOCAB: ContextVocabItem[] = [
  { word: 'destination', lemma: 'destination', contextMeaning: '目的地', isFamiliarWordNewMeaning: false },
  { word: 'address', lemma: 'address', contextMeaning: '处理（问题）', isFamiliarWordNewMeaning: true },
];

interface SetupOptions {
  text?: string;
  contextVocab?: ContextVocabItem[];
  highlightContextVocab?: boolean;
}

function renderEngine(options: SetupOptions = {}): void {
  const harness = createWordEngineHarness('vocab-highlight');
  render(
    <WordEngineProvider
      storage={harness.adapter}
      classId="class-1"
      materialId="material-1"
      contextVocab={options.contextVocab}
      highlightContextVocab={options.highlightContextVocab}
    >
      <ClickableText text={options.text ?? DEFAULT_TEXT} />
    </WordEngineProvider>,
  );
}

function token(name: string): HTMLElement {
  return screen.getByRole('button', { name });
}

function expectUnmarked(element: HTMLElement): void {
  expect(element.dataset.contextVocab).toBeUndefined();
  expect(element.dataset.familiar).toBeUndefined();
  expect(element.className).toBe(BASE_CLASS);
}

describe('ClickableText context-vocab highlighting', () => {
  it('marks matched tokens with a soft sky underline and leaves non-matches untouched', () => {
    renderEngine({ contextVocab: VOCAB });

    const destination = token('destination');
    expect(destination.dataset.contextVocab).toBe('true');
    expect(destination.dataset.familiar).toBeUndefined();
    expect(destination.className).toContain('underline');
    expect(destination.className).toContain('decoration-sky-400');
    expect(destination.className).toContain('decoration-2');
    expect(destination.className).toContain('underline-offset-4');
    expect(destination.className).toContain('cursor-pointer');
    expect(destination.className).not.toContain('decoration-amber-500');
    expect(destination.className).not.toContain('decoration-dashed');

    for (const word of ['Our', 'is', 'quiet', 'village', 'near', 'the']) {
      expectUnmarked(token(word));
    }
  });

  it('marks familiar-word-new-meaning matches with an amber dashed underline', () => {
    renderEngine({ contextVocab: VOCAB });

    const address = token('address');
    expect(address.dataset.contextVocab).toBe('true');
    expect(address.dataset.familiar).toBe('true');
    expect(address.className).toContain('underline');
    expect(address.className).toContain('decoration-amber-500');
    expect(address.className).toContain('decoration-dashed');
    expect(address.className).not.toContain('decoration-sky-400');
    expect(address.className).toContain('cursor-pointer');
  });

  it('matches inflected tokens through their lemma', () => {
    renderEngine({ text: 'Many destinations attract tourists.', contextVocab: VOCAB });

    const destinations = token('destinations');
    expect(destinations.dataset.contextVocab).toBe('true');
    expect(destinations.dataset.familiar).toBeUndefined();
    expect(destinations.className).toContain('decoration-sky-400');
    expectUnmarked(token('Many'));
    expectUnmarked(token('attract'));
  });

  it('matches a capitalized token against the lowercase entry and a blank lemma through its word', () => {
    const vocab: ContextVocabItem[] = [
      { word: 'destination', lemma: '', contextMeaning: '目的地', isFamiliarWordNewMeaning: false },
    ];
    renderEngine({ text: 'Destination is far.', contextVocab: vocab });
    expect(token('Destination').dataset.contextVocab).toBe('true');
    expect(token('Destination').className).toContain('decoration-sky-400');
  });

  it('does not mark tokens when highlightContextVocab is false', () => {
    renderEngine({ contextVocab: VOCAB, highlightContextVocab: false });
    for (const word of ['destination', 'address', 'village']) {
      expectUnmarked(token(word));
    }
  });

  it('does not mark tokens when no contextVocab is supplied', () => {
    renderEngine();
    for (const word of ['destination', 'address', 'village']) {
      expectUnmarked(token(word));
    }
  });

  it('leaves tokens untouched when rendered outside a provider', () => {
    render(<ClickableText text="Our destination is far." />);
    expectUnmarked(token('destination'));
    expectUnmarked(token('Our'));
  });

  it('preserves text content, token count and offsets while highlighting', () => {
    const text = 'Our destination is a quiet village near the address.';
    renderEngine({ text, contextVocab: VOCAB });

    expect(screen.getByTestId('clickable-text').textContent).toBe(text);
    const tokens = screen.getAllByTestId('word-token');
    expect(tokens).toHaveLength(9);
    for (const element of tokens) {
      const word = element.dataset.word ?? '';
      const start = Number(element.dataset.tokenStart);
      const end = Number(element.dataset.tokenEnd);
      expect(element.textContent).toBe(word);
      expect(text.slice(start, end)).toBe(word);
      expect(element.getAttribute('role')).toBe('button');
      expect(element.getAttribute('tabindex')).toBe('0');
    }
    const destination = token('destination');
    expect(destination.dataset.tokenStart).toBe('4');
    expect(destination.dataset.tokenEnd).toBe('15');
    expect(token('address').dataset.tokenStart).toBe('44');
    expect(token('address').dataset.tokenEnd).toBe('51');
  });

  it('keeps click-to-lookup working on highlighted tokens', () => {
    renderEngine({ contextVocab: VOCAB });

    fireEvent.click(token('destination'));
    expect(screen.getByTestId('word-engine-popover')).toBeInTheDocument();
    expect(screen.getByTestId('popover-word').textContent).toBe('destination');
    expect(screen.getByTestId('context-meaning').textContent).toContain('目的地');
    expect(screen.queryByTestId('familiar-badge')).toBeNull();
    expect(screen.queryByTestId('popover-add-vocab')).toBeNull();
  });
});
