/**
 * Pure persistence-preparation helpers for classroom prep actions.
 *
 * Keeping the immutable update logic here keeps TeachStagePage below the
 * 300-line redline and lets the phrase/vocab editors share one contract.
 */
import type { Block, ContextVocabItem, Material } from '../../core/schema';

export interface PhraseInput {
  en: string;
  zh: string;
  usage?: string;
}

export interface SaveOutcome {
  ok: boolean;
  message?: string;
}

/** Append a teacher-collected phrase to the active block, keeping usage optional. */
export function appendPhraseToBlock<T extends Block>(block: T, input: PhraseInput): T {
  const usage = input.usage?.trim();
  const entry = usage
    ? { en: input.en, zh: input.zh, usage }
    : { en: input.en, zh: input.zh };
  const keyExpressions = [...block.keyExpressions, entry];
  return Object.assign({}, block, { keyExpressions });
}

/** Insert or replace a context-vocab item, deduplicating on word/lemma (case-insensitive). */
export function upsertContextVocab(material: Material, item: ContextVocabItem): Material {
  const wordKey = item.word.trim().toLowerCase();
  const lemmaKey = item.lemma.trim().toLowerCase();
  const rest = material.contextVocab.filter((entry) => {
    const entryWord = entry.word.trim().toLowerCase();
    const entryLemma = entry.lemma.trim().toLowerCase();
    return entryWord !== wordKey && entryLemma !== lemmaKey;
  });
  return { ...material, contextVocab: [...rest, item] };
}
