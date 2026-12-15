/**
 * Static morphological data for the offline lemmatizer.
 *
 * Split by concern to keep every source file small:
 *   - `irregular-verbs.ts`  : irregular verb groups
 *   - `irregular-nouns.ts`  : irregular nouns, comparatives, self-mapped bases
 *   - `irregular-clitics.ts`: contractions, abbreviations, -ly exceptions, `DIRECT_BASES`
 */
export { DIRECT_BASES, LY_EXCEPTIONS } from './irregular-clitics';
export { IE_PLURAL_BASES } from './irregular-nouns';
