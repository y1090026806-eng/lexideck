import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { NOT_FOUND_MESSAGE } from '../../../core/services/dict/types';
import type { MemoryQueryFilter } from '../../../core/storage/adapter';
import type { ContextVocabItem } from '../../../core/schema/common';
import { ClickableText } from '../ClickableText';
import {
  POPOVER_ESTIMATED_HEIGHT,
  POPOVER_MARGIN,
  POPOVER_WIDTH,
  computePopoverPosition,
} from '../popover-position';
import { WordEngineProvider } from '../WordEngineProvider';
import {
  createWordEngineHarness,
  disposeWordEngineHarnesses,
  lookupEvent,
  waitForEvents,
  type WordEngineHarness,
} from './harness';

afterEach(cleanup);
afterEach(async () => {
  await disposeWordEngineHarnesses();
});

const LOOKUP_FILTER: MemoryQueryFilter = { classId: 'class-1', materialId: 'material-1', type: 'WORD_LOOKUP' };
const TEXT = 'The teacher will address the problem. Then she will cover the topic.';

function renderEngine(children: ReactNode): WordEngineHarness {
  const harness = createWordEngineHarness('recording');
  render(
    <WordEngineProvider storage={harness.adapter} classId="class-1" materialId="material-1">
      {children}
    </WordEngineProvider>,
  );
  return harness;
}

function renderText(text: string, contextVocab?: ContextVocabItem[]): WordEngineHarness {
  const harness = createWordEngineHarness('recording');
  render(
    <WordEngineProvider
      storage={harness.adapter}
      classId="class-1"
      materialId="material-1"
      contextVocab={contextVocab}
    >
      <ClickableText text={text} />
    </WordEngineProvider>,
  );
  return harness;
}

function openWord(word: string): void {
  fireEvent.click(screen.getByRole('button', { name: word }));
}

function closePopover(): void {
  fireEvent.click(screen.getByTestId('popover-close'));
}

function mockRect(element: Element, left: number, top: number, width: number, height: number): void {
  const rect: DOMRect = {
    left, top, right: left + width, bottom: top + height, width, height, x: left, y: top,
    toJSON: () => ({}),
  };
  Object.defineProperty(element, 'getBoundingClientRect', { configurable: true, value: () => rect });
}

