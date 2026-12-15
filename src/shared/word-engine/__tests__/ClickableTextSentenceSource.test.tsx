import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import type { MemoryEvent } from '../../../core/storage/adapter';
import { ClickableText } from '../ClickableText';
import { WordEngineProvider } from '../WordEngineProvider';
import {
  createWordEngineHarness,
  disposeWordEngineHarnesses,
  lookupEvent,
  waitForEvents,
} from './harness';
import type { WordEngineHarness, WordLookupEvent } from './harness';

afterEach(cleanup);
afterEach(async () => {
  await disposeWordEngineHarnesses();
});

const LOOKUP_FILTER = { classId: 'class-1', materialId: 'material-1', type: 'WORD_LOOKUP' } as const;

const SOURCE = 'The teacher will address the problem in class. Then we rest.';
const FIRST_SENTENCE = 'The teacher will address the problem in class.';
const SECOND_SENTENCE = 'Then we rest.';
const QUOTE = 'address the problem';
const QUOTE_START = SOURCE.indexOf(QUOTE);
const QUOTE_END = QUOTE_START + QUOTE.length;
const BEFORE = SOURCE.slice(0, QUOTE_START);
const AFTER = SOURCE.slice(QUOTE_END);

function renderInProvider(children: ReactNode, blockId?: string): WordEngineHarness {
  const harness = createWordEngineHarness('clickable-sentence');
  render(
    <WordEngineProvider
      storage={harness.adapter}
      classId="class-1"
      materialId="material-1"
      blockId={blockId}
    >
      {children}
    </WordEngineProvider>,
  );
  return harness;
}

/** Render the paragraph as before / quote (inside a mark) / after slices. */
function renderSlices(blockId = 'block-slices'): WordEngineHarness {
  return renderInProvider(
    <div>
      <ClickableText text={BEFORE} sentenceSource={SOURCE} sentenceOffset={0} blockId={blockId} />
      <mark data-testid="slice-mark">
        <ClickableText
          text={QUOTE}
          sentenceSource={SOURCE}
          sentenceOffset={QUOTE_START}
          blockId={blockId}
        />
      </mark>
      <ClickableText
        text={AFTER}
        sentenceSource={SOURCE}
        sentenceOffset={QUOTE_END}
        blockId={blockId}
      />
    </div>,
    blockId,
  );
}

function clickWord(word: string): void {
  fireEvent.click(screen.getByRole('button', { name: word }));
}

/**
 * Local token offsets as rendered on the word token. `tokenStart`/`tokenEnd`
 * are part of the transient open-word payload and are not persisted on
 * WORD_LOOKUP events, so the rendered `data-token-*` attributes are the
 * observable evidence that token offsets stay local to each text slice.
 */
function localTokenOffsets(word: string): { start: number; end: number } {
  const token = screen.getByRole('button', { name: word });
  return {
    start: Number(token.getAttribute('data-token-start')),
    end: Number(token.getAttribute('data-token-end')),
  };
}

function lookupFor(events: readonly MemoryEvent[], word: string): WordLookupEvent {
  return lookupEvent(events.filter((event) => event.type === 'WORD_LOOKUP' && event.word === word));
}

