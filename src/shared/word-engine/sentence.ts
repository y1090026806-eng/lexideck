/**
 * Sentence extraction for the shared word engine.
 *
 * `ClickableText` knows a token's UTF-16 offset in the original text; the word
 * popover needs the complete sentence around that token. This module is a pure
 * function (no DOM, no React) so it can be unit-tested and reused by services.
 *
 * Segments are terminated by `.`, `!`, `?` (and the CJK equivalents `。！？`),
 * plus any trailing closing quotes/brackets. The following never end a
 * sentence: decimal points (`3.14`), ellipses (`...`), common abbreviations
 * (`Mr.`, `Dr.`, `etc.`, `e.g.`, `U.S.` ...), dotted acronyms (`U.S.`, `a.m.`)
 * and single-letter initials / name abbreviations (`J. K. Rowling`).
 *
 * Returned sentences are trimmed, but every whitespace character *inside* the
 * sentence is preserved exactly as it appears in the source text.
 */

/** A half-open `[start, end)` range into the original text. */
interface SentenceSpan {
  start: number;
  end: number;
}

const ASCII_LETTER = /[A-Za-z]/;
const DIGIT = /[0-9]/;
const WHITESPACE = /\s/;

const TERMINATORS = new Set(['.', '!', '?', '。', '！', '？']);
const CJK_TERMINATORS = new Set(['。', '！', '？']);
const CLOSING_CHARS = new Set(['"', "'", '”', '’', ')', ']', '}', '»', '）', '】', '》', '」', '』']);

/**
 * Abbreviations whose trailing period must not end the sentence.
 * Keys are lowercase and exclude the trailing period.
 */
const ABBREVIATIONS = new Set([
  'mr', 'mrs', 'ms', 'dr', 'prof', 'st', 'vs', 'etc', 'e.g', 'i.e',
  'a.m', 'p.m', 'u.s', 'u.k', 'u.s.a', 'ph.d', 'jr', 'sr', 'inc', 'ltd',
  'co', 'mt', 'blvd', 'ave', 'rd', 'jan', 'feb', 'mar', 'apr', 'jun',
  'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec',
]);

/**
 * Dotted acronym / initialism: `U.S.`, `U.S`, `a.m.`, `e.g.`, `J.R.R.`...
 * Every internal dot is preceded by a single letter, so multi-letter words
 * such as `Hello.World` never match.
 */
const DOTTED_TOKEN = /^(?:[A-Za-z]\.)+[A-Za-z]?\.?$/;

/** True when character `ch` is an ASCII letter. */
function isLetter(ch: string | undefined): boolean {
  return ch !== undefined && ASCII_LETTER.test(ch);
}

/** True when character `ch` is an ASCII digit. */
function isDigit(ch: string | undefined): boolean {
  return ch !== undefined && DIGIT.test(ch);
}

/** Scan left over letters and dots, stopping before `periodIndex`. */
function scanTokenStart(text: string, periodIndex: number): number {
  let index = periodIndex;
  while (index > 0) {
    const ch = text[index - 1];
    if (ch === undefined || (!isLetter(ch) && ch !== '.')) {
      break;
    }
    index -= 1;
  }
  return index;
}

/** Scan right over letters and dots, starting after `periodIndex`. */
function scanTokenEnd(text: string, periodIndex: number): number {
  let index = periodIndex + 1;
  while (index < text.length) {
    const ch = text[index];
    if (ch === undefined || (!isLetter(ch) && ch !== '.')) {
      break;
    }
    index += 1;
  }
  return index;
}

/**
 * Decide whether the period at `periodIndex` is part of an abbreviation,
 * acronym, initial or decimal rather than a sentence terminator.
 */
function isNonTerminatingPeriod(text: string, periodIndex: number): boolean {
  const previous = text[periodIndex - 1];
  const next = text[periodIndex + 1];

  // Decimal point: `3.14`, `1.5m`.
  if (isDigit(previous) && isDigit(next)) {
    return true;
  }

  // Ellipsis (`...`) is treated as a pause, never a hard sentence break.
  if (next === '.' || previous === '.') {
    return true;
  }

  const tokenStart = scanTokenStart(text, periodIndex);
  const tokenEnd = scanTokenEnd(text, periodIndex);
  const beforePeriod = text.slice(tokenStart, periodIndex);
  const fullToken = text.slice(tokenStart, tokenEnd);

  // Dotted acronym such as `U.S.`, `a.m.`, `e.g.`, `J.R.R.`.
  if (DOTTED_TOKEN.test(fullToken)) {
    return true;
  }

  // `1st.` / `2nd.` must still end the sentence.
  const charBeforeToken = tokenStart > 0 ? text[tokenStart - 1] : undefined;
  if (isDigit(charBeforeToken)) {
    return false;
  }

  // Known abbreviation (`Mr.`, `Dr.`, `etc.`, `vs.` ...).
  if (ABBREVIATIONS.has(beforePeriod.toLowerCase())) {
    return true;
  }

  // Single uppercase initial / name abbreviation: `J. K. Rowling`.
  if (/^[A-Z]$/.test(beforePeriod)) {
    return true;
  }

  return false;
}