describe('WordEngine recording integration', () => {
  it('restores the recorded tricky flag when the same word is reopened within the window', async () => {
    const harness = renderEngine(<ClickableText text={TEXT} />);
    openWord('address');
    const initial = lookupEvent(await waitForEvents(harness.adapter, LOOKUP_FILTER, 1));
    expect(initial.flaggedAsTricky).toBe(false);
    fireEvent.click(screen.getByTestId('toggle-tricky'));
    await waitFor(async () => {
      const latest = await harness.adapter.queryMemoryEvents({ ...LOOKUP_FILTER, lemma: 'address' });
      expect(lookupEvent(latest).flaggedAsTricky).toBe(true);
    });
    await waitFor(() => expect(screen.getByTestId('toggle-tricky').getAttribute('aria-pressed')).toBe('true'));
    closePopover();
    openWord('address');
    await waitFor(() => {
      expect(screen.getByTestId('toggle-tricky').getAttribute('aria-pressed')).toBe('true');
      expect(screen.getByTestId('toggle-tricky').getAttribute('aria-label')).toBe('取消标为熟词生义');
    });
    const events = await harness.adapter.queryMemoryEvents(LOOKUP_FILTER);
    expect(events).toHaveLength(1);
    expect(lookupEvent(events).id).toBe(initial.id);
    expect(lookupEvent(events).flaggedAsTricky).toBe(true);
  });

  it("records each ClickableText block's own blockId", async () => {
    const harness = renderEngine(
      <>
        <ClickableText text="The teacher will address the problem." blockId="block-a" />
        <ClickableText text="Then she will cover the topic." blockId="block-b" />
      </>,
    );
    openWord('address');
    openWord('cover');
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 2);
    const pairs: [string, string][] = [];
    for (const event of events) {
      if (event.type === 'WORD_LOOKUP') {
        pairs.push([event.lemma, event.blockId]);
      }
    }
    const blockByLemma = new Map(pairs);
    expect(blockByLemma.get('address')).toBe('block-a');
    expect(blockByLemma.get('cover')).toBe('block-b');
    expect(blockByLemma.size).toBe(2);
  });

  it('records the contextVocab context meaning on the lookup event', async () => {
    const contextVocab: ContextVocabItem[] = [
      {
        word: 'address',
        lemma: 'address',
        contextMeaning: '处理（问题）',
        baseMeaning: '地址；演说',
        isFamiliarWordNewMeaning: true,
      },
    ];
    const harness = renderText(TEXT, contextVocab);
    openWord('address');
    const event = lookupEvent(await waitForEvents(harness.adapter, LOOKUP_FILTER, 1));
    expect(event.word).toBe('address');
    expect(event.lemma).toBe('address');
    expect(event.contextMeaning).toBe('处理（问题）');
    expect(event.sentence).toBe('The teacher will address the problem.');
    expect(event.flaggedAsTricky).toBe(false);
  });

  it('records an unknown word honestly so the fallback can be tracked', async () => {
    const harness = renderText('This is zzzz here.');
    openWord('zzzz');
    expect(screen.getByTestId('not-found').textContent).toBe(NOT_FOUND_MESSAGE);
    const event = lookupEvent(await waitForEvents(harness.adapter, LOOKUP_FILTER, 1));
    expect(event.word).toBe('zzzz');
    expect(event.lemma).toBe('zzzz');
    expect(event.flaggedAsTricky).toBe(false);
    expect(event.contextMeaning).toBeUndefined();
    expect(event.sentence).toBe('This is zzzz here.');
  });

  it('reuses one event when the same word is clicked again within the dedupe window', async () => {
    const harness = renderText(TEXT);
    openWord('address');
    const first = lookupEvent(await waitForEvents(harness.adapter, LOOKUP_FILTER, 1));
    closePopover();
    openWord('address');
    // The second lookup record is fire-and-forget from the UI: let it settle.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    const events = await harness.adapter.queryMemoryEvents(LOOKUP_FILTER);
    expect(events).toHaveLength(1);
    expect(lookupEvent(events).id).toBe(first.id);
  });

  it('keeps the popover inside the viewport for corner anchors and mounts no canvas', () => {
    renderEngine(<ClickableText text={TEXT} />);
    mockRect(screen.getByRole('button', { name: 'address' }), 1010, 750, 10, 16);
    openWord('address');
    const expected = computePopoverPosition(
      { left: 1010, top: 750, right: 1020, bottom: 766, width: 10, height: 16 },
      { width: window.innerWidth, height: window.innerHeight },
    );
    const el = screen.getByTestId('word-engine-popover');
    expect(expected.placement).toBe('above');
    expect(el.style.position).toBe('fixed');
    expect(el.getAttribute('data-placement')).toBe('above');
    expect(el.style.left).toBe(`${expected.left}px`);
    expect(el.style.top).toBe(`${expected.top}px`);
    const left = Number.parseFloat(el.style.left);
    const top = Number.parseFloat(el.style.top);
    const width = Number.parseFloat(el.style.width);
    expect(width).toBeLessThanOrEqual(POPOVER_WIDTH);
    expect(left).toBeGreaterThanOrEqual(POPOVER_MARGIN);
    expect(left + width).toBeLessThanOrEqual(window.innerWidth - POPOVER_MARGIN);
    expect(top).toBeGreaterThanOrEqual(POPOVER_MARGIN);
    expect(top + POPOVER_ESTIMATED_HEIGHT).toBeLessThanOrEqual(window.innerHeight - POPOVER_MARGIN);
    expect(document.querySelector('canvas')).toBeNull();
    closePopover();
    // A token without a mocked rect (0x0 at the origin) also stays in bounds.
    openWord('cover');
    const plain = screen.getByTestId('word-engine-popover');
    expect(Number.parseFloat(plain.style.left)).toBe(POPOVER_MARGIN);
    expect(Number.parseFloat(plain.style.top)).toBe(POPOVER_MARGIN);
    expect(plain.getAttribute('data-placement')).toBe('below');
  });
});
