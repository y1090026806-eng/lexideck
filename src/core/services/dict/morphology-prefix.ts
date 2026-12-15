import type { CandidateSink } from './morphology-shared';
import { DIRECT_BASES, LY_EXCEPTIONS } from './irregulars';
import { addDegreeCandidates } from './morphology-degree';
import { addIngCandidates, addPastCandidates, addPluralCandidates } from './morphology-inflect';

const PREFIXES: readonly string[] = [
  'under', 'inter', 'super', 'trans',
  'anti', 'over',
  'dis', 'mis', 'non', 'pre', 'sub', 'out',
  'un', 're', 'im', 'in', 'ir', 'il', 'en', 'co',
];

/** Short remainders that are still worth looking up after a prefix. */
const SHORT_PREFIX_BASES = new Set([
  'do', 'go', 'be', 'use', 'fit', 'eat', 'age', 'act', 'pay', 'try', 'see',
  'run', 'win', 'cut', 'put', 'set', 'let', 'get', 'hit', 'sit', 'lay', 'lie',
  'tie', 'die', 'fix', 'mix', 'box', 'ask', 'end', 'arm', 'own',
]);

export function addPrefixCandidates(word: string, push: CandidateSink): void {
  // `really` must not lose its stem and become `ally` via the `re-` prefix.
  if (Object.prototype.hasOwnProperty.call(LY_EXCEPTIONS, word)) return;
  for (const prefix of PREFIXES) {
    if (!word.startsWith(prefix)) continue;
    const rest = word.slice(prefix.length);
    if (rest.length < 3 && !SHORT_PREFIX_BASES.has(rest)) return;
    push(rest);
    const direct = DIRECT_BASES.get(rest);
    if (direct !== undefined) for (const base of direct) push(base);
    addPluralCandidates(rest, push);
    addPastCandidates(rest, push);
    addIngCandidates(rest, push);
    addDegreeCandidates(rest, push);
    return;
  }
}