/**
 * Split `text` into sentence spans. Whitespace *between* sentences is excluded
 * from every span; whitespace inside a sentence is left untouched.
 */
function findSentenceSpans(text: string): SentenceSpan[] {
  const spans: SentenceSpan[] = [];
  const length = text.length;
  let segmentStart = 0;
  let index = 0;

  while (index < length) {
    const ch = text[index];
    if (ch === undefined || !TERMINATORS.has(ch)) {
      index += 1;
      continue;
    }

    if (ch === '.' && isNonTerminatingPeriod(text, index)) {
      index += 1;
      continue;
    }

    // Consume a run of terminators (`?!`, `!!`, `！？`, ...) so they stay in
    // the same sentence, then any immediately following closing quotes/brackets.
    let end = index + 1;
    while (end < length) {
      const next = text[end];
      if (next !== undefined && TERMINATORS.has(next)) {
        end += 1;
        continue;
      }
      break;
    }
    if (CJK_TERMINATORS.has(ch)) {
      // CJK terminators do not merge with a following ASCII `.` of a decimal,
      // so only absorb CJK runs and closing punctuation.
      while (end < length) {
        const next = text[end];
        if (next !== undefined && CLOSING_CHARS.has(next)) {
          end += 1;
          continue;
        }
        break;
      }
    } else {
      while (end < length) {
        const next = text[end];
        if (next !== undefined && (TERMINATORS.has(next) || CLOSING_CHARS.has(next))) {
          end += 1;
          continue;
        }
        break;
      }
    }

    spans.push({ start: segmentStart, end });

    let nextStart = end;
    while (nextStart < length) {
      const next = text[nextStart];
      if (next !== undefined && WHITESPACE.test(next)) {
        nextStart += 1;
        continue;
      }
      break;
    }
    segmentStart = nextStart;
    index = nextStart;
  }

  if (segmentStart < length) {
    spans.push({ start: segmentStart, end: length });
  }

  return spans;
}

/**
 * Return the complete sentence of `text` that contains the token range
 * `[tokenStart, tokenEnd)`.
 *
 * - Out-of-range offsets are clamped: a range entirely past the end is clamped
 *   onto the last character (last sentence); a range entirely before the start
 *   is clamped onto the first character (first sentence).
 * - Empty text, non-finite offsets and empty/inverted ranges return `''`.
 * - The returned sentence is trimmed on the outside; internal whitespace is
 *   preserved verbatim.
 * - `text` is never mutated.
 */
export function extractSentenceAt(
  text: string,
  tokenStart: number,
  tokenEnd: number,
): string {
  if (typeof text !== 'string' || text.length === 0) {
    return '';
  }
  if (!Number.isFinite(tokenStart) || !Number.isFinite(tokenEnd)) {
    return '';
  }

  const rawStart = Math.trunc(tokenStart);
  const rawEnd = Math.trunc(tokenEnd);
  if (rawEnd <= rawStart) {
    return '';
  }

  const length = text.length;
  let start: number;
  let end: number;
  if (rawStart >= length) {
    // Token entirely past the end: clamp it onto the final character.
    start = length - 1;
    end = length;
  } else if (rawEnd <= 0) {
    // Token entirely before the start: clamp it onto the first character.
    start = 0;
    end = 1;
  } else {
    start = Math.max(0, rawStart);
    end = Math.min(length, rawEnd);
    if (end <= start) {
      end = Math.min(length, start + 1);
    }
  }

  const spans = findSentenceSpans(text);
  if (spans.length === 0) {
    return '';
  }

  let chosen = spans.find((span) => start >= span.start && start < span.end);
  if (chosen === undefined) {
    // The token starts in inter-sentence whitespace: attach it to the next
    // sentence, or to the last one when there is no next sentence.
    chosen = spans.find((span) => span.start >= start) ?? spans[spans.length - 1];
  }
  if (chosen === undefined) {
    return '';
  }

  return text.slice(chosen.start, chosen.end).trim();
}
