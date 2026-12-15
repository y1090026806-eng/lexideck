/**
 * Pure phrase-selection helpers: text normalisation, selection/range extraction
 * (container containment, jsdom zero-rect fallback) and fixed-panel geometry.
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  PHRASE_FALLBACK_POSITION,
  extractPhraseFromRange,
  extractPhraseFromSelection,
  normalizePhraseText,
  positionPhrasePanel,
} from '../teach/phrase-selection';
import type {
  PhraseRangeSource,
  PhraseRect,
  PhraseSelectionSource,
} from '../teach/phrase-selection';

const VIEWPORT = { width: 1024, height: 768 };
const BUTTON = { width: 196, height: 36 };
const RECT: PhraseRect = {
  left: 100,
  top: 100,
  right: 200,
  bottom: 120,
  width: 100,
  height: 20,
};
const ZERO: PhraseRect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };

afterEach(() => {
  document.body.innerHTML = '';
});

function must<T extends Element>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector);
  if (found === null) throw new Error(`missing element: ${selector}`);
  return found;
}

function mount(html: string): HTMLElement {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.appendChild(host);
  return host;
}

function rangeOf(element: HTMLElement, phrase: string, rect?: PhraseRect): Range {
  const node = element.firstChild;
  if (!(node instanceof Text)) throw new Error('expected a text node');
  const start = node.data.indexOf(phrase);
  if (start < 0) throw new Error(`phrase not found: ${phrase}`);
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, start + phrase.length);
  if (rect !== undefined) {
    Object.defineProperty(range, 'getBoundingClientRect', {
      configurable: true,
      value: () => rect,
    });
  }
  return range;
}

function selectionOf(range: PhraseRangeSource): PhraseSelectionSource {
  return { rangeCount: 1, getRangeAt: () => range };
}

describe('normalizePhraseText', () => {
  it('accepts 2–8 English words and collapses whitespace', () => {
    expect(normalizePhraseText('take care')).toBe('take care');
    expect(normalizePhraseText('  Students   feel\tconfident \n in class.  ')).toBe(
      'Students feel confident in class',
    );
  });

  it('keeps hyphens and apostrophes inside words', () => {
    expect(normalizePhraseText('well-known phrase')).toBe('well-known phrase');
    expect(normalizePhraseText("don't worry")).toBe("don't worry");
    expect(normalizePhraseText('don’t worry')).toBe('don’t worry');
    expect(normalizePhraseText("the students' books")).toBe("the students' books");
  });

  it('strips leading/trailing punctuation and quotes', () => {
    expect(normalizePhraseText('“Students feel confident.”')).toBe('Students feel confident');
    expect(normalizePhraseText('(take care of)')).toBe('take care of');
    expect(normalizePhraseText('...in addition...')).toBe('in addition');
  });

  it('accepts exactly 8 words and rejects 9', () => {
    expect(normalizePhraseText('one two three four five six seven eight')).toBe(
      'one two three four five six seven eight',
    );
    expect(normalizePhraseText('one two three four five six seven eight nine')).toBeNull();
  });

  it('rejects one word, pure punctuation and empty text', () => {
    expect(normalizePhraseText('confident')).toBeNull();
    expect(normalizePhraseText('...,,,!!! ——')).toBeNull();
    expect(normalizePhraseText('   ')).toBeNull();
    expect(normalizePhraseText('')).toBeNull();
  });

  it('rejects digits, internal punctuation and symbol-only tokens', () => {
    expect(normalizePhraseText('covid-19 cases')).toBeNull();
    expect(normalizePhraseText('Students, feel confident')).toBeNull();
    expect(normalizePhraseText('feel - confident')).toBeNull();
    expect(normalizePhraseText('feel 2 confident')).toBeNull();
  });
});

describe('extractPhraseFromRange / extractPhraseFromSelection', () => {
  it('extracts the normalised phrase and the selection rect', () => {
    const host = mount(
      '<div data-testid="root"><p>Students feel confident in class.</p></div>',
    );
    const root = must<HTMLElement>(host, '[data-testid="root"]');
    const p = must<HTMLElement>(host, 'p');
    const range = rangeOf(p, 'Students feel confident', RECT);

    expect(extractPhraseFromRange(root, range)).toEqual({
      en: 'Students feel confident',
      rect: RECT,
    });
    expect(extractPhraseFromSelection(root, selectionOf(range))).toEqual({
      en: 'Students feel confident',
      rect: RECT,
    });
  });

  it('falls back to a zero rect when the range has no getBoundingClientRect (jsdom)', () => {
    const host = mount('<div data-testid="root"><p>Students feel confident in class.</p></div>');
    const root = must<HTMLElement>(host, '[data-testid="root"]');
    const p = must<HTMLElement>(host, 'p');
    const range = rangeOf(p, 'feel confident');

    expect(extractPhraseFromSelection(root, selectionOf(range))).toEqual({
      en: 'feel confident',
      rect: ZERO,
    });
  });

  it('ignores a selection outside the container', () => {
    const host = mount(
      '<div data-testid="root"><p>Students feel confident</p></div>' +
        '<p data-testid="outside">Students feel confident</p>',
    );
    const root = must<HTMLElement>(host, '[data-testid="root"]');
    const outside = must<HTMLElement>(host, '[data-testid="outside"]');
    const range = rangeOf(outside, 'Students feel confident', RECT);

    expect(extractPhraseFromSelection(root, selectionOf(range))).toBeNull();
  });

  it('ignores collapsed, empty, null and throwing selections', () => {
    const host = mount('<div data-testid="root"><p>Students feel confident</p></div>');
    const root = must<HTMLElement>(host, '[data-testid="root"]');
    const p = must<HTMLElement>(host, 'p');
    const range = rangeOf(p, 'Students feel confident', RECT);
    const collapsed = rangeOf(p, 'Students feel confident');
    collapsed.collapse(true);

    expect(extractPhraseFromRange(root, collapsed)).toBeNull();
    expect(extractPhraseFromSelection(root, null)).toBeNull();
    expect(extractPhraseFromSelection(root, undefined)).toBeNull();
    expect(
      extractPhraseFromSelection(root, { rangeCount: 0, getRangeAt: () => range }),
    ).toBeNull();
    expect(
      extractPhraseFromSelection(root, {
        rangeCount: 1,
        getRangeAt: () => {
          throw new Error('range unavailable');
        },
      }),
    ).toBeNull();
  });

  it('returns null for non-phrase text inside the container', () => {
    const host = mount(
      '<div data-testid="root"><p>Students, feel confident in class.</p></div>',
    );
    const root = must<HTMLElement>(host, '[data-testid="root"]');
    const p = must<HTMLElement>(host, 'p');

    expect(extractPhraseFromRange(root, rangeOf(p, 'Students, feel'))).toBeNull();
    expect(
      extractPhraseFromSelection(root, selectionOf(rangeOf(p, 'confident'))),
    ).toBeNull();
  });

  it('supports selections spanning several inline nodes', () => {
    const host = mount(
      '<div data-testid="root"><p>Students <em>feel</em> confident</p></div>',
    );
    const root = must<HTMLElement>(host, '[data-testid="root"]');
    const p = must<HTMLElement>(host, 'p');
    const first = p.firstChild;
    const emText = must<HTMLElement>(p, 'em').firstChild;
    if (!(first instanceof Text) || !(emText instanceof Text)) {
      throw new Error('expected text nodes');
    }
    const range = document.createRange();
    range.setStart(first, 0);
    range.setEnd(emText, emText.data.length);

    expect(extractPhraseFromSelection(root, selectionOf(range))).toEqual({
      en: 'Students feel',
      rect: ZERO,
    });
  });
});

describe('positionPhrasePanel', () => {
  it('falls back to a safe fixed coordinate for a zero rect', () => {
    expect(positionPhrasePanel(ZERO, VIEWPORT, BUTTON)).toEqual(PHRASE_FALLBACK_POSITION);
    expect(PHRASE_FALLBACK_POSITION).toEqual({ left: 8, top: 8 });
  });

  it('places the panel below the selection', () => {
    expect(positionPhrasePanel(RECT, VIEWPORT, BUTTON)).toEqual({ left: 100, top: 128 });
  });

  it('flips above the selection near the bottom edge', () => {
    const low: PhraseRect = {
      left: 100,
      top: 740,
      right: 200,
      bottom: 760,
      width: 100,
      height: 20,
    };
    expect(positionPhrasePanel(low, VIEWPORT, BUTTON)).toEqual({ left: 100, top: 696 });
  });

  it('clamps inside the viewport instead of going negative or overflowing', () => {
    const right: PhraseRect = {
      left: 1000,
      top: 100,
      right: 1100,
      bottom: 120,
      width: 100,
      height: 20,
    };
    expect(positionPhrasePanel(right, VIEWPORT, BUTTON)).toEqual({ left: 820, top: 128 });
    expect(positionPhrasePanel(RECT, { width: 120, height: 300 }, BUTTON)).toEqual({
      left: 8,
      top: 128,
    });
  });
});
