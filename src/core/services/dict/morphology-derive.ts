import type { CandidateSink } from './morphology-shared';
import { endsWithVowel, isDoubledConsonant, isVowel } from './morphology-shared';
import { LY_EXCEPTIONS } from './irregulars';

/** Adverbs in `-ly`: `quickly -> quick`, `happily -> happy`, `simply -> simple`. */
export function addAdverbCandidates(word: string, push: CandidateSink): void {
  if (!word.endsWith('ly') || word.length <= 3) return;
  const exception = LY_EXCEPTIONS[word];
  if (exception !== undefined) {
    for (const base of exception) push(base);
    return;
  }
  if (word.endsWith('ically')) {
    push(word.slice(0, -4));
    push(word.slice(0, -2));
    return;
  }
  if (word.endsWith('ily')) {
    push(`${word.slice(0, -3)}y`);
    return;
  }
  const stem = word.slice(0, -2);
  if (stem.length < 2) return;
  if (endsWithVowel(stem)) {
    push(stem.endsWith('u') ? `${stem}e` : stem);
    return;
  }
  if (stem.endsWith('l') && !stem.endsWith('ll')) {
    // -le adjectives (simple/gentle/terrible/possible) vs vowel+l stems
    // (final/careful/real/usual) that keep the bare stem.
    if (!isVowel(stem[stem.length - 2] ?? '')) {
      push(`${stem}e`);
      push(stem);
    } else {
      push(stem);
    }
    return;
  }
  push(stem);
}

/** Common derivational suffixes: -tion/-sion/-ment/-ness/-ful/-less/-able/-ive/-ous/-al/-ity/-ize. */
export function addDerivationCandidates(word: string, push: CandidateSink): void {
  if (word.endsWith('ation') && word.length > 5) {
    const stem = word.slice(0, -5);
    if (stem.length >= 2) {
      push(`${stem}ate`);
      push(`${stem}e`);
      push(stem);
    }
    return;
  }
  if (word.endsWith('tion') && word.length > 4) {
    const stem = word.slice(0, -4);
    if (stem.length < 2) return;
    if (stem.endsWith('c')) {
      push(`${stem}t`);
      push(`${stem}e`);
    } else if (stem.endsWith('u')) {
      push(`${stem}te`);
      push(`${stem}t`);
    } else {
      push(`${stem}t`);
      push(`${stem}e`);
      push(stem);
    }
    return;
  }
  if (word.endsWith('sion') && word.length > 4) {
    const stem = word.slice(0, -4);
    if (stem.length < 2) return;
    if (stem.endsWith('ss')) push(stem);
    else {
      push(stem);
      push(`${stem}e`);
    }
    return;
  }
  if (word.endsWith('ment') && word.length > 5) {
    const stem = word.slice(0, -4);
    if (stem.length >= 3) push(stem.endsWith('u') ? `${stem}e` : stem);
    return;
  }
  if (word.endsWith('ness') && word.length > 5) {
    const stem = word.slice(0, -4);
    if (stem.endsWith('i')) {
      push(`${stem.slice(0, -1)}y`);
      return;
    }
    push(stem);
    if (stem.endsWith('ful')) push(stem.slice(0, -3));
    else if (stem.endsWith('less')) push(stem.slice(0, -4));
    return;
  }
  if (word.endsWith('ful') && word.length > 4) {
    const stem = word.slice(0, -3);
    push(stem.endsWith('i') ? `${stem.slice(0, -1)}y` : stem);
    return;
  }
  if (word.endsWith('less') && word.length > 5) {
    const stem = word.slice(0, -4);
    push(stem.endsWith('i') ? `${stem.slice(0, -1)}y` : stem);
    return;
  }
  if (word.endsWith('able') && word.length > 5) {
    const stem = word.slice(0, -4);
    if (stem.length < 2) return;
    if (isDoubledConsonant(stem) && !'ls'.includes(stem[stem.length - 1] ?? '')) {
      push(stem.slice(0, -1));
      push(stem);
    } else if (stem.endsWith('e')) {
      push(stem);
    } else if (stem.endsWith('i')) {
      push(`${stem.slice(0, -1)}y`);
    } else if (stem.endsWith('ic')) {
      push(`${stem.slice(0, -2)}y`);
      push(stem);
    } else {
      push(stem);
      push(`${stem}e`);
    }
    return;
  }
  if (word.endsWith('ive') && word.length > 4) {
    const stem = word.slice(0, -3);
    if (stem.length >= 2) {
      push(stem);
      push(`${stem}e`);
    }
    return;
  }
  if (word.endsWith('ous') && word.length > 4) {
    const stem = word.slice(0, -3);
    if (stem.length < 2) return;
    if (stem.endsWith('i')) {
      push(`${stem.slice(0, -1)}y`);
      push(stem);
    } else {
      push(stem);
      push(`${stem}e`);
    }
    return;
  }
  if (word.endsWith('al') && word.length > 3) {
    const stem = word.slice(0, -2);
    if (stem.length < 2) return;
    if (stem.endsWith('i')) {
      push(`${stem.slice(0, -1)}y`);
      push(stem);
    } else {
      push(stem);
      if (!endsWithVowel(stem)) push(`${stem}e`);
    }
    return;
  }
  if (word.endsWith('ity') && word.length > 4) {
    const stem = word.slice(0, -3);
    if (stem.length < 2) return;
    if (stem.endsWith('il')) {
      push(`${stem}e`);
      push(`${stem.slice(0, -2)}le`);
    } else {
      push(stem);
      if (!endsWithVowel(stem)) push(`${stem}e`);
    }
    return;
  }
  if ((word.endsWith('ize') || word.endsWith('ise')) && word.length > 4) {
    const stem = word.slice(0, -3);
    if (stem.length < 3) return;
    push(stem);
    if (stem.endsWith('s')) push(`${stem}is`);
    else if (
      stem.endsWith('or') ||
      stem.endsWith('ar') ||
      stem.endsWith('og') ||
      stem.endsWith('ath')
    ) {
      push(`${stem}y`);
    }
  }
}
