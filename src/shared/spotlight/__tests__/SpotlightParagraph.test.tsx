import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import type { SpotlightSnapshot } from '../../../core/registry/step-types';
import type { MemoryEvent } from '../../../core/storage/adapter';
import { WordEngineProvider } from '../../word-engine';
import { createWordEngineHarness, disposeWordEngineHarnesses, lookupEvent, waitForEvents } from '../../word-engine/__tests__/harness';
import type { WordEngineHarness, WordLookupEvent } from '../../word-engine/__tests__/harness';
import { SpotlightParagraph } from '../SpotlightParagraph';
import type { Paragraph } from '../SpotlightParagraph';

const BLOCK_ID = 'block-reading';
const LOOKUP_FILTER = { classId: 'class-1', materialId: 'material-1', type: 'WORD_LOOKUP' } as const;
const A_EN = 'The teacher will address the problem in class.';
const B_EN = 'Students should review their notes every evening.';

const PARAGRAPH_A: Paragraph = {
  id: 'p-a',
  en: A_EN,
  zh: '老师将在课堂上讲解这个问题。',
  anchors: [{ id: 'anchor-a', quote: 'address the problem' }],
};
const PARAGRAPH_B: Paragraph = {
  id: 'p-b',
  en: B_EN,
  anchors: [{ id: 'anchor-b', quote: 'review their notes' }],
};
const PARAGRAPH_UNMATCHED: Paragraph = {
  id: 'p-unmatched',
  en: 'Nothing here matches the anchor.',
  anchors: [{ id: 'anchor-unmatched', quote: 'ghost phrase' }],
};
const PARAGRAPH_FOLDED: Paragraph = {
  id: 'p-folded',
  en: 'The key\n  evidence is clear.',
  anchors: [{ id: 'anchor-folded', quote: 'key evidence is clear.' }],
};

function snapshot(overrides: Partial<SpotlightSnapshot>): SpotlightSnapshot {
  const base: SpotlightSnapshot = { activeIndex: -1, activeQuestionId: null, activeAnchorId: null, activeParagraphId: null, phase: 'idle', totalTargets: 0 };
  return { ...base, ...overrides };
}

const IDLE = snapshot({});
const QUESTION = snapshot({ activeIndex: 0, activeQuestionId: 'q-1', phase: 'question', totalTargets: 2 });
const EVIDENCE_A = snapshot({ activeIndex: 0, activeQuestionId: 'q-1', activeAnchorId: 'anchor-a', activeParagraphId: 'p-a', phase: 'evidence', totalTargets: 2 });
const ANSWER_A: SpotlightSnapshot = { ...EVIDENCE_A, activeIndex: 3, phase: 'answer' };
const STALE_IDLE = snapshot({ activeAnchorId: 'anchor-a', activeParagraphId: 'p-a' });

const ORIGINAL_SCROLL_INTO_VIEW: unknown = Element.prototype.scrollIntoView;

// A hand-built paragraph that skipped schema parsing: no `anchors` array.
const PARAGRAPH_NO_ANCHORS = {
  id: 'p-bare',
  en: 'A bare paragraph without an anchors array.',
} as unknown as Paragraph;

afterEach(() => {
  cleanup();
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    writable: true,
    value: ORIGINAL_SCROLL_INTO_VIEW,
  });
});
afterEach(async () => {
  await disposeWordEngineHarnesses();
});

function paragraphList(
  spotlight: SpotlightSnapshot,
  paragraphs: readonly Paragraph[],
  showTranslation = false,
): ReactNode {
  return (
    <div>
      {paragraphs.map((paragraph) => (
        <SpotlightParagraph key={paragraph.id} paragraph={paragraph} spotlight={spotlight} showTranslation={showTranslation} blockId={BLOCK_ID} />
      ))}
    </div>
  );
}

function paragraphEl(id: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(`[data-spotlight-paragraph="${id}"]`);
  if (el === null) {
    throw new Error(`spotlight paragraph ${id} not found`);
  }
  return el;
}

