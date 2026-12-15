import { describe, expect, it } from 'vitest';
import { findAnchorRange, locateAnchor, matchAnchorQuote } from '../anchor-matcher';
import type { AnchorRange, Paragraph, ParagraphAnchor } from '../anchor-matcher';

const TEXT = 'The teacher will address the problem in class.';
const PRESENT_ANCHOR: ParagraphAnchor = { id: 'anchor-present', quote: 'address the problem' };
const MISSING_ANCHOR: ParagraphAnchor = { id: 'anchor-missing', quote: 'not in this paragraph' };
const BLANK_ANCHOR: ParagraphAnchor = { id: 'anchor-blank', quote: '   ' };
const PARAGRAPH: Paragraph = {
  id: 'p-1',
  en: TEXT,
  anchors: [PRESENT_ANCHOR, MISSING_ANCHOR, BLANK_ANCHOR],
};

function expectRange(text: string, quote: string, expected: AnchorRange): void {
  expect(findAnchorRange(text, quote)).toEqual(expected);
}

describe('findAnchorRange — exact matches', () => {
  it('locates a quote in the middle of the paragraph', () => {
    const range = findAnchorRange(TEXT, PRESENT_ANCHOR.quote);
    expect(range).toEqual({
      start: TEXT.indexOf(PRESENT_ANCHOR.quote),
      end: TEXT.indexOf(PRESENT_ANCHOR.quote) + PRESENT_ANCHOR.quote.length,
    });
    expect(range === null ? '' : TEXT.slice(range.start, range.end)).toBe(PRESENT_ANCHOR.quote);
  });

  it('locates a quote at the very start and at the very end', () => {
    expectRange(TEXT, 'The teacher', { start: 0, end: 'The teacher'.length });
    expectRange(TEXT, 'in class.', { start: TEXT.length - 'in class.'.length, end: TEXT.length });
  });

  it('returns the first occurrence when the quote appears more than once', () => {
    const repeated = 'The clue is here. The clue is clear.';
    expectRange(repeated, 'The clue', { start: 0, end: 'The clue'.length });
  });

  it('returns a range that always slices back to the quote exactly', () => {
    const cases: Array<[string, string]> = [
      [TEXT, 'teacher will'],
      ['Address the problem now.', 'Address the problem'],
      ['We address the problem.', 'the problem.'],
      ['anchor at the end: evidence', 'evidence'],
    ];
    for (const [text, quote] of cases) {
      const range = findAnchorRange(text, quote);
      expect(range).not.toBeNull();
      if (range === null) {
        continue;
      }
      expect(range.start).toBeGreaterThanOrEqual(0);
      expect(range.end).toBeLessThanOrEqual(text.length);
      expect(range.start).toBeLessThan(range.end);
      expect(text.slice(range.start, range.end)).toBe(quote);
    }
  });

  it('treats regex metacharacters in the quote literally', () => {
    const text = 'Rule: a.b (c) [d] $1 + * is literal.';
    const quote = 'a.b (c)';
    const range = findAnchorRange(text, quote);
    expect(range).toEqual({ start: text.indexOf(quote), end: text.indexOf(quote) + quote.length });
    expect(findAnchorRange(text, 'a.b (x)')).toBeNull();
  });
});

describe('findAnchorRange — whitespace-folded matches', () => {
  it('maps a collapsed match back onto the original whitespace run', () => {
    const text = 'The  key\n evidence\tis clear.';
    const range = findAnchorRange(text, 'key evidence is clear.');
    expect(range).toEqual({ start: text.indexOf('key'), end: text.length });
    expect(range === null ? '' : text.slice(range.start, range.end)).toBe('key\n evidence\tis clear.');
  });

  it('folds irregular whitespace inside the quote as well', () => {
    const text = 'The key evidence is clear.';
    const range = findAnchorRange(text, 'key   evidence\nis clear.');
    expect(range).toEqual({
      start: text.indexOf('key'),
      end: text.indexOf('key') + 'key evidence is clear.'.length,
    });
  });

  it('keeps the original multi-space run when the text has one', () => {
    const text = 'The  key\n  evidence is clear.';
    expectRange(text, 'key evidence', { start: text.indexOf('key'), end: text.indexOf('evidence') + 'evidence'.length });
    expectRange('a.b  (c)', 'a.b (c)', { start: 0, end: 'a.b  (c)'.length });
  });

  it('ignores spaces that only surround the quote', () => {
    const text = 'The key evidence is clear.';
    expectRange(text, '  key evidence  ', {
      start: text.indexOf('key'),
      end: text.indexOf('key') + 'key evidence'.length,
    });
    expectRange('key evidence', ' key evidence ', { start: 0, end: 'key evidence'.length });
  });

  it('does not fold punctuation or word boundaries away', () => {
    expect(findAnchorRange('key, evidence', 'key evidence')).toBeNull();
    expect(findAnchorRange('keyevidence', 'key evidence')).toBeNull();
    expect(findAnchorRange('the  key  evidence', 'the key')).not.toBeNull();
  });

  it('prefers an exact occurrence over an earlier folded one and respects case', () => {
    // The exact "key evidence" at the end wins over the folded "key\n evidence" earlier.
    const mixed = 'First: key\n evidence. Second: key evidence.';
    const exactStart = mixed.indexOf('key evidence');
    expect(findAnchorRange(mixed, 'key evidence')).toEqual({
      start: exactStart,
      end: exactStart + 'key evidence'.length,
    });
    // With no exact occurrence anywhere, the first folded match maps back to source offsets.
    const foldedOnly = 'First: key\n evidence. Second: key\t evidence.';
    const foldedStart = foldedOnly.indexOf('key');
    expect(findAnchorRange(foldedOnly, 'key evidence')).toEqual({
      start: foldedStart,
      end: foldedStart + 'key\n evidence'.length,
    });
    expect(findAnchorRange('The Key Evidence is clear.', 'key evidence')).toBeNull();
  });
});

