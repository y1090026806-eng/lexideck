/**
 * Pure cohesion-signal matching for the 衔接信号显影 toggle.
 *
 * Signals are normalised English words/phrases stored on each gap. Matching is
 * case-insensitive and whitespace-flexible, but never cuts inside a word: a
 * signal only matches on token boundaries so every `<mark>` wraps whole
 * ClickableText tokens and sentence offsets stay valid.
 */
import type { GapItem } from './types';

export interface TextRange {
  start: number;
  end: number;
}

export interface SignalSegment {
  kind: 'plain' | 'signal';
  text: string;
  /** UTF-16 offset of this segment inside the original text. */
  offset: number;
}

const WORD_CHAR = /[A-Za-z0-9]/;
const JOINER = /['’-]/;
const START_WORD = /^[A-Za-z0-9]/;
const END_WORD = /[A-Za-z0-9]$/;

/**
 * True when the character at `index` continues a word. A joiner (`'`, `’`,
 * `-`) only counts when it is followed (in `direction`) by a word character,
 * so "don't" keeps `don` from matching while the possessive "students'" still
 * lets a `students` signal match the whole rendered token.
 */
function continuesWord(text: string, index: number, direction: -1 | 1): boolean {
  const char = text[index];
  if (char === undefined) return false;
  if (WORD_CHAR.test(char)) return true;
  if (!JOINER.test(char)) return false;
  const adjacent = text[index + direction];
  return adjacent !== undefined && WORD_CHAR.test(adjacent);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Trim, collapse whitespace, drop blanks and de-duplicate case-insensitively. */
export function normalizeSignals(signals: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of signals) {
    const value = raw.trim().replace(/\s+/g, ' ');
    if (value.length === 0) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

/** Union of the given gaps' signals, preserving first-seen spelling and order. */
export function collectSignals(gaps: readonly GapItem[]): string[] {
  const raw: string[] = [];
  for (const gap of gaps) {
    for (const signal of gap.cohesionSignals) raw.push(signal);
  }
  return normalizeSignals(raw);
}

function mergeRanges(ranges: readonly TextRange[]): TextRange[] {
  const sorted = [...ranges].sort((a, b) => a.start - b.start || b.end - a.end);
  const merged: TextRange[] = [];
  for (const range of sorted) {
    const last = merged[merged.length - 1];
    if (last !== undefined && range.start < last.end) {
      if (range.end > last.end) last.end = range.end;
    } else {
      merged.push({ start: range.start, end: range.end });
    }
  }
  return merged;
}

/** All non-overlapping occurrences of any signal inside `text`, sorted. */
export function findSignalRanges(text: string, signals: readonly string[]): TextRange[] {
  const found: TextRange[] = [];
  for (const signal of normalizeSignals(signals)) {
    const pattern = new RegExp(escapeRegExp(signal).replace(/\s+/g, '\\s+'), 'gi');
    let match = pattern.exec(text);
    while (match !== null) {
      const value = match[0];
      if (value.length === 0) {
        pattern.lastIndex += 1;
      } else {
        const start = match.index;
        const end = start + value.length;
        const leftOk = !START_WORD.test(signal) || !continuesWord(text, start - 1, -1);
        const rightOk = !END_WORD.test(signal) || !continuesWord(text, end, 1);
        if (leftOk && rightOk) found.push({ start, end });
      }
      match = pattern.exec(text);
    }
  }
  return mergeRanges(found);
}

/** Split `text` into alternating plain / signal segments that re-join exactly. */
export function splitByRanges(text: string, ranges: readonly TextRange[]): SignalSegment[] {
  const segments: SignalSegment[] = [];
  let cursor = 0;
  for (const range of ranges) {
    const start = Math.min(Math.max(range.start, cursor), text.length);
    const end = Math.min(Math.max(range.end, start), text.length);
    if (end <= start) continue;
    if (start > cursor) segments.push({ kind: 'plain', text: text.slice(cursor, start), offset: cursor });
    segments.push({ kind: 'signal', text: text.slice(start, end), offset: start });
    cursor = end;
  }
  if (cursor < text.length) segments.push({ kind: 'plain', text: text.slice(cursor), offset: cursor });
  return segments;
}
