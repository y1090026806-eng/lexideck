import { addDegreeCandidates } from './morphology-degree';
import { addAdverbCandidates, addDerivationCandidates } from './morphology-derive';
import { addIngCandidates, addPastCandidates, addPluralCandidates } from './morphology-inflect';
import { addPrefixCandidates } from './morphology-prefix';
import type { CandidateSink } from './morphology-shared';
import { DIRECT_BASES } from './irregulars';

/**
 * Deterministic, dictionary-free English lemmatizer used by the three-tier
 * word lookup.
 *
 * `getLemmaCandidates(rawWord)` returns an ordered, de-duplicated candidate
 * list. The order is:
 *   1. irregular forms / contractions / abbreviations / possessives
 *   2. regular suffixes (-s/-es/-ies/-ves, -ed, -ing, -er/-est, -ly, common
 *      derivational suffixes)
 *   3. prefix stripping (un-/re-/dis-/im-/in-/non-/pre-/mis-/over-/under-...)
 *   4. the normalized original word as the final fallback
 *
 * The function never throws and never returns duplicates. `lookupWord` tries
 * the exact normalized word before these candidates, so keeping the original
 * last means an exact dictionary headword (e.g. `teacher`, `quickly`) always
 * wins over a derived stem.
 *
 * Suffix rules live in `morphology-*.ts`; irregular data lives in
 * `irregular-*.ts` (re-exported by `irregulars.ts`).
 */

const CURLY_APOSTROPHES = /[\u2018\u2019\u02bc\u2032\u0060]/g;
const EDGE_PUNCTUATION = /^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu;
const HAS_LETTER = /\p{L}/u;

/**
 * Normalizes a raw surface word: curly apostrophes -> `'`, trim, lowercase,
 * and strip leading/trailing punctuation that is not a letter, digit or
 * apostrophe. Returns `''` for empty / punctuation-only input.
 */
export function normalizeWord(rawWord: string): string {
  if (typeof rawWord !== 'string') return '';
  return rawWord
    .replace(CURLY_APOSTROPHES, "'")
    .trim()
    .toLowerCase()
    .replace(EDGE_PUNCTUATION, '');
}

function possessiveStem(word: string): string | null {
  if (word.endsWith("'s") && word.length > 2) return word.slice(0, -2);
  if (word.endsWith("'") && word.length > 1) return word.slice(0, -1);
  return null;
}

/**
 * Returns ordered, de-duplicated lemma candidates for `rawWord`.
 * Empty / letter-less input returns `[]`; the function never throws.
 */
export function getLemmaCandidates(rawWord: string): string[] {
  const word = normalizeWord(rawWord);
  if (word.length === 0 || !HAS_LETTER.test(word)) return [];
  const result: string[] = [];
  const push: CandidateSink = (candidate) => {
    if (candidate.length > 0 && !result.includes(candidate)) result.push(candidate);
  };

  // 1. Irregular forms, contractions, abbreviations and self-mapped bases.
  const direct = DIRECT_BASES.get(word);
  if (direct !== undefined) {
    for (const base of direct) push(base);
    push(word);
    return result;
  }

  // 1b. Possessives: teacher's / teachers' / students' / children's.
  if (word.includes("'")) {
    const stem = possessiveStem(word);
    if (stem !== null) {
      const stemDirect = DIRECT_BASES.get(stem);
      if (stemDirect !== undefined) for (const base of stemDirect) push(base);
      else addPluralCandidates(stem, push);
      push(stem);
      push(word);
      return result;
    }
  }

  // 2. Regular inflectional + derivational suffixes.
  addPluralCandidates(word, push);
  addPastCandidates(word, push);
  addIngCandidates(word, push);
  addDegreeCandidates(word, push);
  addAdverbCandidates(word, push);
  addDerivationCandidates(word, push);

  // 3. Prefix stripping.
  addPrefixCandidates(word, push);

  // 4. Normalized original as the final fallback.
  push(word);
  return result;
}
