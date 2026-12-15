import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
import { makeInlineFillBlock, makePrintProps, makeTeachProps } from './fixtures';

afterEach(cleanup);
afterEach(async () => {
  await disposeWordEngineHarnesses();
});

const LOOKUP_FILTER: MemoryQueryFilter = {
  classId: 'class-1',
  materialId: 'material-1',
  type: 'WORD_LOOKUP',
};

const P1_SENTENCE = 'She ____ to school yesterday, and she ____ happy.';
const P2_SENTENCE = 'The teacher asked her ____ the homework on time.';

function lookupByWord(events: readonly MemoryEvent[], word: string) {
  const match = events.find((event) => event.type === 'WORD_LOOKUP' && event.word === word);
  if (match === undefined || match.type !== 'WORD_LOOKUP') {
    throw new Error(`no WORD_LOOKUP event for ${word}`);
  }
  return match;
}

function renderTeach(blockId: string, harness: WordEngineHarness): void {
  const block = makeInlineFillBlock({ id: blockId });
  render(
    <WordEngineProvider
      storage={harness.adapter}
      classId="class-1"
      materialId="material-1"
      blockId="provider-default-block"
    >
      <TeachView {...makeTeachProps({ block })} />
    </WordEngineProvider>,
  );
}

function renderPrint(blockId: string, harness: WordEngineHarness): void {
  const block = makeInlineFillBlock({ id: blockId });
  render(
    <WordEngineProvider
      storage={harness.adapter}
      classId="class-1"
      materialId="material-1"
      blockId="provider-default-block"
    >
      <PrintView {...makePrintProps({ block, includeAnswers: true })} />
    </WordEngineProvider>,
  );
}

describe('inline-fill ClickableText integration', () => {
  it('exposes clickable word tokens inside Teach paragraphs', () => {
    const harness = createWordEngineHarness('fill-teach-tokens');
    renderTeach('fill-block-1', harness);

    const tokens = screen.getAllByTestId('word-token');
    expect(tokens.length).toBeGreaterThan(0);
    expect(tokens.some((token) => token.textContent === 'yesterday')).toBe(true);
    expect(tokens.some((token) => token.textContent === 'teacher')).toBe(true);
    expect(tokens.some((token) => token.textContent === 'homework')).toBe(true);

    // Gap placeholders are not word tokens: each paragraph's ClickableText runs
    // are anchored to their paragraph and the blank inputs stay separate.
    const p1Tokens = screen
      .getByTestId('fill-paragraph-p1')
      .querySelectorAll('[data-testid="word-token"]');
    expect(Array.from(p1Tokens).map((token) => token.textContent)).toEqual([
      'She',
      'to',
      'school',
      'yesterday',
      'and',
      'she',
      'happy',
    ]);
    expect(screen.getByTestId('fill-input-b1')).toBeInTheDocument();
  });

  it('records whole-paragraph lookups with the block id through the real provider', async () => {
    const harness = createWordEngineHarness('fill-teach-lookup');
    renderTeach('fill-block-1', harness);

    fireEvent.click(screen.getByRole('button', { name: 'yesterday' }));
    fireEvent.click(screen.getByRole('button', { name: 'homework' }));

    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 2);
    const yesterday = lookupByWord(events, 'yesterday');
    expect(yesterday.sentence).toBe(P1_SENTENCE);
    expect(yesterday.blockId).toBe('fill-block-1');

    const homework = lookupByWord(events, 'homework');
    expect(homework.sentence).toBe(P2_SENTENCE);
    expect(homework.blockId).toBe('fill-block-1');

    // The shared popover opened for the most recent lookup.
    expect(screen.getByTestId('word-engine-popover')).toBeInTheDocument();
    expect(screen.getByTestId('popover-word').textContent).toBe('homework');
  });

  it('routes Print paragraph runs through ClickableText with whole-paragraph sentences', async () => {
    const harness = createWordEngineHarness('fill-print-lookup');
    renderPrint('fill-print-block-1', harness);

    // The print sheet has no inputs, only numbered blanks and clickable prose.
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.getByTestId('fill-print-paragraph-p1')).toBeInTheDocument();

    const tokens = screen.getAllByTestId('word-token');
    expect(tokens.some((token) => token.textContent === 'yesterday')).toBe(true);
    expect(tokens.some((token) => token.textContent === 'time')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'time' }));
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 1);
    const time = lookupByWord(events, 'time');
    expect(time.sentence).toBe(P2_SENTENCE);
    expect(time.blockId).toBe('fill-print-block-1');
    expect(screen.getByTestId('word-engine-popover')).toBeInTheDocument();
  });
});
