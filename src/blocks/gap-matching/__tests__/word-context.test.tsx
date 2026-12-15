import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { MemoryEvent } from '../../../core/storage/adapter';
import { WordEngineProvider } from '../../../shared/word-engine';
import {
  createWordEngineHarness,
  disposeWordEngineHarnesses,
  lookupEvent,
  waitForEvents,
} from '../../../shared/word-engine/__tests__/harness';
import type { WordEngineHarness, WordLookupEvent } from '../../../shared/word-engine/__tests__/harness';
import { GapMatchingTeachView } from '../TeachView';
import { OPTION_B, OPTION_C, teachProps } from './fixtures';

afterEach(cleanup);
afterEach(async () => {
  await disposeWordEngineHarnesses();
});

const LOOKUP_FILTER = {
  classId: 'class-1',
  materialId: 'material-1',
  type: 'WORD_LOOKUP',
} as const;

const S1 = 'However, the benefits of reading are clear.';
const S3 = 'Many students still prefer screens.';
const T1 = 'In addition, teachers report better focus.';
const T3 = 'Therefore, the school keeps a quiet reading hour.';

function renderTeach(): WordEngineHarness {
  const harness = createWordEngineHarness('gap-context');
  render(
    <WordEngineProvider
      storage={harness.adapter}
      classId="class-1"
      materialId="material-1"
      blockId="gap-block-1"
    >
      <GapMatchingTeachView {...teachProps()} />
    </WordEngineProvider>,
  );
  return harness;
}

function selectGap(gapId: string, label: string): void {
  fireEvent.change(screen.getByTestId(`gap-select-${gapId}`), { target: { value: label } });
}

function clickWord(scope: HTMLElement, word: string): void {
  fireEvent.click(within(scope).getByRole('button', { name: word }));
}

function lookupFor(events: readonly MemoryEvent[], word: string): WordLookupEvent {
  return lookupEvent(events.filter((event) => event.type === 'WORD_LOOKUP' && event.word === word));
}

describe('gap-matching real word-engine context', () => {
  it('resolves preview words with the selected option sentence, not the surrounding paragraph sentence', async () => {
    const harness = renderTeach();
    selectGap('gap-1', 'C');
    const preview = screen.getByTestId('gap-preview-gap-1');

    clickWord(preview, 'aloud');
    clickWord(preview, 'remember');
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 2);

    for (const word of ['aloud', 'remember']) {
      const event = lookupFor(events, word);
      expect(event.sentence).toBe(OPTION_C);
      expect(event.blockId).toBe('gap-block-1');
    }
  });

  it('resolves paragraph words before and after a selected gap with complete sentences', async () => {
    const harness = renderTeach();
    selectGap('gap-1', 'C');
    const p1 = screen.getByTestId('gap-paragraph-p1');

    clickWord(p1, 'benefits');
    clickWord(p1, 'prefer');
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 2);

    expect(lookupFor(events, 'benefits').sentence).toBe(S1);
    expect(lookupFor(events, 'prefer').sentence).toBe(S3);
    expect(lookupFor(events, 'prefer').blockId).toBe('gap-block-1');
  });

  it('keeps preview and post-gap offsets in sync after changing the selection', async () => {
    const harness = renderTeach();
    selectGap('gap-1', 'C');
    selectGap('gap-1', 'B');
    const preview = screen.getByTestId('gap-preview-gap-1');
    const p1 = screen.getByTestId('gap-paragraph-p1');

    // "However" in the preview must resolve to option B's sentence — with a
    // stale offset it would resolve to the paragraph's first sentence.
    clickWord(preview, 'However');
    clickWord(preview, 'concentrate');
    // A word after the gap must still sit in its own sentence with the new fill.
    clickWord(p1, 'prefer');
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 3);

    expect(lookupFor(events, 'However').sentence).toBe(OPTION_B);
    expect(lookupFor(events, 'concentrate').sentence).toBe(OPTION_B);
    expect(lookupFor(events, 'prefer').sentence).toBe(S3);
  });

  it('keeps complete sentence context for words inside and outside signal marks', async () => {
    const harness = renderTeach();
    selectGap('gap-1', 'C');
    selectGap('gap-2', 'E');
    fireEvent.click(screen.getByTestId('gap-signals-toggle'));

    const p1 = screen.getByTestId('gap-paragraph-p1');
    const p2 = screen.getByTestId('gap-paragraph-p2');
    const p1Marks = within(p1).getAllByTestId('cohesion-signal');
    const p2Marks = within(p2).getAllByTestId('cohesion-signal');
    expect(p1Marks.map((mark) => mark.textContent)).toEqual(['However']);
    expect(p2Marks.map((mark) => mark.textContent)).toEqual(['In addition', 'Therefore']);

    // Inside a mark and in the unmarked runs beside it.
    clickWord(p1Marks[0] as HTMLElement, 'However');
    clickWord(p1, 'benefits');
    clickWord(p1, 'prefer');
    clickWord(p2Marks[0] as HTMLElement, 'addition');
    clickWord(p2, 'focus');
    clickWord(p2Marks[1] as HTMLElement, 'Therefore');
    clickWord(p2, 'school');
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 7);

    expect(lookupFor(events, 'However').sentence).toBe(S1);
    expect(lookupFor(events, 'benefits').sentence).toBe(S1);
    expect(lookupFor(events, 'prefer').sentence).toBe(S3);
    expect(lookupFor(events, 'addition').sentence).toBe(T1);
    expect(lookupFor(events, 'focus').sentence).toBe(T1);
    expect(lookupFor(events, 'Therefore').sentence).toBe(T3);
    expect(lookupFor(events, 'school').sentence).toBe(T3);
  });

  it('resolves option-text words against the option sentence', async () => {
    const harness = renderTeach();
    const optionB = screen.getByTestId('gap-option-B');

    clickWord(optionB, 'concentrate');
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 1);

    const event = lookupEvent(events);
    expect(event.word).toBe('concentrate');
    expect(event.sentence).toBe(OPTION_B);
    expect(event.blockId).toBe('gap-block-1');
  });

  it('resolves a marked word inside the preview to the preview sentence and its own offset', async () => {
    const harness = renderTeach();
    selectGap('gap-1', 'B');
    fireEvent.click(screen.getByTestId('gap-signals-toggle'));

    const preview = screen.getByTestId('gap-preview-gap-1');
    const previewMark = within(preview).getByTestId('cohesion-signal');
    expect(previewMark.textContent).toBe('However');

    clickWord(previewMark, 'However');
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 1);

    // Offset 0 would wrongly resolve to the paragraph's "However, ..."; the
    // preview mark must map to the gap position inside the gap-filled paragraph.
    expect(lookupEvent(events).sentence).toBe(OPTION_B);
  });
});
