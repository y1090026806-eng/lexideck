/** Shared helpers and callback type for the morphological suffix rules. */

export type CandidateSink = (candidate: string) => void;

export function isVowel(ch: string): boolean {
  return 'aeiouy'.includes(ch);
}

export function endsWithVowel(stem: string): boolean {
  return stem.length > 0 && isVowel(stem[stem.length - 1] ?? '');
}

export function isDoubledConsonant(stem: string): boolean {
  if (stem.length < 2) return false;
  const last = stem[stem.length - 1] ?? '';
  const prev = stem[stem.length - 2] ?? '';
  return last === prev && !isVowel(last);
}
