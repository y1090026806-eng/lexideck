import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ContextVocabItem } from '../../../core/schema/common';
import { ClickableText } from '../ClickableText';
import { WordEngineProvider } from '../WordEngineProvider';
import {
  createWordEngineHarness,
  disposeWordEngineHarnesses,
  lookupEvent,
  waitForEvents,
} from './harness';

afterEach(cleanup);
afterEach(async () => {
  await disposeWordEngineHarnesses();
});

const LOOKUP_FILTER = { classId: 'class-1', materialId: 'material-1', type: 'WORD_LOOKUP' } as const;

function renderText(text: string, contextVocab?: ContextVocabItem[]) {
  const harness = createWordEngineHarness('curriculum-popover');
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

describe('WordPopover curriculum display', () => {
  it('shows curriculum level badge, pos, gloss, and source for a curriculum-only word', () => {
    renderText('The puppy is adorable.');
    fireEvent.click(screen.getByRole('button', { name: 'adorable' }));

    expect(screen.getByTestId('popover-word').textContent).toBe('adorable');
    expect(screen.getByTestId('curriculum-level').textContent).toBe('课标·选必 **');
    expect(screen.getByTestId('curriculum-level').getAttribute('data-level')).toBe('selective');
    expect(screen.getByTestId('popover-pos').textContent).toBe('adj.');
    expect(screen.getByTestId('base-meaning').textContent).toContain('可爱的');
    expect(screen.getByTestId('curriculum-source').textContent).toContain('释义来源：');
    expect(screen.queryByTestId('popover-phonetic')).toBeNull();
    expect(screen.queryByTestId('collocations')).toBeNull();
  });

  it('shows curriculum badge alongside core-dict fields without curriculum-source for overlapping words', () => {
    renderText('She will address the problem.');
    fireEvent.click(screen.getByRole('button', { name: 'address' }));

    expect(screen.getByTestId('curriculum-level').textContent).toBe('课标·基础');
    expect(screen.getByTestId('popover-phonetic')).toBeInTheDocument();
    expect(screen.getByTestId('collocations')).toBeInTheDocument();
    expect(screen.getByTestId('familiar-badge').textContent).toBe('熟词生义');
    expect(screen.queryByTestId('curriculum-source')).toBeNull();
  });

  it('resolves an inflected curriculum-only word and records its lemma', async () => {
    const harness = renderText('She accompanied her mother home.');
    fireEvent.click(screen.getByRole('button', { name: 'accompanied' }));

    expect(screen.getByTestId('popover-word').textContent).toBe('accompanied');
    expect(screen.getByTestId('curriculum-level').textContent).toBe('课标·选必 **');
    expect(screen.getByTestId('base-meaning').textContent).toContain('陪伴');

    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 1);
    const event = lookupEvent(events);
    expect(event.word).toBe('accompanied');
    expect(event.lemma).toBe('accompany');
  });

  it('prioritizes contextVocab meaning while keeping the curriculum level badge', () => {
    const contextVocab: ContextVocabItem[] = [
      {
        word: 'anticipate',
        lemma: 'anticipate',
        contextMeaning: '提前考虑到（文中指预判风险）',
        isFamiliarWordNewMeaning: false,
      },
    ];
    renderText('We anticipate a busy season.', contextVocab);
    fireEvent.click(screen.getByRole('button', { name: 'anticipate' }));

    expect(screen.getByTestId('context-meaning').textContent).toContain('提前考虑到');
    expect(screen.getByTestId('curriculum-level').textContent).toBe('课标·选必 **');
  });

  it('renders neither curriculum badge nor source for an unknown word', () => {
    renderText('This word xyzzy is unknown.');
    fireEvent.click(screen.getByRole('button', { name: 'xyzzy' }));

    expect(screen.getByTestId('not-found')).toBeInTheDocument();
    expect(screen.queryByTestId('curriculum-level')).toBeNull();
    expect(screen.queryByTestId('curriculum-source')).toBeNull();
  });
});