function markEl(anchorId: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-spotlight-anchor="${anchorId}"]`);
}

function stateOf(id: string): string | null {
  return paragraphEl(id).getAttribute('data-spotlight-state');
}

function lookupFor(events: readonly MemoryEvent[], word: string): WordLookupEvent {
  return lookupEvent(events.filter((event) => event.type === 'WORD_LOOKUP' && event.word === word));
}

function renderInProvider(
  spotlight: SpotlightSnapshot,
  paragraphs: readonly Paragraph[] = [PARAGRAPH_A],
): WordEngineHarness {
  const harness = createWordEngineHarness('spotlight');
  render(
    <WordEngineProvider storage={harness.adapter} classId="class-1" materialId="material-1" blockId={BLOCK_ID}>
      {paragraphList(spotlight, paragraphs)}
    </WordEngineProvider>,
  );
  return harness;
}

describe('SpotlightParagraph — highlighting', () => {
  it('wraps the quote in a mark with a sibling 依据 badge, highlights the hit and dims the rest', () => {
    const { rerender } = render(paragraphList(EVIDENCE_A, [PARAGRAPH_A, PARAGRAPH_B]));
    const a = paragraphEl('p-a');
    const mark = markEl('anchor-a');
    expect(mark).not.toBeNull();
    if (mark === null) {
      return;
    }
    expect(mark.tagName).toBe('MARK');
    expect(mark.textContent).toBe('address the problem');
    const badge = within(a).getByTestId('anchor-badge');
    expect(badge.textContent).toBe('依据');
    expect(mark.contains(badge)).toBe(false);
    expect(badge.closest('mark')).toBeNull();
    expect(mark.nextElementSibling).toBe(badge);
    expect(a.textContent).toBe('The teacher will address the problem依据 in class.');
    expect(stateOf('p-a')).toBe('active');
    expect(a.className).toContain('opacity-100');
    expect(a.className).toContain('bg-amber-50');
    expect(a.className).toContain('ring-2');
    expect(a.className).not.toContain('opacity-35');

    const b = paragraphEl('p-b');
    expect(stateOf('p-b')).toBe('dim');
    expect(b.className).toContain('opacity-35');
    expect(b.className).toContain('transition-opacity');
    expect(b.className).not.toContain('opacity-100');
    expect(markEl('anchor-b')).toBeNull();
    expect(within(b).queryByTestId('anchor-badge')).toBeNull();

    rerender(paragraphList(ANSWER_A, [PARAGRAPH_A, PARAGRAPH_B]));
    expect(stateOf('p-a')).toBe('active');
    expect(stateOf('p-b')).toBe('dim');
    expect(markEl('anchor-a')?.textContent).toBe('address the problem');
    expect(within(paragraphEl('p-a')).getByTestId('anchor-badge').textContent).toBe('依据');
  });

  it('keeps the original text when a whitespace-folded quote matches', () => {
    const folded = snapshot({ activeIndex: 0, activeQuestionId: 'q-1', activeAnchorId: 'anchor-folded', activeParagraphId: 'p-folded', phase: 'evidence', totalTargets: 1 });
    render(paragraphList(folded, [PARAGRAPH_FOLDED]));
    expect(markEl('anchor-folded')?.textContent).toBe('key\n  evidence is clear.');
    expect(paragraphEl('p-folded').textContent).toBe(`${PARAGRAPH_FOLDED.en}依据`);
    expect(stateOf('p-folded')).toBe('active');
  });

  it('never dims or marks paragraphs during the question phase or idle (even with stale active ids)', () => {
    const { rerender } = render(paragraphList(QUESTION, [PARAGRAPH_A, PARAGRAPH_B]));
    for (const id of ['p-a', 'p-b']) {
      const el = paragraphEl(id);
      expect(stateOf(id)).toBe('normal');
      expect(el.className).toContain('opacity-100');
      expect(el.className).not.toContain('opacity-35');
      expect(el.className).not.toContain('transition-opacity');
      expect(el.className).not.toContain('bg-amber-50');
    }
    expect(document.querySelector('mark')).toBeNull();
    expect(screen.queryByTestId('anchor-badge')).toBeNull();

    rerender(paragraphList(IDLE, [PARAGRAPH_A, PARAGRAPH_B]));
    expect(stateOf('p-a')).toBe('normal');
    expect(stateOf('p-b')).toBe('normal');
    rerender(paragraphList(STALE_IDLE, [PARAGRAPH_A, PARAGRAPH_B]));
    expect(stateOf('p-a')).toBe('normal');
    expect(stateOf('p-b')).toBe('normal');
    expect(markEl('anchor-a')).toBeNull();
    expect(screen.queryByTestId('anchor-badge')).toBeNull();
  });
});

describe('SpotlightParagraph — degraded matching', () => {
  it('highlights the paragraph without a mark when the anchor quote is not found', () => {
    const unmatched = snapshot({ activeIndex: 0, activeQuestionId: 'q-1', activeAnchorId: 'anchor-unmatched', activeParagraphId: 'p-unmatched', phase: 'evidence', totalTargets: 2 });
    expect(() => render(paragraphList(unmatched, [PARAGRAPH_UNMATCHED, PARAGRAPH_B]))).not.toThrow();
    expect(stateOf('p-unmatched')).toBe('active');
    expect(paragraphEl('p-unmatched').className).toContain('opacity-100');
    expect(paragraphEl('p-unmatched').className).toContain('bg-amber-50');
    expect(markEl('anchor-unmatched')).toBeNull();
    expect(within(paragraphEl('p-unmatched')).queryByTestId('anchor-badge')).toBeNull();
    expect(paragraphEl('p-unmatched').textContent).toBe(PARAGRAPH_UNMATCHED.en);
    expect(stateOf('p-b')).toBe('dim');
  });

  it('highlights by activeParagraphId when activeAnchorId belongs to no anchor', () => {
    const { rerender } = render(paragraphList(EVIDENCE_A, [PARAGRAPH_A, PARAGRAPH_B]));
    rerender(paragraphList({ ...EVIDENCE_A, activeAnchorId: 'anchor-unknown' }, [PARAGRAPH_A, PARAGRAPH_B]));
    expect(stateOf('p-a')).toBe('active');
    expect(paragraphEl('p-a').className).toContain('bg-amber-50');
    expect(markEl('anchor-a')).toBeNull();
    expect(within(paragraphEl('p-a')).queryByTestId('anchor-badge')).toBeNull();
    expect(stateOf('p-b')).toBe('dim');
  });
});

describe('SpotlightParagraph — malformed paragraph guard', () => {
  it('highlights by paragraph id without throwing when anchors is missing', () => {
    const spotlight = snapshot({
      activeIndex: 0,
      activeQuestionId: 'q-1',
      activeAnchorId: 'anchor-missing',
      activeParagraphId: 'p-bare',
      phase: 'evidence',
      totalTargets: 2,
    });
    expect(() => render(paragraphList(spotlight, [PARAGRAPH_NO_ANCHORS]))).not.toThrow();
    expect(stateOf('p-bare')).toBe('active');
    expect(markEl('anchor-missing')).toBeNull();
    expect(screen.queryByTestId('anchor-badge')).toBeNull();
  });
});

describe('SpotlightParagraph — translation', () => {
  it('renders the translation only when showTranslation is true and zh exists', () => {
    const { rerender } = render(paragraphList(EVIDENCE_A, [PARAGRAPH_A], true));
    expect(screen.getByTestId('paragraph-translation').textContent).toBe(PARAGRAPH_A.zh);
    rerender(paragraphList(EVIDENCE_A, [PARAGRAPH_A], false));
    expect(screen.queryByTestId('paragraph-translation')).toBeNull();
    rerender(paragraphList(IDLE, [PARAGRAPH_UNMATCHED], true));
    expect(screen.queryByTestId('paragraph-translation')).toBeNull();
  });
});

describe('SpotlightParagraph — word lookup through the real word engine', () => {
  it('records the whole paragraph English when a word inside the mark is clicked', async () => {
    const harness = renderInProvider(EVIDENCE_A);
    fireEvent.click(within(paragraphEl('p-a')).getByRole('button', { name: 'address' }));
    const event = lookupEvent(await waitForEvents(harness.adapter, LOOKUP_FILTER, 1));
    expect(event.word).toBe('address');
    expect(event.sentence).toBe(A_EN);
    expect(event.blockId).toBe(BLOCK_ID);
  });

  it('records the whole paragraph English for words before/after the mark and in dimmed paragraphs', async () => {
    const harness = renderInProvider(EVIDENCE_A, [PARAGRAPH_A, PARAGRAPH_B]);
    fireEvent.click(within(paragraphEl('p-a')).getByRole('button', { name: 'teacher' }));
    fireEvent.click(within(paragraphEl('p-a')).getByRole('button', { name: 'class' }));
    fireEvent.click(within(paragraphEl('p-b')).getByRole('button', { name: 'Students' }));
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 3);
    expect(lookupFor(events, 'teacher').sentence).toBe(A_EN);
    expect(lookupFor(events, 'class').sentence).toBe(A_EN);
    expect(lookupFor(events, 'Students').sentence).toBe(B_EN);
    expect(lookupFor(events, 'teacher').blockId).toBe(BLOCK_ID);
    expect(stateOf('p-b')).toBe('dim');
  });
});

describe('SpotlightParagraph — scrollIntoView', () => {
  it('renders safely without a provider or scrollIntoView and lets words be clicked', () => {
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      writable: true,
      value: undefined,
    });
    expect(() => render(paragraphList(EVIDENCE_A, [PARAGRAPH_A, PARAGRAPH_B]))).not.toThrow();
    expect(markEl('anchor-a')).not.toBeNull();
    expect(stateOf('p-a')).toBe('active');
    const token = within(paragraphEl('p-a')).getByRole('button', { name: 'address' });
    expect(() => fireEvent.click(token)).not.toThrow();
    expect(screen.queryByTestId('word-engine-popover')).toBeNull();
  });

  it('scrolls the active paragraph smoothly to the center only when it becomes active', () => {
    const calls: Array<{ target: Element; options: unknown }> = [];
    const scrollSpy = vi.fn(function (this: Element, options?: boolean | ScrollIntoViewOptions) {
      calls.push({ target: this, options });
    });
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, writable: true, value: scrollSpy });

    const { rerender } = render(paragraphList(IDLE, [PARAGRAPH_A, PARAGRAPH_B]));
    expect(scrollSpy).not.toHaveBeenCalled();

    rerender(paragraphList(EVIDENCE_A, [PARAGRAPH_A, PARAGRAPH_B]));
    expect(scrollSpy).toHaveBeenCalledTimes(1);
    expect(calls).toEqual([
      { target: paragraphEl('p-a'), options: { behavior: 'smooth', block: 'center' } },
    ]);

    rerender(paragraphList(ANSWER_A, [PARAGRAPH_A, PARAGRAPH_B]));
    rerender(paragraphList(QUESTION, [PARAGRAPH_A, PARAGRAPH_B]));
    expect(scrollSpy).toHaveBeenCalledTimes(1);
  });
});
