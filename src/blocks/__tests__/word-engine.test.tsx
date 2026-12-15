import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { MemoryEvent } from '../../core/storage/adapter';
import { WordEngineProvider } from '../../shared/word-engine';
import {
  createWordEngineHarness,
  disposeWordEngineHarnesses,
  lookupEvent,
  waitForEvents,
} from '../../shared/word-engine/__tests__/harness';
import type { WordEngineHarness, WordLookupEvent } from '../../shared/word-engine/__tests__/harness';
import {
  CHOICE_P1_PLAIN,
  CHOICE_P2_PLAIN,
  CHOICE_P3_PLAIN,
  CLASS_ID,
  FILL_P1_PLAIN,
  FILL_P2_PLAIN,
  FILL_P3_PLAIN,
  GAP_OPTION_C,
  MATERIAL_ID,
  choiceBlock,
  fillBlock,
  gapBlock,
  readingBlock,
  teachProps,
} from './fixtures';
import { corePlugin } from './helpers';

afterEach(cleanup);
afterEach(async () => {
  await disposeWordEngineHarnesses();
});

const LOOKUP_FILTER = {
  classId: CLASS_ID,
  materialId: MATERIAL_ID,
  type: 'WORD_LOOKUP',
} as const;

function renderInProvider(harness: WordEngineHarness, ui: ReactElement): void {
  render(
    <WordEngineProvider
      storage={harness.adapter}
      classId={CLASS_ID}
      materialId={MATERIAL_ID}
      blockId="provider-default-block"
    >
      {ui}
    </WordEngineProvider>,
  );
}

function clickWord(scope: HTMLElement, word: string): void {
  fireEvent.click(within(scope).getByRole('button', { name: word }));
}

function lookupFor(events: readonly MemoryEvent[], word: string): WordLookupEvent {
  return lookupEvent(events.filter((event) => event.type === 'WORD_LOOKUP' && event.word === word));
}

describe('core TeachViews against the real word engine', () => {
  it('resolves reading passage, stem and option words with their own sentence context', async () => {
    const harness = createWordEngineHarness('shared-reading');
    const TeachView = corePlugin('reading_mcq').TeachView;
    renderInProvider(harness, <TeachView {...teachProps(readingBlock)} />);

    const passage = screen.getByTestId('reading-passage');
    clickWord(passage, 'vegetables');
    clickWord(passage, 'garden');
    clickWord(screen.getByTestId('stem-q-1'), 'students');
    clickWord(screen.getByTestId('reading-option-q-1-B'), 'market');

    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 4);
    expect(lookupFor(events, 'vegetables').sentence).toBe(
      'Students at River High School plant vegetables every spring.',
    );
    expect(lookupFor(events, 'garden').sentence).toBe(
      'They take care of the garden after class.',
    );
    expect(lookupFor(events, 'students').sentence).toBe('What do the students do every spring?');
    expect(lookupFor(events, 'market').sentence).toBe('They sell vegetables at the market.');
    for (const word of ['vegetables', 'garden', 'students', 'market']) {
      expect(lookupFor(events, word).blockId).toBe('reading-block-1');
    }
    expect(screen.getByTestId('word-engine-popover')).toBeInTheDocument();
    expect(screen.getByTestId('popover-word')).toHaveTextContent('market');
  });

  it('resolves gap paragraph words before/after a gap and the selected preview sentence', async () => {
    const harness = createWordEngineHarness('shared-gap');
    const TeachView = corePlugin('gap_matching').TeachView;
    renderInProvider(harness, <TeachView {...teachProps(gapBlock)} />);

    fireEvent.change(screen.getByTestId('gap-select-gap-1'), { target: { value: 'C' } });
    const p1 = screen.getByTestId('gap-paragraph-p1');
    clickWord(p1, 'benefits');
    clickWord(p1, 'prefer');
    clickWord(screen.getByTestId('gap-preview-gap-1'), 'aloud');

    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 3);
    expect(lookupFor(events, 'benefits').sentence).toBe(
      'However, the benefits of reading are clear.',
    );
    expect(lookupFor(events, 'prefer').sentence).toBe('Many students still prefer screens.');
    expect(lookupFor(events, 'aloud').sentence).toBe(GAP_OPTION_C);
    for (const word of ['benefits', 'prefer', 'aloud']) {
      expect(lookupFor(events, word).blockId).toBe('gap-block-1');
    }
    expect(screen.getByTestId('popover-word')).toHaveTextContent('aloud');
  });

  it('resolves choice paragraph words with the placeholder-filled sentence', async () => {
    const harness = createWordEngineHarness('shared-choice');
    const TeachView = corePlugin('inline_choice').TeachView;
    renderInProvider(harness, <TeachView {...teachProps(choiceBlock)} />);

    clickWord(screen.getByTestId('choice-paragraph-p1'), 'speech');
    clickWord(screen.getByTestId('choice-paragraph-p2'), 'proud');
    clickWord(screen.getByTestId('choice-paragraph-p3'), 'growth');

    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 3);
    expect(lookupFor(events, 'speech').sentence).toBe(CHOICE_P1_PLAIN);
    expect(lookupFor(events, 'proud').sentence).toBe(CHOICE_P2_PLAIN);
    expect(lookupFor(events, 'growth').sentence).toBe(CHOICE_P3_PLAIN);
    for (const word of ['speech', 'proud', 'growth']) {
      expect(lookupFor(events, word).blockId).toBe('choice-block-1');
    }
    expect(screen.getByTestId('popover-word')).toHaveTextContent('growth');
  });

  it('resolves fill paragraph words with the placeholder-filled sentence', async () => {
    const harness = createWordEngineHarness('shared-fill');
    const TeachView = corePlugin('inline_fill').TeachView;
    renderInProvider(harness, <TeachView {...teachProps(fillBlock)} />);

    clickWord(screen.getByTestId('fill-paragraph-p1'), 'yesterday');
    clickWord(screen.getByTestId('fill-paragraph-p2'), 'homework');
    clickWord(screen.getByTestId('fill-paragraph-p3'), 'proud');

    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 3);
    expect(lookupFor(events, 'yesterday').sentence).toBe(FILL_P1_PLAIN);
    expect(lookupFor(events, 'homework').sentence).toBe(FILL_P2_PLAIN);
    expect(lookupFor(events, 'proud').sentence).toBe(FILL_P3_PLAIN);
    for (const word of ['yesterday', 'homework', 'proud']) {
      expect(lookupFor(events, word).blockId).toBe('fill-block-1');
    }
    expect(screen.getByTestId('popover-word')).toHaveTextContent('proud');
  });
});