describe('ClickableText sentenceSource / sentenceOffset', () => {
  it('records the whole sentence from every slice while keeping token offsets local', async () => {
    const harness = renderSlices('block-slices');
    // Capture the rendered local offsets before clicks open the popover.
    const teacherOffsets = localTokenOffsets('teacher');
    const addressOffsets = localTokenOffsets('address');
    const classOffsets = localTokenOffsets('class');
    const restOffsets = localTokenOffsets('rest');
    clickWord('teacher'); // before slice
    clickWord('address'); // inside the mark
    clickWord('class'); // after slice, still in the first sentence
    clickWord('rest'); // after slice, second sentence
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 4);

    const teacher = lookupFor(events, 'teacher');
    expect(teacher.sentence).toBe(FIRST_SENTENCE);
    expect(teacherOffsets).toEqual({
      start: SOURCE.indexOf('teacher'),
      end: SOURCE.indexOf('teacher') + 'teacher'.length,
    });
    expect(teacher.blockId).toBe('block-slices');

    const address = lookupFor(events, 'address');
    expect(address.sentence).toBe(FIRST_SENTENCE);
    expect(addressOffsets).toEqual({ start: 0, end: 'address'.length }); // local to the quote slice, not SOURCE
    expect(address.blockId).toBe('block-slices');

    const classWord = lookupFor(events, 'class');
    expect(classWord.sentence).toBe(FIRST_SENTENCE);
    expect(classOffsets).toEqual({
      start: AFTER.indexOf('class'),
      end: AFTER.indexOf('class') + 'class'.length,
    });
    expect(classWord.blockId).toBe('block-slices');

    const rest = lookupFor(events, 'rest');
    expect(rest.sentence).toBe(SECOND_SENTENCE);
    expect(restOffsets).toEqual({
      start: AFTER.indexOf('rest'),
      end: AFTER.indexOf('rest') + 'rest'.length,
    });
    expect(rest.blockId).toBe('block-slices');
  });

  it('defaults sentenceOffset to 0 when only sentenceSource is provided', async () => {
    const harness = renderInProvider(
      <ClickableText text={SOURCE} sentenceSource={SOURCE} blockId="block-default" />,
    );
    const addressOffsets = localTokenOffsets('address');
    clickWord('address');
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 1);
    const event = lookupEvent(events);
    expect(event.word).toBe('address');
    expect(event.sentence).toBe(FIRST_SENTENCE);
    expect(addressOffsets).toEqual({
      start: SOURCE.indexOf('address'),
      end: SOURCE.indexOf('address') + 'address'.length,
    });
  });

  it('keeps legacy sentence extraction when sentenceSource is omitted', async () => {
    const text = 'First sentence. The teacher will address the problem.';
    const harness = renderInProvider(<ClickableText text={text} blockId="block-legacy" />);
    const addressOffsets = localTokenOffsets('address');
    clickWord('address');
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 1);
    const event = lookupEvent(events);
    expect(event.sentence).toBe('The teacher will address the problem.');
    expect(addressOffsets).toEqual({
      start: text.indexOf('address'),
      end: text.indexOf('address') + 'address'.length,
    });
  });

  it('ignores sentenceOffset when sentenceSource is omitted', async () => {
    const text = 'The teacher will address the problem. Then we rest.';
    const thenStart = text.indexOf('Then');
    expect(thenStart).toBeGreaterThan(0);
    // With the offset wrongly applied, 12..19 would land in "Then we rest.".
    const harness = renderInProvider(
      <ClickableText text={text} sentenceOffset={thenStart} blockId="block-offset-ignored" />,
    );
    const addressOffsets = localTokenOffsets('address');
    clickWord('address');
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 1);
    const event = lookupEvent(events);
    expect(event.sentence).toBe('The teacher will address the problem.');
    expect(addressOffsets).toEqual({
      start: text.indexOf('address'),
      end: text.indexOf('address') + 'address'.length,
    });
  });

  it('keeps abbreviations and decimals intact across slice offsets', async () => {
    const source = 'Mr. Smith paid 3.5 dollars. Then he left.';
    const quote = 'paid 3.5 dollars.';
    const quoteStart = source.indexOf(quote);
    const quoteEnd = quoteStart + quote.length;
    const harness = renderInProvider(
      <div>
        <ClickableText
          text={source.slice(0, quoteStart)}
          sentenceSource={source}
          sentenceOffset={0}
        />
        <mark>
          <ClickableText
            text={quote}
            sentenceSource={source}
            sentenceOffset={quoteStart}
          />
        </mark>
        <ClickableText
          text={source.slice(quoteEnd)}
          sentenceSource={source}
          sentenceOffset={quoteEnd}
        />
      </div>,
    );
    const paidOffsets = localTokenOffsets('paid');
    clickWord('paid');
    clickWord('left');
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 2);
    expect(lookupFor(events, 'paid').sentence).toBe('Mr. Smith paid 3.5 dollars.');
    expect(paidOffsets).toEqual({ start: 0, end: 'paid'.length }); // local to the quote slice
    expect(lookupFor(events, 'left').sentence).toBe('Then he left.');
  });

  it('applies sentenceSource on keyboard activation and falls back to the provider blockId', async () => {
    const harness = renderInProvider(
      <ClickableText text={QUOTE} sentenceSource={SOURCE} sentenceOffset={QUOTE_START} />,
      'provider-block',
    );
    const addressOffsets = localTokenOffsets('address');
    fireEvent.keyDown(screen.getByRole('button', { name: 'address' }), { key: 'Enter' });
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 1);
    const event = lookupEvent(events);
    expect(event.word).toBe('address');
    expect(event.sentence).toBe(FIRST_SENTENCE);
    expect(addressOffsets).toEqual({ start: 0, end: 'address'.length });
    expect(event.blockId).toBe('provider-block');
  });
});
