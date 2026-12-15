import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GAP_FILL,
  hasGapPlaceholder,
  parseGapParagraph,
} from '../gap-tokens';
import type { GapPart, GapTextPart } from '../gap-tokens';

function textPart(part: GapPart): GapTextPart {
  if (part.kind !== 'text') {
    throw new Error(`expected a text part, got gap ${part.gapNumber}`);
  }
  return part;
}

/** For every text part, `plainText.slice(offset, offset + text.length)` must equal its text. */
function expectTextOffsetsMatch(plainText: string, parts: readonly GapPart[]): void {
  for (const part of parts) {
    if (part.kind === 'text') {
      expect(plainText.slice(part.offset, part.offset + part.text.length)).toBe(part.text);
    }
  }
}

describe('parseGapParagraph', () => {
  it('splits multiple gaps into text and gap parts with exact offsets', () => {
    const parsed = parseGapParagraph('First {{36}} then {{ 37 }} and finally.');
    expect(parsed.gapNumbers).toEqual(['36', '37']);
    expect(parsed.plainText).toBe('First ____ then ____ and finally.');
    expect(DEFAULT_GAP_FILL).toBe('____');
    expect(parsed.parts).toEqual([
      { kind: 'text', text: 'First ', offset: 0 },
      { kind: 'gap', gapNumber: '36', raw: '{{36}}', offset: 6 },
      { kind: 'text', text: ' then ', offset: 10 },
      { kind: 'gap', gapNumber: '37', raw: '{{ 37 }}', offset: 16 },
      { kind: 'text', text: ' and finally.', offset: 20 },
    ]);
    expectTextOffsetsMatch(parsed.plainText, parsed.parts);
  });

  it('trims the gap number while keeping the raw placeholder verbatim', () => {
    const parsed = parseGapParagraph('A {{ 36 }} B {{\t37\n}} C');
    const gaps = parsed.parts.filter((part) => part.kind === 'gap');
    expect(gaps).toHaveLength(2);
    expect(parsed.gapNumbers).toEqual(['36', '37']);
    expect(gaps[0]).toMatchObject({ gapNumber: '36', raw: '{{ 36 }}', offset: 2 });
    expect(gaps[1]).toMatchObject({ gapNumber: '37', raw: '{{\t37\n}}', offset: 9 });
    expect(parsed.plainText).toBe('A ____ B ____ C');
  });

  it('handles gaps at the start, at the end and back to back', () => {
    const atStart = parseGapParagraph('{{36}} starts here.');
    expect(atStart.parts).toEqual([
      { kind: 'gap', gapNumber: '36', raw: '{{36}}', offset: 0 },
      { kind: 'text', text: ' starts here.', offset: 4 },
    ]);
    expect(atStart.plainText).toBe('____ starts here.');

    const atEnd = parseGapParagraph('ends here {{37}}');
    expect(atEnd.parts).toEqual([
      { kind: 'text', text: 'ends here ', offset: 0 },
      { kind: 'gap', gapNumber: '37', raw: '{{37}}', offset: 10 },
    ]);
    expect(atEnd.plainText).toBe('ends here ____');

    const adjacent = parseGapParagraph('{{36}}{{37}}');
    expect(adjacent.parts).toEqual([
      { kind: 'gap', gapNumber: '36', raw: '{{36}}', offset: 0 },
      { kind: 'gap', gapNumber: '37', raw: '{{37}}', offset: 4 },
    ]);
    expect(adjacent.plainText).toBe('________');
    expect(adjacent.gapNumbers).toEqual(['36', '37']);
  });

  it('uses custom renderGap replacements in plainText and shifts later offsets', () => {
    const text = 'First {{36}} then {{ 37 }} and finally.';
    const parsed = parseGapParagraph(text, {
      renderGap: (gapNumber) => (gapNumber === '36' ? 'alpha' : 'beta'),
    });
    expect(parsed.plainText).toBe('First alpha then beta and finally.');
    expect(parsed.gapNumbers).toEqual(['36', '37']);
    expect(parsed.parts).toEqual([
      { kind: 'text', text: 'First ', offset: 0 },
      { kind: 'gap', gapNumber: '36', raw: '{{36}}', offset: 6 },
      { kind: 'text', text: ' then ', offset: 11 },
      { kind: 'gap', gapNumber: '37', raw: '{{ 37 }}', offset: 17 },
      { kind: 'text', text: ' and finally.', offset: 21 },
    ]);
    expectTextOffsetsMatch(parsed.plainText, parsed.parts);
    // Every text offset is the index of the text in the rendered plainText.
    for (const part of parsed.parts) {
      if (part.kind === 'text') {
        expect(parsed.plainText.indexOf(part.text)).toBe(part.offset);
      }
    }
  });

  it('supports an empty renderGap replacement without advancing the offset', () => {
    const parsed = parseGapParagraph('A {{36}} B', { renderGap: () => '' });
    expect(parsed.plainText).toBe('A  B');
    expect(parsed.parts).toEqual([
      { kind: 'text', text: 'A ', offset: 0 },
      { kind: 'gap', gapNumber: '36', raw: '{{36}}', offset: 2 },
      { kind: 'text', text: ' B', offset: 2 },
    ]);
    expectTextOffsetsMatch(parsed.plainText, parsed.parts);
  });

  it('returns a single text part when there is no placeholder', () => {
    const text = 'No gaps here at all.';
    const parsed = parseGapParagraph(text);
    expect(parsed.parts).toEqual([{ kind: 'text', text, offset: 0 }]);
    expect(parsed.plainText).toBe(text);
    expect(parsed.gapNumbers).toEqual([]);
    expect(textPart(parsed.parts[0] as GapPart).text).toBe(text);
  });

  it('returns no parts for empty text', () => {
    const parsed = parseGapParagraph('');
    expect(parsed.parts).toEqual([]);
    expect(parsed.plainText).toBe('');
    expect(parsed.gapNumbers).toEqual([]);
  });

  it('does not treat non-placeholder braces as gaps', () => {
    const text = 'Single {36} and unbalanced {{37} braces.';
    const parsed = parseGapParagraph(text);
    expect(parsed.parts).toEqual([{ kind: 'text', text, offset: 0 }]);
    expect(parsed.plainText).toBe(text);
    expect(parsed.gapNumbers).toEqual([]);
  });
});

describe('hasGapPlaceholder', () => {
  it('detects plain and whitespace-padded placeholders', () => {
    expect(hasGapPlaceholder('{{36}}')).toBe(true);
    expect(hasGapPlaceholder('Text {{ 37 }} more.')).toBe(true);
    expect(hasGapPlaceholder('{{36}} and {{ 38 }}')).toBe(true);
  });

  it('rejects text without a complete placeholder', () => {
    expect(hasGapPlaceholder('')).toBe(false);
    expect(hasGapPlaceholder('No gaps here.')).toBe(false);
    expect(hasGapPlaceholder('Single {36} braces.')).toBe(false);
    expect(hasGapPlaceholder('Unbalanced {{37} braces.')).toBe(false);
    expect(hasGapPlaceholder('Open {{36 only.')).toBe(false);
  });
});
