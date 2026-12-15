import { NOUN_GROUPS, SELF_BASES } from './irregular-nouns';
import { VERB_GROUPS } from './irregular-verbs';

/** Contractions and possessive-pronoun clitics, keyed by normalized form. */
export const CONTRACTIONS: Readonly<Record<string, readonly string[]>> = {
  "don't": ['do'],
  "doesn't": ['do'],
  "didn't": ['do'],
  "can't": ['can'],
  cannot: ['can'],
  "couldn't": ['could'],
  "won't": ['will'],
  "wouldn't": ['would'],
  "shan't": ['shall'],
  "shouldn't": ['should'],
  "mustn't": ['must'],
  "needn't": ['need'],
  "mightn't": ['might'],
  "isn't": ['be'],
  "aren't": ['be'],
  "wasn't": ['be'],
  "weren't": ['be'],
  "ain't": ['be'],
  "haven't": ['have'],
  "hasn't": ['have'],
  "hadn't": ['have'],
  "i'm": ['i', 'be'],
  "i've": ['have'],
  "i'll": ['will'],
  "i'd": ['would'],
  "you're": ['be'],
  "we're": ['be'],
  "they're": ['be'],
  "you've": ['have'],
  "we've": ['have'],
  "they've": ['have'],
  "you'll": ['will'],
  "we'll": ['will'],
  "they'll": ['will'],
  "it's": ['it', 'be'],
  "he's": ['he'],
  "she's": ['she'],
  "that's": ['that'],
  "there's": ['there', 'be'],
  "what's": ['what', 'be'],
  "who's": ['who', 'be'],
  "here's": ['here', 'be'],
  "where's": ['where', 'be'],
  "let's": ['let', 'us'],
};

const ABBREVIATIONS: Readonly<Record<string, readonly string[]>> = {
  sb: ['somebody'],
  sth: ['something'],
};

/** `-ly` words that are base words (or whose base is not `slice(0, -2)`). */
export const LY_EXCEPTIONS: Readonly<Record<string, readonly string[]>> = {
  early: ['early'],
  only: ['only'],
  family: ['family'],
  daily: ['day'],
  fully: ['full'],
  ally: ['ally'],
  holy: ['holy'],
  silly: ['silly'],
  ugly: ['ugly'],
  belly: ['belly'],
  jelly: ['jelly'],
  lily: ['lily'],
  bully: ['bully'],
  rally: ['rally'],
  reply: ['reply'],
  apply: ['apply'],
  supply: ['supply'],
  imply: ['imply'],
  multiply: ['multiply'],
  comply: ['comply'],
  rely: ['rely'],
  fly: ['fly'],
  sly: ['sly'],
  july: ['july'],
  wholly: ['whole'],
  especially: ['special', 'especial'],
  really: ['real'],
  // `-le` adjectives lose `-le` and take `-y` (`simple -> simply`), so the
  // regular `-ly` / `-l` rules cannot recover the base on their own.
  simply: ['simple'],
  gently: ['gentle'],
  possibly: ['possible'],
  terribly: ['terrible'],
  horribly: ['horrible'],
  probably: ['probable'],
  comfortably: ['comfortable'],
  nobly: ['noble'],
  humbly: ['humble'],
  doubly: ['double'],
  singly: ['single'],
  idly: ['idle'],
  subtly: ['subtle'],
  amply: ['ample'],
  visibly: ['visible'],
  notably: ['notable'],
  reasonably: ['reasonable'],
  suitably: ['suitable'],
  remarkably: ['remarkable'],
};

/** Normalized form -> ordered lemma candidates (irregular/contraction/abbr). */
export const DIRECT_BASES: ReadonlyMap<string, readonly string[]> = (() => {
  const table = new Map<string, string[]>();
  const add = (form: string, base: string): void => {
    const existing = table.get(form);
    if (existing === undefined) table.set(form, [base]);
    else if (!existing.includes(base)) existing.push(base);
  };
  for (const group of [...VERB_GROUPS, ...NOUN_GROUPS]) {
    const tokens = group.split(' ').filter((token) => token.length > 0);
    const base = tokens[0];
    if (base === undefined) continue;
    for (const form of tokens.slice(1)) {
      if (form !== base) add(form, base);
    }
  }
  for (const self of SELF_BASES) add(self, self);
  for (const [form, bases] of Object.entries(CONTRACTIONS)) {
    for (const base of bases) add(form, base);
  }
  for (const [form, bases] of Object.entries(ABBREVIATIONS)) {
    for (const base of bases) add(form, base);
  }
  return table;
})();
