import coreDictJson from './core-dict.json';
import curriculumDictJson from './curriculum-dict.json';
import type { CoreDict, CurriculumLevel, DictEntry } from './types';

const LEVEL_MAP: Readonly<Record<string, CurriculumLevel>> = {
  b: 'basic',
  c: 'compulsory',
  s: 'selective',
  r: 'reference',
};

function isValidCoreEntry(value: unknown): value is DictEntry {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.word === 'string' &&
    typeof record.phonetic === 'string' &&
    typeof record.pos === 'string' &&
    typeof record.meaning === 'string' &&
    record.meaning.trim().length > 0 &&
    Array.isArray(record.collocations) &&
    record.collocations.every((item) => typeof item === 'string')
  );
}

/**
 * Builds the default offline dictionary by merging the curated `core-dict.json`
 * with the 2025 High School English Curriculum Standard vocabulary list.
 *
 * Precedence & honesty rules:
 * - If a word exists in `core-dict.json`, ALL curated fields are preserved
 *   unchanged and only `curriculumLevel` is attached (never `curriculumSource`,
 *   because the displayed gloss comes from `core-dict.json`).
 * - If a word exists only in `curriculum-dict.json`, an honest entry is added
 *   with empty `phonetic` and `collocations` plus `curriculumLevel` and
 *   `curriculumSource`.
 */
export function buildDefaultDict(): CoreDict {
  const result: CoreDict = {};

  const coreEntries = coreDictJson as Record<string, unknown>;
  for (const key of Object.keys(coreEntries)) {
    const entry = coreEntries[key];
    if (isValidCoreEntry(entry)) {
      result[key] = { ...entry, collocations: [...entry.collocations] };
    }
  }

  const sources: readonly string[] = Array.isArray(curriculumDictJson.sources)
    ? curriculumDictJson.sources
    : [];
  const curriculumEntries = curriculumDictJson.entries as Record<string, unknown>;

  for (const key of Object.keys(curriculumEntries)) {
    const raw = curriculumEntries[key];
    if (!Array.isArray(raw) || raw.length < 4) continue;
    const meaning = raw[0];
    const levelCode = raw[1];
    const sourceIdx = raw[2];
    const pos = raw[3];
    if (
      typeof meaning !== 'string' ||
      meaning.trim().length === 0 ||
      typeof levelCode !== 'string' ||
      typeof sourceIdx !== 'number' ||
      !Number.isInteger(sourceIdx) ||
      typeof pos !== 'string'
    ) {
      continue;
    }
    const curriculumLevel = LEVEL_MAP[levelCode];
    if (curriculumLevel === undefined) continue;

    const existing = Object.prototype.hasOwnProperty.call(result, key) ? result[key] : undefined;
    if (existing !== undefined) {
      result[key] = { ...existing, curriculumLevel };
      continue;
    }

    const source = sources[sourceIdx];
    result[key] = {
      word: key,
      phonetic: '',
      pos,
      meaning,
      collocations: [],
      isFamiliarWordNewMeaning: false,
      curriculumLevel,
      ...(typeof source === 'string' && source.trim().length > 0
        ? { curriculumSource: source }
        : {}),
    };
  }

  return result;
}

/** Shared bundled offline dictionary (`core-dict.json` + curriculum standard list). */
export const DEFAULT_DICT: CoreDict = buildDefaultDict();
