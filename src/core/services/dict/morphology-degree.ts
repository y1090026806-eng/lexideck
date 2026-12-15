import type { CandidateSink } from './morphology-shared';
import { isDoubledConsonant, isVowel } from './morphology-shared';

/** Shared `-er` / `-est` stem resolver (comparatives and agent nouns). */
function addDegreeStem(stem: string, push: CandidateSink): void {
  if (stem.length < 3) return;
  if (stem.endsWith('ch') || stem.endsWith('sh') || stem.endsWith('ck')) {
    push(stem);
    return;
  }
  const last = stem[stem.length - 1] ?? '';
  if (isDoubledConsonant(stem)) {
    if (last === 's' || last === 'f' || last === 'z') {
      push(stem);
      return;
    }
    if (last === 'd' || (last === 'l' && stem.length >= 5)) {
      push(stem);
      push(stem.slice(0, -1));
      return;
    }
    if (last === 'l') {
      push(stem);
      return;
    }
    push(stem.slice(0, -1));
    return;
  }
  if (isVowel(last)) {
    if (last === 'u') push(`${stem}e`);
    else push(stem);
    return;
  }
  if (stem.length === 3 && isVowel(stem[1] ?? '') && !isVowel(stem[0] ?? '') && last !== 'x') {
    push(`${stem}e`);
    return;
  }
  push(`${stem}e`);
  push(stem);
}

/** Comparative / superlative `-er` / `-est` (regular; comparatives are irregular data). */
export function addDegreeCandidates(word: string, push: CandidateSink): void {
  if (word.endsWith('ier') && word.length > 3) {
    push(`${word.slice(0, -3)}y`);
    return;
  }
  if (word.endsWith('iest') && word.length > 4) {
    push(`${word.slice(0, -4)}y`);
    return;
  }
  if (word.endsWith('er') && word.length > 3) {
    addDegreeStem(word.slice(0, -2), push);
    return;
  }
  if (word.endsWith('est') && word.length > 4) {
    addDegreeStem(word.slice(0, -3), push);
  }
}
