import type { CandidateSink } from './morphology-shared';
import { isDoubledConsonant, isVowel } from './morphology-shared';
import { IE_PLURAL_BASES } from './irregulars';

/** `-s` / `-es` / `-ies` / `-ves` plural and third-person forms. */
export function addPluralCandidates(word: string, push: CandidateSink): void {
  if (word.endsWith('ies') && word.length > 3) {
    if (IE_PLURAL_BASES.has(word)) push(word.slice(0, -1));
    else push(`${word.slice(0, -3)}y`);
    return;
  }
  if (word.endsWith('ves') && word.length > 3) {
    const stem = word.slice(0, -3);
    if (stem.endsWith('i')) {
      push(`${stem}fe`);
      push(`${stem}ve`);
    } else {
      push(`${stem}f`);
      push(`${stem}ve`);
    }
    return;
  }
  if (word.endsWith('es') && word.length > 2) {
    const drop2 = word.slice(0, -2);
    const drop1 = word.slice(0, -1);
    if (word.endsWith('sses') || word.endsWith('ches') || word.endsWith('shes') || word.endsWith('xes')) {
      push(drop2);
      push(drop1);
    } else if (word.endsWith('ses') || word.endsWith('zes')) {
      push(drop1);
      push(drop2);
    } else if (word.endsWith('oes')) {
      if (word === 'shoes' || word === 'toes' || word === 'canoes') {
        push(drop1);
        push(drop2);
      } else {
        push(drop2);
        push(drop1);
      }
    } else {
      push(drop1);
      push(drop2);
    }
    return;
  }
  if (
    word.endsWith('s') &&
    word.length > 2 &&
    !word.endsWith('ss') &&
    !word.endsWith('us') &&
    !word.endsWith('is')
  ) {
    push(word.slice(0, -1));
  }
}

/** Regular past tense / past participle `-ed` (irregulars are handled earlier). */
export function addPastCandidates(word: string, push: CandidateSink): void {
  if (word.endsWith('ied') && word.length > 3) {
    // died/tied/lies-like: base is the word minus the final `d`.
    if (word.length === 4) push(word.slice(0, -1));
    else push(`${word.slice(0, -3)}y`);
    return;
  }
  if (!word.endsWith('ed') || word.length <= 3) return;
  const stem = word.slice(0, -2);
  if (stem.length < 2) return;
  if (stem.length === 2) {
    if (stem === 'dy' || stem === 'ey') {
      push(`${stem}e`);
      return;
    }
    if (!['us', 'ag', 'ic', 'su', 'ac'].includes(stem)) return;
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
  if (stem.endsWith('ck')) {
    push(stem);
    if (stem.length >= 6) push(stem.slice(0, -1));
    return;
  }
  if (stem.endsWith('e')) {
    push(`${stem}e`);
    return;
  }
  if (last === 'u') {
    push(`${stem}e`);
    return;
  }
  if (isVowel(last)) {
    push(stem);
    return;
  }
  push(`${stem}e`);
  push(stem);
}

/** Present participle / gerund `-ing`, including `-ying` and doubled consonants. */
export function addIngCandidates(word: string, push: CandidateSink): void {
  if (!word.endsWith('ing') || word.length <= 4) return;
  if (word.endsWith('ying')) {
    const stem = word.slice(0, -4);
    if (stem.length === 0) return;
    push(stem.length === 1 ? `${stem}ie` : `${stem}y`);
    return;
  }
  const stem = word.slice(0, -3);
  if (stem.length === 2) {
    if (stem === 'go' || stem === 'do' || stem === 'be') push(stem);
    else if (stem === 'us') push('use');
    return;
  }
  if (stem.length < 3) return;
  const last = stem[stem.length - 1] ?? '';
  if (isDoubledConsonant(stem)) {
    if (last === 'l' || last === 's' || last === 'f' || last === 'z') {
      push(stem);
      return;
    }
    if (last === 'd') {
      push(stem);
      push(stem.slice(0, -1));
      return;
    }
    push(stem.slice(0, -1));
    return;
  }
  if (stem.endsWith('ck')) {
    push(stem);
    if (stem.length >= 6) push(stem.slice(0, -1));
    return;
  }
  if (isVowel(last)) {
    push(stem);
    return;
  }
  // Three-letter CVC stems almost always drop a silent `e`: mak -> make,
  // not -> note, car -> care. `x` never takes a silent `e` (box -> boxe noise
  // is avoided by treating it like any other consonant).
  if (
    stem.length === 3 &&
    isVowel(stem[1] ?? '') &&
    !isVowel(stem[0] ?? '') &&
    last !== 'x'
  ) {
    push(`${stem}e`);
    return;
  }
  push(`${stem}e`);
  push(stem);
}