describe('findAnchorRange — null and edge cases', () => {
  it('returns null for empty or whitespace-only quotes and empty text', () => {
    expect(findAnchorRange(TEXT, '')).toBeNull();
    expect(findAnchorRange(TEXT, '   ')).toBeNull();
    expect(findAnchorRange(TEXT, ' \n\t ')).toBeNull();
    expect(findAnchorRange('', 'anything')).toBeNull();
    expect(findAnchorRange('', '')).toBeNull();
    expect(findAnchorRange('   ', '   ')).toBeNull();
    expect(findAnchorRange('   ', 'x')).toBeNull();
  });

  it('returns null when the quote is absent or longer than the text', () => {
    expect(findAnchorRange(TEXT, 'This sentence is absent.')).toBeNull();
    expect(findAnchorRange('short', 'short and then some more')).toBeNull();
    expect(findAnchorRange(TEXT, 'problem in the class')).toBeNull();
  });

  it('is exposed as matchAnchorQuote as well', () => {
    expect(matchAnchorQuote).toBe(findAnchorRange);
    expect(matchAnchorQuote(TEXT, 'in class.')).toEqual({
      start: TEXT.length - 'in class.'.length,
      end: TEXT.length,
    });
  });
});

describe('locateAnchor', () => {
  it('resolves an anchor object through its quote', () => {
    expect(locateAnchor(PARAGRAPH, PRESENT_ANCHOR)).toEqual(
      findAnchorRange(TEXT, PRESENT_ANCHOR.quote),
    );
  });

  it('resolves an anchor id through paragraph.anchors', () => {
    expect(locateAnchor(PARAGRAPH, 'anchor-present')).toEqual(
      findAnchorRange(TEXT, PRESENT_ANCHOR.quote),
    );
  });

  it('returns null for unknown ids, unmatched quotes and blank quotes', () => {
    expect(locateAnchor(PARAGRAPH, 'anchor-unknown')).toBeNull();
    expect(locateAnchor(PARAGRAPH, '')).toBeNull();
    expect(locateAnchor(PARAGRAPH, MISSING_ANCHOR)).toBeNull();
    expect(locateAnchor(PARAGRAPH, BLANK_ANCHOR)).toBeNull();
    expect(locateAnchor(PARAGRAPH, 'anchor-missing')).toBeNull();
    expect(locateAnchor(PARAGRAPH, 'anchor-blank')).toBeNull();
    expect(locateAnchor(PARAGRAPH, null)).toBeNull();
    expect(locateAnchor(PARAGRAPH, undefined)).toBeNull();
  });

  it('supports folded quotes through the paragraph anchor object', () => {
    const paragraph: Paragraph = {
      id: 'p-folded',
      en: 'The  key\n evidence is clear.',
      anchors: [{ id: 'a-folded', quote: 'key evidence is clear.' }],
    };
    const range = locateAnchor(paragraph, 'a-folded');
    expect(range).toEqual({ start: paragraph.en.indexOf('key'), end: paragraph.en.length });
    expect(range === null ? '' : paragraph.en.slice(range.start, range.end)).toBe(
      'key\n evidence is clear.',
    );
  });

  it('degrades to null for a paragraph without anchors or empty English', () => {
    expect(locateAnchor({ en: TEXT, anchors: [] }, 'anchor-present')).toBeNull();
    expect(locateAnchor({ en: TEXT, anchors: [] }, { quote: 'in class.' })).not.toBeNull();
    expect(locateAnchor({ en: '', anchors: [PRESENT_ANCHOR] }, 'anchor-present')).toBeNull();
  });
});
