import { CURRENT_SCHEMA_VERSION } from '../../schema/common';
import { MemoryEventSchema, type MemoryEvent } from '../../schema/memory';
import type { IStorageAdapter } from '../../storage';
import { normalizeWord } from './lemmatizer';
import type { LookupResult } from './types';

/** Word-lookup / star events for the same lemma within this window are merged. */
export const LOOKUP_DEDUPE_WINDOW_MS = 5 * 60 * 1000;

export interface LookupRecorderDeps {
  storage: IStorageAdapter;
  now?: () => number;
}

export interface RecordLookupInput {
  classId: string;
  materialId: string;
  blockId?: string;
  lookup: LookupResult;
  sentence?: string;
  flaggedAsTricky?: boolean;
}

export interface SetTrickyInput {
  classId: string;
  materialId: string;
  blockId?: string;
  lookup: LookupResult;
  sentence?: string;
  flagged: boolean;
}

export interface SaveSentenceInput {
  classId: string;
  materialId: string;
  sentence: string;
  zh?: string;
  grammarNote?: string;
  themeTags?: string[];
}

export interface LookupRecorder {
  recordLookup(input: RecordLookupInput): Promise<MemoryEvent>;
  setFlaggedAsTricky(input: SetTrickyInput): Promise<MemoryEvent>;
  saveSentence(input: SaveSentenceInput): Promise<MemoryEvent>;
}

type WordLookupEvent = Extract<MemoryEvent, { type: 'WORD_LOOKUP' }>;
type SavedSentenceEvent = Extract<MemoryEvent, { type: 'SAVED_SENTENCE' }>;

function isWordLookupEvent(event: MemoryEvent): event is WordLookupEvent {
  return event.type === 'WORD_LOOKUP';
}

function isSavedSentenceEvent(event: MemoryEvent): event is SavedSentenceEvent {
  return event.type === 'SAVED_SENTENCE';
}

