import type { ContextVocabItem } from '../../schema/common';
import { DEFAULT_DICT } from './default-dict';
import { getLemmaCandidates, normalizeWord } from './lemmatizer';
import {
  NOT_FOUND_MESSAGE,
  type CoreDict,
  type DictEntry,
  type LookupInput,
  type LookupResult,
  type LookupSource,
} from './types';

function isDictEntry(value: unknown): value is DictEntry {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  if (
    typeof record.word !== 'string' ||
    typeof record.phonetic !== 'string' ||
    typeof record.pos !== 'string' ||
    typeof record.meaning !== 'string' ||
    record.meaning.trim().length === 0
  ) {
    return false;
  }
  if (!Array.isArray(record.collocations)) return false;
  return record.collocations.every((item) => typeof item === 'string');
}

function findDictMatch(
  dict: CoreDict,
  candidates: readonly string[],
): { key: string; entry: DictEntry } | undefined {
  for (const key of candidates) {
    if (key.length === 0) continue;
    if (!Object.prototype.hasOwnProperty.call(dict, key)) continue;
    const entry: unknown = dict[key];
    if (isDictEntry(entry)) return { key, entry };
  }
  return undefined;
}

interface ContextMatch {
  item: ContextVocabItem;
  candidate: string;
  wordNorm: string;
  lemmaNorm: string;
}

function findContextMatch(
  items: readonly ContextVocabItem[] | undefined,
  candidates: readonly string[],
): ContextMatch | undefined {
  if (items === undefined || items.length === 0) return undefined;
  const indexed = items.map((item) => {
    const wordNorm = normalizeWord(item.word);
    const rawLemma = normalizeWord(item.lemma);
    return { item, wordNorm, lemmaNorm: rawLemma.length > 0 ? rawLemma : wordNorm };
  });
  for (const candidate of candidates) {
    for (const entry of indexed) {
      if (entry.wordNorm === candidate || entry.lemmaNorm === candidate) {
        return { item: entry.item, candidate, wordNorm: entry.wordNorm, lemmaNorm: entry.lemmaNorm };
      }
    }
  }
  return undefined;
}

function buildCandidates(rawWord: string): string[] {
  const normalized = normalizeWord(rawWord);
  const candidates: string[] = [];
  const add = (value: string): void => {
    if (value.length > 0 && !candidates.includes(value)) candidates.push(value);
  };
  add(normalized);
  for (const candidate of getLemmaCandidates(rawWord)) add(candidate);
  return candidates;
}

/** Candidate order for dictionary matching: the context-matched candidate first. */
function dictCandidateOrder(candidates: readonly string[], context: ContextMatch | undefined): string[] {
  if (context === undefined) return [...candidates];
  return [context.candidate, ...candidates.filter((candidate) => candidate !== context.candidate)];
}

/**
 * Context flag wins whenever the item actually provides one (explicit true or
 * false); a raw item that omits the field falls back to the dictionary entry.
 */
function isNewMeaning(
  item: ContextVocabItem | undefined,
  entry: DictEntry | undefined,
): boolean {
  const contextFlag = item !== undefined ? item.isFamiliarWordNewMeaning : undefined;
  return contextFlag ?? entry?.isFamiliarWordNewMeaning ?? false;
}

function buildNotFound(rawSurface: string, normalized: string): LookupResult {
  return {
    found: false,
    source: 'none',
    word: normalized,
    surface: rawSurface,
    lemma: normalized,
    isFamiliarWordNewMeaning: false,
    collocations: [],
    message: NOT_FOUND_MESSAGE,
  };
}

/**
 * Three-tier word lookup, fully synchronous.
 *
 * Priority:
 *   1. `contextVocab` (matched by normalized word or lemma, in candidate order)
 *   2. `core-dict` (exact normalized word first, then lemma candidates)
 *   3. honest fallback: `found: false` with `NOT_FOUND_MESSAGE`
 *
 * Never throws, never mutates `input` / `contextVocab` / `dict`, and never
 * fabricates fields that the matched source did not provide.
 */
export function lookupWord(input: LookupInput): LookupResult {
  const rawSurface = typeof input.word === 'string' ? input.word.trim() : '';
  const normalized = normalizeWord(rawSurface);
  const contextItems = input.contextVocab;
  const dict: CoreDict = input.dict ?? DEFAULT_DICT;

  if (normalized.length === 0) return buildNotFound(rawSurface, normalized);

  const candidates = buildCandidates(rawSurface);
  const context = findContextMatch(contextItems, candidates);
  const dictMatch = findDictMatch(dict, dictCandidateOrder(candidates, context));

  const item = context?.item;
  const entry = dictMatch?.entry;
  const found = item !== undefined || entry !== undefined;
  if (!found) return buildNotFound(rawSurface, normalized);

  const source: LookupSource = item !== undefined ? 'contextVocab' : 'core-dict';
  const itemLemma = item !== undefined && typeof item.lemma === 'string' ? item.lemma.trim() : '';
  const lemma = item !== undefined ? itemLemma || normalized : dictMatch?.key ?? normalized;
  const baseMeaning = item !== undefined ? item.baseMeaning ?? entry?.meaning : entry?.meaning;
  const dictionaryMeaning = entry?.meaning;
  const phonetic = item?.phonetic ?? entry?.phonetic;
  const pos = item?.pos ?? entry?.pos;
  const contextMeaning = item?.contextMeaning;
  const note = item?.note;
  const curriculumLevel = entry?.curriculumLevel;
  const curriculumSource = entry?.curriculumSource;

  const result: LookupResult = {
    found: true,
    source,
    word: normalized,
    surface: rawSurface,
    lemma,
    isFamiliarWordNewMeaning: isNewMeaning(item, entry),
    collocations: entry !== undefined ? [...entry.collocations] : [],
    ...(contextMeaning !== undefined ? { contextMeaning } : {}),
    ...(baseMeaning !== undefined ? { baseMeaning } : {}),
    ...(dictionaryMeaning !== undefined ? { dictionaryMeaning } : {}),
    ...(phonetic !== undefined ? { phonetic } : {}),
    ...(pos !== undefined ? { pos } : {}),
    ...(note !== undefined ? { note } : {}),
    ...(curriculumLevel !== undefined ? { curriculumLevel } : {}),
    ...(curriculumSource !== undefined ? { curriculumSource } : {}),
    ...(item !== undefined ? { contextItem: item } : {}),
    ...(entry !== undefined ? { dictionaryEntry: entry } : {}),
  };
  return result;
}
