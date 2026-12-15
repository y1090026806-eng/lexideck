import { describe, expect, it } from 'vitest';
import { extractSentenceAt } from '../sentence';

/** Extract the sentence containing `word` (first occurrence at/after `from`). */
function sentenceAt(text: string, word: string, from = 0): string {
  const start = text.indexOf(word, from);
  expect(start, `"${word}" should occur in "${text}"`).toBeGreaterThanOrEqual(0);
  return extractSentenceAt(text, start, start + word.length);
}

function check(text: string, word: string, expected: string, from = 0): void {
  expect(sentenceAt(text, word, from)).toBe(expected);
}

describe('extractSentenceAt', () => {
  it('returns the sentence around a token in a multi-sentence text', () => {
    const text = 'I like apples. She likes bananas! Do you like fruit?';
    check(text, 'apples', 'I like apples.');
    check(text, 'bananas', 'She likes bananas!');
    check(text, 'fruit', 'Do you like fruit?');
  });

  it('handles tokens in the first, middle and final sentences', () => {
    const text = 'One. Two. Three';
    check(text, 'One', 'One.');
    check(text, 'Two', 'Two.');
    check(text, 'Three', 'Three');
  });

  it('keeps the terminator when the token is the last word', () => {
    expect(sentenceAt('She likes bananas!', 'bananas')).toBe('She likes bananas!');
    expect(sentenceAt('She likes bananas!', 'She')).toBe('She likes bananas!');
  });

  it('does not split on abbreviations (Mr. Mrs. Dr. Prof.)', () => {
    const text = 'Mr. and Mrs. Smith met Dr. Lee and Prof. Wang at school. They talked.';
    check(text, 'school', 'Mr. and Mrs. Smith met Dr. Lee and Prof. Wang at school.');
    check(text, 'Mrs', 'Mr. and Mrs. Smith met Dr. Lee and Prof. Wang at school.');
    check(text, 'They', 'They talked.');
  });

  it('does not split on vs./etc. and splits on the real full stop after them', () => {
    const text = 'The match was Reds vs. Blues. It was close.';
    check(text, 'Reds', 'The match was Reds vs. Blues.');
    check(text, 'close', 'It was close.');
    const etc = 'Bring fruit, e.g. apples and pears, etc. to the picnic. We will share.';
    check(etc, 'picnic', 'Bring fruit, e.g. apples and pears, etc. to the picnic.');
    check(etc, 'share', 'We will share.');
  });

  it('does not split on e.g./i.e.', () => {
    const eg = 'Bring fruit, e.g. apples and pears. We will share.';
    check(eg, 'apples', 'Bring fruit, e.g. apples and pears.');
    check(eg, 'share', 'We will share.');
    const ie = 'Use a ruler, i.e. a straight edge. Then draw.';
    check(ie, 'edge', 'Use a ruler, i.e. a straight edge.');
    check(ie, 'draw', 'Then draw.');
  });

  it('does not split on decimal points', () => {
    const text = 'Pi is about 3.14 and e is 2.71 in math. Next.';
    check(text, 'math', 'Pi is about 3.14 and e is 2.71 in math.');
    check(text, 'Next', 'Next.');
  });

  it('does not split on ellipses', () => {
    const text = 'Wait... are you sure? Yes.';
    check(text, 'sure', 'Wait... are you sure?');
    check(text, 'Yes', 'Yes.');
  });

  it('does not split on U.S./U.K. dotted acronyms', () => {
    const text = 'The U.S. and the U.K. signed a deal. It matters.';
    check(text, 'deal', 'The U.S. and the U.K. signed a deal.');
    check(text, 'matters', 'It matters.');
  });

  it('does not split on a.m./p.m.', () => {
    const text = 'The meeting starts at 9 a.m. sharp. Do not be late.';
    check(text, 'sharp', 'The meeting starts at 9 a.m. sharp.');
    check(text, 'late', 'Do not be late.');
  });

  it('does not split on single-letter initials', () => {
    const text = 'J. K. Rowling wrote the book. It sold well.';
    check(text, 'Rowling', 'J. K. Rowling wrote the book.');
    check(text, 'sold', 'It sold well.');
  });

  it('still splits after ordinal numbers such as 1st.', () => {
    const text = 'He finished 1st. She finished 2nd.';
    check(text, '1st', 'He finished 1st.');
    check(text, 'She', 'She finished 2nd.');
  });

  it('returns the whole text when there is no terminator', () => {
    expect(sentenceAt('just a single line', 'single')).toBe('just a single line');
    expect(sentenceAt('just a single line', 'just')).toBe('just a single line');
  });

  it('preserves internal whitespace and skips whitespace between sentences', () => {
    const text = 'Hello   world,   again.  Next  one.';
    check(text, 'world', 'Hello   world,   again.');
    check(text, 'again', 'Hello   world,   again.');
    check(text, 'Next', 'Next  one.');
    check(text, 'one', 'Next  one.');
  });

  it('preserves tabs and newlines inside a sentence', () => {
    const text = 'First line\tstill first\nsecond. Next.';
    expect(sentenceAt(text, 'second')).toBe('First line\tstill first\nsecond.');
    expect(sentenceAt(text, 'Next')).toBe('Next.');
    expect(sentenceAt(text, 'still')).toBe('First line\tstill first\nsecond.');
  });

  it('keeps closing quotes and brackets with the sentence', () => {
    const quoted = 'He said, "Hello." Then he left.';
    check(quoted, 'Hello', 'He said, "Hello."');
    check(quoted, 'left', 'Then he left.');
    const asked = 'She asked, "Why?" He answered.';
    check(asked, 'Why', 'She asked, "Why?"');
    check(asked, 'answered', 'He answered.');
    const bracketed = 'It works (I think.) Next.';
    check(bracketed, 'think', 'It works (I think.)');
    check(bracketed, 'Next', 'Next.');
  });

  it('keeps runs of terminators together', () => {
    const text = 'Really?! Yes.';
    expect(sentenceAt(text, 'Really')).toBe('Really?!');
    expect(sentenceAt(text, 'Yes')).toBe('Yes.');
  });

  it('splits CJK sentences on 。！？', () => {
    const text = '这是第一句。这是第二句！最后一句？';
    expect(sentenceAt(text, '第一句')).toBe('这是第一句。');
    expect(sentenceAt(text, '第二句')).toBe('这是第二句！');
    expect(sentenceAt(text, '最后')).toBe('最后一句？');
  });

  it('handles mixed CJK and English sentences', () => {
    const text = '中文句子。Next sentence.';
    expect(sentenceAt(text, '中文')).toBe('中文句子。');
    expect(sentenceAt(text, 'Next')).toBe('Next sentence.');
    expect(sentenceAt(text, 'sentence')).toBe('Next sentence.');
  });

  it('handles sentences without a space after the full stop', () => {
    const text = 'One.Two.';
    expect(sentenceAt(text, 'One')).toBe('One.');
    expect(sentenceAt(text, 'Two')).toBe('Two.');
  });

  it('attaches a token in inter-sentence whitespace to the next sentence', () => {
    const text = 'One.   Two.';
    expect(extractSentenceAt(text, 4, 5)).toBe('Two.');
    expect(extractSentenceAt(text, 5, 6)).toBe('Two.');
  });

  it('clamps out-of-range offsets instead of throwing', () => {
    const text = 'One. Two.';
    expect(extractSentenceAt(text, 100, 200)).toBe('Two.');
    expect(extractSentenceAt(text, 2, 100)).toBe('One.');
    expect(extractSentenceAt(text, 7, 100)).toBe('Two.');
    expect(extractSentenceAt(text, -10, -1)).toBe('One.');
    expect(extractSentenceAt(text, -3, 2)).toBe('One.');
    expect(extractSentenceAt(text, 5, 999)).toBe('Two.');
  });

  it('returns an empty string for empty or inverted ranges and bad offsets', () => {
    expect(extractSentenceAt('One. Two.', 0, 0)).toBe('');
    expect(extractSentenceAt('One. Two.', 5, 5)).toBe('');
    expect(extractSentenceAt('One. Two.', 5, 3)).toBe('');
    expect(extractSentenceAt('One. Two.', 9, 9)).toBe('');
    expect(extractSentenceAt('One. Two.', Number.NaN, 2)).toBe('');
    expect(extractSentenceAt('One. Two.', 0, Number.POSITIVE_INFINITY)).toBe('');
  });

  it('returns an empty string for empty text', () => {
    expect(extractSentenceAt('', 0, 1)).toBe('');
    expect(extractSentenceAt('', -3, 99)).toBe('');
  });

  it('trims outer whitespace of the returned sentence but not inner whitespace', () => {
    const text = 'One.  Two with space   ';
    expect(sentenceAt(text, 'space')).toBe('Two with space');
    expect(sentenceAt(text, 'Two')).toBe('Two with space');
  });

  it('does not mutate the input text', () => {
    const text = 'Mr. Smith arrived. He sat down.';
    const before = text;
    sentenceAt(text, 'arrived');
    expect(text).toBe(before);
    expect(sentenceAt('A   bee. C.', 'bee')).toBe('A   bee.');
  });
});