function createEventId(timestamp: number): string {
  const uuid: string | undefined = globalThis.crypto?.randomUUID?.();
  if (typeof uuid === 'string' && uuid.length > 0) return uuid;
  return `evt-${timestamp.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Dedupe key for saved sentences: trim + collapse runs of whitespace. */
function sentenceKey(sentence: string): string {
  return sentence.replace(/\s+/g, ' ').trim();
}

function sameLemma(event: WordLookupEvent, lemma: string): boolean {
  return normalizeWord(event.lemma) === normalizeWord(lemma);
}

function findLatestLookup(
  events: readonly MemoryEvent[],
  lemma: string,
): WordLookupEvent | undefined {
  let latest: WordLookupEvent | undefined;
  for (const event of events) {
    if (!isWordLookupEvent(event) || !sameLemma(event, lemma)) continue;
    if (latest === undefined || event.createdAt >= latest.createdAt) latest = event;
  }
  return latest;
}

function findExistingSentence(
  events: readonly MemoryEvent[],
  key: string,
): SavedSentenceEvent | undefined {
  let existing: SavedSentenceEvent | undefined;
  for (const event of events) {
    if (!isSavedSentenceEvent(event)) continue;
    if (sentenceKey(event.sentence) !== key) continue;
    if (existing === undefined || event.createdAt >= existing.createdAt) existing = event;
  }
  return existing;
}

interface LookupEventFields {
  id: string;
  classId: string;
  materialId: string;
  blockId: string;
  word: string;
  lemma: string;
  contextMeaning?: string;
  sentence?: string;
  flaggedAsTricky: boolean;
  createdAt: number;
}

function parseWordLookupEvent(candidate: LookupEventFields): WordLookupEvent {
  const parsed = MemoryEventSchema.parse({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    type: 'WORD_LOOKUP',
    ...candidate,
  });
  if (!isWordLookupEvent(parsed)) {
    throw new Error('lookup-recorder: WORD_LOOKUP event failed schema validation');
  }
  return parsed;
}

function mergeWordLookupEvent(
  existing: WordLookupEvent,
  changes: {
    blockId?: string;
    contextMeaning?: string;
    sentence?: string;
    flaggedAsTricky: boolean;
  },
): WordLookupEvent {
  const nextContext = changes.contextMeaning ?? existing.contextMeaning;
  const nextSentence = changes.sentence ?? existing.sentence;
  return parseWordLookupEvent({
    id: existing.id,
    classId: existing.classId,
    materialId: existing.materialId,
    blockId: changes.blockId ?? existing.blockId,
    word: existing.word,
    lemma: existing.lemma,
    ...(nextContext !== undefined ? { contextMeaning: nextContext } : {}),
    ...(nextSentence !== undefined ? { sentence: nextSentence } : {}),
    flaggedAsTricky: changes.flaggedAsTricky,
    createdAt: existing.createdAt,
  });
}

function newWordLookupEvent(
  input: RecordLookupInput | SetTrickyInput,
  flaggedAsTricky: boolean,
  timestamp: number,
): WordLookupEvent {
  const { lookup } = input;
  const sentence = input.sentence;
  const contextMeaning = lookup.contextMeaning;
  return parseWordLookupEvent({
    id: createEventId(timestamp),
    classId: input.classId,
    materialId: input.materialId,
    blockId: input.blockId ?? '',
    word: lookup.surface || lookup.word,
    lemma: lookup.lemma,
    ...(contextMeaning !== undefined ? { contextMeaning } : {}),
    ...(sentence !== undefined ? { sentence } : {}),
    flaggedAsTricky,
    createdAt: timestamp,
  });
}

function isWithinWindow(existing: WordLookupEvent, timestamp: number): boolean {
  return timestamp - existing.createdAt < LOOKUP_DEDUPE_WINDOW_MS;
}

/**
 * Persists word lookups / stars / saved sentences through `IStorageAdapter`.
 * `now` is injectable for deterministic tests. Same-key calls share one
 * in-flight lookup so a double click writes once; a star waits for it first.
 */
export function createLookupRecorder(deps: LookupRecorderDeps): LookupRecorder {
  const { storage } = deps;
  const now = deps.now ?? ((): number => Date.now());
  const inFlightLookups = new Map<string, Promise<MemoryEvent>>();

  const lookupKey = (input: { classId: string; materialId: string; lookup: LookupResult }): string =>
    [input.classId, input.materialId, normalizeWord(input.lookup.lemma)].join('\u0000');
  async function settleInFlightLookup(key: string): Promise<void> {
    const pending = inFlightLookups.get(key);
    if (pending === undefined) return;
    // A failed write must not block the star; its caller still sees the rejection.
    await pending.catch(() => undefined);
  }

  async function performRecordLookup(input: RecordLookupInput): Promise<MemoryEvent> {
    const timestamp = now();
    const events = await storage.queryMemoryEvents({
      classId: input.classId,
      materialId: input.materialId,
      type: 'WORD_LOOKUP',
    });
    const existing = findLatestLookup(events, input.lookup.lemma);
    if (existing !== undefined && isWithinWindow(existing, timestamp)) {
      const updated = mergeWordLookupEvent(existing, {
        ...(input.blockId !== undefined ? { blockId: input.blockId } : {}),
        ...(input.lookup.contextMeaning !== undefined
          ? { contextMeaning: input.lookup.contextMeaning }
          : {}),
        ...(input.sentence !== undefined ? { sentence: input.sentence } : {}),
        flaggedAsTricky: existing.flaggedAsTricky || input.flaggedAsTricky === true,
      });
      await storage.appendMemoryEvent(updated);
      return updated;
    }
    const created = newWordLookupEvent(input, input.flaggedAsTricky === true, timestamp);
    await storage.appendMemoryEvent(created);
    return created;
  }

  function recordLookup(input: RecordLookupInput): Promise<MemoryEvent> {
    const key = lookupKey(input);
    const pending = inFlightLookups.get(key);
    if (pending !== undefined) return pending;
    const task = performRecordLookup(input);
    inFlightLookups.set(key, task);
    task.finally(() => {
      if (inFlightLookups.get(key) === task) inFlightLookups.delete(key);
    }).catch(() => undefined);
    return task;
  }

  async function performSetFlaggedAsTricky(input: SetTrickyInput): Promise<MemoryEvent> {
    const timestamp = now();
    const events = await storage.queryMemoryEvents({
      classId: input.classId,
      materialId: input.materialId,
      type: 'WORD_LOOKUP',
    });
    // Only the event for the same lemma may be starred; another word's recent
    // lookup must never be hijacked into this word's tricky-word record.
    const existing = findLatestLookup(events, input.lookup.lemma);
    if (existing !== undefined && isWithinWindow(existing, timestamp)) {
      const updated = mergeWordLookupEvent(existing, {
        ...(input.blockId !== undefined ? { blockId: input.blockId } : {}),
        ...(input.lookup.contextMeaning !== undefined
          ? { contextMeaning: input.lookup.contextMeaning }
          : {}),
        ...(input.sentence !== undefined ? { sentence: input.sentence } : {}),
        flaggedAsTricky: input.flagged,
      });
      await storage.appendMemoryEvent(updated);
      return updated;
    }
    const created = newWordLookupEvent(input, input.flagged, timestamp);
    await storage.appendMemoryEvent(created);
    return created;
  }

  async function setFlaggedAsTricky(input: SetTrickyInput): Promise<MemoryEvent> {
    await settleInFlightLookup(lookupKey(input));
    return performSetFlaggedAsTricky(input);
  }

  async function saveSentence(input: SaveSentenceInput): Promise<MemoryEvent> {
    const raw = typeof input.sentence === 'string' ? input.sentence : '';
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      throw new Error('saveSentence: sentence must not be empty');
    }
    const timestamp = now();
    const events = await storage.queryMemoryEvents({
      classId: input.classId,
      materialId: input.materialId,
      type: 'SAVED_SENTENCE',
    });
    const key = sentenceKey(trimmed);
    const existing = findExistingSentence(events, key);
    if (existing !== undefined) return existing;

    const parsed = MemoryEventSchema.parse({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id: createEventId(timestamp),
      type: 'SAVED_SENTENCE',
      classId: input.classId,
      materialId: input.materialId,
      sentence: trimmed,
      ...(input.zh !== undefined ? { zh: input.zh } : {}),
      ...(input.grammarNote !== undefined ? { grammarNote: input.grammarNote } : {}),
      themeTags: [...(input.themeTags ?? [])],
      createdAt: timestamp,
    });
    if (!isSavedSentenceEvent(parsed)) {
      throw new Error('lookup-recorder: SAVED_SENTENCE event failed schema validation');
    }
    await storage.appendMemoryEvent(parsed);
    return parsed;
  }

  return { recordLookup, setFlaggedAsTricky, saveSentence };
}
