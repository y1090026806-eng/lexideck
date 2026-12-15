import type { ContextVocabItem } from '../../core/schema/common';
import { getLemmaCandidates, normalizeWord } from '../../core/services/dict/lemmatizer';

interface IndexedContextVocab {
  item: ContextVocabItem;
  wordNorm: string;
  lemmaNorm: string;
}

/**
 * Find the `contextVocab` entry a rendered token refers to, for highlighting.
 *
 * Matching mirrors tier 1 of `lookupWord` exactly: the normalized surface form
 * is tried first, then the lemmatizer's candidates in order, and an entry
 * matches when its own word or lemma (both normalized, lemma falling back to
 * the word) equals the candidate. Keeping the same candidate-outer order means
 * a token highlights the same entry a click would resolve to.
 *
 * Returns `undefined` when nothing matches (or no vocabulary is supplied), so
 * callers can leave unmatched tokens completely untouched.
 */
export function findContextVocabMatch(
  items: readonly ContextVocabItem[] | undefined,
  token: string,
): ContextVocabItem | undefined {
  if (items === undefined || items.length === 0) return undefined;
  const candidates: string[] = [];
  const addCandidate = (value: string): void => {
    if (value.length > 0 && !candidates.includes(value)) candidates.push(value);
  };
  addCandidate(normalizeWord(token));
  for (const candidate of getLemmaCandidates(token)) addCandidate(candidate);
  if (candidates.length === 0) return undefined;
  const indexed: IndexedContextVocab[] = items.map((item) => {
    const wordNorm = normalizeWord(item.word);
    const lemma = normalizeWord(item.lemma);
    return { item, wordNorm, lemmaNorm: lemma.length > 0 ? lemma : wordNorm };
  });
  for (const candidate of candidates) {
    for (const entry of indexed) {
      if (entry.wordNorm === candidate || entry.lemmaNorm === candidate) return entry.item;
    }
  }
  return undefined;
}
