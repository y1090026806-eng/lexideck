import type { ContextVocabItem } from '../../schema/common';

/**
 * Curriculum standard tier for a headword from the Chinese High School English
 * Curriculum Standard (2017 edition, 2025 revision, Appendix 2):
 * - `basic`: compulsory education foundation vocabulary (no star)
 * - `compulsory`: senior high compulsory course vocabulary (`*`)
 * - `selective`: senior high selective compulsory / Gaokao vocabulary (`**`)
 * - `reference`: appendix reference table (countries, nationalities, adjectives)
 */
export type CurriculumLevel = 'basic' | 'compulsory' | 'selective' | 'reference';

/**
 * One curated entry in the offline high-school core dictionary.
 *
 * `word`, `phonetic`, `pos` and `meaning` are mandatory and must never be
 * empty. `collocations` holds one or more short teaching chunks (English
 * phrase plus a concise Chinese gloss). `isFamiliarWordNewMeaning` marks a
 * familiar word whose high-school reading often tests a less obvious sense
 * ("熟词生义"), such as `address` = 处理 / `fine` = 罚款 / `stand` = 忍受.
 *
 * Curriculum-only entries omit IPA phonetics (`''`) and collocations (`[]`)
 * rather than fabricating them, and carry `curriculumSource` to identify the
 * textbook / ECDICT source of the Chinese gloss.
 */
export interface DictEntry {
  word: string;
  phonetic: string;
  pos: string;
  meaning: string;
  collocations: string[];
  isFamiliarWordNewMeaning?: boolean;
  curriculumLevel?: CurriculumLevel;
  curriculumSource?: string;
}

/** Dictionary map keyed by lowercase base word (lemma). */
export type CoreDict = Record<string, DictEntry>;

/** Which tier of the three-level lookup produced the result. */
export type LookupSource = 'contextVocab' | 'core-dict' | 'none';

/** Honest fallback shown when neither contextVocab nor the offline dictionary has the word. */
export const NOT_FOUND_MESSAGE = '暂未收录，可结合上下文理解';

export interface LookupInput {
  /** Word as clicked in the text (case / curly apostrophes are normalized). */
  word: string;
  /** The material's curated context vocabulary; highest lookup priority. */
  contextVocab?: readonly ContextVocabItem[];
  /** Injectable dictionary for tests; defaults to the bundled core-dict.json. */
  dict?: CoreDict;
}

export interface LookupResult {
  found: boolean;
  source: LookupSource;
  /** Normalized surface form: lowercase, straight apostrophes, trimmed. */
  word: string;
  /** Original surface form as supplied by the caller (trimmed). */
  surface: string;
  /** Lemma used for matching / the WORD_LOOKUP event. */
  lemma: string;
  phonetic?: string;
  pos?: string;
  /** Meaning in this material; present only when contextVocab matched. */
  contextMeaning?: string;
  /**
   * Base / dictionary meaning kept as auxiliary reference. When both tiers
   * match, this prefers the context item's `baseMeaning` and falls back to
   * the offline dictionary meaning.
   */
  baseMeaning?: string;
  /** The matched offline dictionary meaning, if the dictionary tier matched. */
  dictionaryMeaning?: string;
  /** Familiar word with a new meaning: from contextVocab when that tier wins. */
  isFamiliarWordNewMeaning: boolean;
  /** Context note (often a collocation hint) from the matched contextVocab item. */
  note?: string;
  /** Collocation hints from the matched dictionary entry. */
  collocations: string[];
  /** Curriculum tier when the matched dictionary entry belongs to the standard list. */
  curriculumLevel?: CurriculumLevel;
  /** Source label present only when the displayed meaning comes from the curriculum dataset. */
  curriculumSource?: string;
  contextItem?: ContextVocabItem;
  dictionaryEntry?: DictEntry;
  /** Set only when `found` is false. */
  message?: string;
}
