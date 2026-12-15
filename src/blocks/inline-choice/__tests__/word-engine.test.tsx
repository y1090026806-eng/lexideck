import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { MemoryEvent, MemoryQueryFilter } from '../../../core/storage/adapter';
import { WordEngineProvider } from '../../../shared/word-engine';
import {
  createWordEngineHarness,
  disposeWordEngineHarnesses,
  waitForEvents,
} from '../../../shared/word-engine/__tests__/harness';
import type { WordEngineHarness } from '../../../shared/word-engine/__tests__/harness';
import { PrintView, TeachView } from '../index';
import { makeChoiceBlock, makePrintProps, makeTeachProps } from './fixtures';

afterEach(cleanup);
afterEach(async () => {
  await disposeWordEngineHarnesses();
});

const LOOKUP_FILTER: MemoryQueryFilter = {
  classId: 'class-1',
  materialId: 'material-1',
  type: 'WORD_LOOKUP',
};

const P1_PLAIN = 'I felt ____ before the speech, but I knew it was ____ to stay calm.';
const P1_SELECTED = 'I felt nervous before the speech, but I knew it was important to stay calm.';
const P2_PLAIN = '____ I was nervous, I finished the talk and felt proud.';
const P2_SELECTED = 'Although I was nervous, I finished the talk and felt proud.';

function lookupByWord(events: readonly MemoryEvent[], word: string) {
  const match = events.find((event) => event.type === 'WORD_LOOKUP' && event.word === word);
  if (match === undefined || match.type !== 'WORD_LOOKUP') {
    throw new Error(`no WORD_LOOKUP event for ${word}`);
  }
  return match;
}

function renderTeach(harness: WordEngineHarness): void {
  render(
    <WordEngineProvider
      storage={harness.adapter}
      classId="class-1"
      materialId="material-1"
      blockId="provider-default-block"
    >
      <TeachView {...makeTeachProps()} />
    </WordEngineProvider>,
  );
}

function renderPrint(harness: WordEngineHarness): void {
  render(
    <WordEngineProvider
      storage={harness.adapter}
      classId="class-1"
      materialId="material-1"
      blockId="provider-default-block"
    >
      <PrintView {...makePrintProps({ block: makeChoiceBlock({ id: 'choice-print-block-1' }), includeAnswers: true })} />
    </WordEngineProvider>,
  );
}

describe('inline-choice ClickableText integration', () => {
  it('exposes clickable word tokens in the passage, separate from the selects', () => {
    const harness = createWordEngineHarness('choice-teach-tokens');
    renderTeach(harness);

    const p1Tokens = screen
      .getByTestId('choice-paragraph-p1')
      .querySelectorAll('[data-testid="word-token"]');
    expect(Array.from(p1Tokens).map((token) => token.textContent)).toEqual([
      'I',
      'felt',
      'before',
      'the',
      'speech',
      'but',
      'I',
      'knew',
      'it',
      'was',
      'to',
      'stay',
      'calm',
    ]);
    const p2Tokens = screen
      .getByTestId('choice-paragraph-p2')
      .querySelectorAll('[data-testid="word-token"]');
    expect(Array.from(p2Tokens).map((token) => token.textContent)).toEqual([
      'I',
      'was',
      'nervous',
      'I',
      'finished',
      'the',
      'talk',
      'and',
      'felt',
      'proud',
    ]);
    // The blanks themselves are controls, not word tokens.
    expect(screen.getByTestId('choice-select-b1')).toBeInTheDocument();
    expect(screen.getByTestId('choice-select-b2')).toBeInTheDocument();
    expect(screen.getByTestId('choice-select-b3')).toBeInTheDocument();
  });

  it('records whole-paragraph lookups for the unselected passage through the real provider', async () => {
    const harness = createWordEngineHarness('choice-teach-lookup');
    renderTeach(harness);

    fireEvent.click(screen.getByRole('button', { name: 'speech' }));
    fireEvent.click(screen.getByRole('button', { name: 'talk' }));

    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 2);
    const speech = lookupByWord(events, 'speech');
    expect(speech.sentence).toBe(P1_PLAIN);
    expect(speech.blockId).toBe('choice-1');

    const talk = lookupByWord(events, 'talk');
    expect(talk.sentence).toBe(P2_PLAIN);
    expect(talk.blockId).toBe('choice-1');

    expect(screen.getByTestId('word-engine-popover')).toBeInTheDocument();
    expect(screen.getByTestId('popover-word').textContent).toBe('talk');
  });

  it('builds the lookup sentence from the choices the teacher selected', async () => {
    const harness = createWordEngineHarness('choice-teach-selected');
    renderTeach(harness);

    fireEvent.change(screen.getByTestId('choice-select-b1'), { target: { value: 'B' } });
    fireEvent.change(screen.getByTestId('choice-select-b2'), { target: { value: 'C' } });
    fireEvent.change(screen.getByTestId('choice-select-b3'), { target: { value: 'A' } });

    fireEvent.click(screen.getByRole('button', { name: 'speech' }));
    fireEvent.click(screen.getByRole('button', { name: 'talk' }));

    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 2);
    expect(lookupByWord(events, 'speech').sentence).toBe(P1_SELECTED);
    expect(lookupByWord(events, 'talk').sentence).toBe(P2_SELECTED);
    expect(lookupByWord(events, 'speech').blockId).toBe('choice-1');

    // Picking a different option changes the sentence the next lookup records
    // (a different word avoids the engine's same-word dedupe window).
    fireEvent.change(screen.getByTestId('choice-select-b1'), { target: { value: 'D' } });
    fireEvent.click(
      within(screen.getByTestId('choice-paragraph-p1')).getByRole('button', { name: 'before' }),
    );
    const next = await waitForEvents(harness.adapter, LOOKUP_FILTER, 3);
    expect(lookupByWord(next, 'before').sentence).toBe(
      'I felt calm before the speech, but I knew it was important to stay calm.',
    );
  });

  it('routes the print passage through ClickableText with whole-paragraph sentences', async () => {
    const harness = createWordEngineHarness('choice-print-lookup');
    renderPrint(harness);

    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.getByTestId('choice-print-paragraph-p1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'speech' }));
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 1);
    const speech = lookupByWord(events, 'speech');
    expect(speech.sentence).toBe(P1_PLAIN);
    expect(speech.blockId).toBe('choice-print-block-1');
    expect(screen.getByTestId('word-engine-popover')).toBeInTheDocument();
  });
});
