import { describe, expect, it } from 'vitest';
import {
  collectSignals,
  findSignalRanges,
  normalizeSignals,
  splitByRanges,
} from '../signals';
import { makeGapBlock } from './fixtures';

describe('normalizeSignals / collectSignals', () => {
  it('trims, collapses whitespace, drops blanks and de-duplicates case-insensitively', () => {
    expect(normalizeSignals(['  However ', 'however', 'in   addition', '', '   '])).toEqual([
      'However',
      'in addition',
    ]);
  });

  it('collects the union of visible gaps in first-seen order', () => {
    const gaps = makeGapBlock().gaps;
    expect(collectSignals(gaps)).toEqual(['however', 'moreover', 'in addition', 'therefore']);
    expect(collectSignals([gaps[1]!])).toEqual(['in addition', 'therefore']);
    expect(collectSignals([])).toEqual([]);
  });
});

describe('findSignalRanges', () => {
  it('matches case-insensitively and returns sorted ranges', () => {
    const text = 'However, reading is fun; in addition, teachers agree.';
    expect(findSignalRanges(text, ['in addition', 'however'])).toEqual([
      { start: 0, end: 7 },
      { start: 25, end: 36 },
    ]);
  });

  it('is whitespace-flexible and never matches inside a larger word', () => {
    expect(findSignalRanges('In  addition, they rest.', ['in addition'])).toEqual([
      { start: 0, end: 12 },
    ]);
    expect(findSignalRanges('Reading is fun.', ['read'])).toEqual([]);
    expect(findSignalRanges('Students read every day.', ['read'])).toEqual([
      { start: 9, end: 13 },
    ]);
    // Hyphenated and contracted words keep their full token boundary.
    expect(findSignalRanges('A well-known don\u2019t miss it.', ['well', 'known', 'don'])).toEqual(
      [],
    );
    expect(findSignalRanges('A well-known fact.', ['well-known'])).toEqual([
      { start: 2, end: 12 },
    ]);
  });

  it('allows a signal before a possessive apostrophe and across punctuation', () => {
    expect(findSignalRanges("Students' results improved.", ['students'])).toEqual([
      { start: 0, end: 8 },
    ]);
    expect(findSignalRanges('It is, however, too late.', ['however'])).toEqual([
      { start: 7, end: 14 },
    ]);
  });

  it('merges overlapping and contained matches without dropping any text', () => {
    const text = 'In addition, addition is common.';
    const ranges = findSignalRanges(text, ['in addition', 'addition', 'in add']);
    expect(ranges).toEqual([
      { start: 0, end: 11 },
      { start: 13, end: 21 },
    ]);
  });

  it('returns an empty list when there are no signals or no match', () => {
    expect(findSignalRanges('However, it works.', [])).toEqual([]);
    expect(findSignalRanges('However, it works.', ['therefore'])).toEqual([]);
  });
});

describe('splitByRanges', () => {
  it('splits into plain / signal segments that re-join into the original text', () => {
    const text = 'However, students read; therefore they rest.';
    const ranges = findSignalRanges(text, ['however', 'therefore']);
    const segments = splitByRanges(text, ranges);
    expect(segments.map((segment) => segment.kind)).toEqual([
      'signal',
      'plain',
      'signal',
      'plain',
    ]);
    expect(segments[0]).toEqual({ kind: 'signal', text: 'However', offset: 0 });
    expect(segments[1]).toEqual({
      kind: 'plain',
      text: ', students read; ',
      offset: 7,
    });
    expect(segments[2]).toEqual({ kind: 'signal', text: 'therefore', offset: 24 });
    expect(segments.map((segment) => segment.text).join('')).toBe(text);
  });

  it('keeps every segment offset consistent with the original text slice', () => {
    const text = 'In addition, therefore students rest.';
    const ranges = findSignalRanges(text, ['in addition', 'therefore']);
    for (const segment of splitByRanges(text, ranges)) {
      expect(text.slice(segment.offset, segment.offset + segment.text.length)).toBe(
        segment.text,
      );
    }
  });
});
