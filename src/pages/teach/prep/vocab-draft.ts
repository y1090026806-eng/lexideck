/**
 * Pure draft model for the prep-mode context-vocabulary editor.
 *
 * The persisted `ContextVocabItem` keeps optional fields omitted; the editor
 * needs every field as a controlled string, so drafts round-trip through the
 * helpers below. `baseMeaning` is not editable here but is preserved verbatim
 * when a row already carried one (it comes from the dictionary lookup).
 */
import type { ContextVocabItem } from '../../../core/schema';

export interface VocabDraft {
  word: string;
  lemma: string;
  phonetic: string;
  pos: string;
  contextMeaning: string;
  note: string;
  isFamiliarWordNewMeaning: boolean;
  baseMeaning?: string;
}

export type VocabTextField = 'lemma' | 'phonetic' | 'pos' | 'contextMeaning' | 'note';

export function emptyVocabDraft(): VocabDraft {
  return {
    word: '',
    lemma: '',
    phonetic: '',
    pos: '',
    contextMeaning: '',
    note: '',
    isFamiliarWordNewMeaning: false,
  };
}

export function toVocabDrafts(items: readonly ContextVocabItem[]): VocabDraft[] {
  return items.map((item) => ({
    word: item.word,
    lemma: item.lemma,
    phonetic: item.phonetic ?? '',
    pos: item.pos ?? '',
    contextMeaning: item.contextMeaning,
    note: item.note ?? '',
    isFamiliarWordNewMeaning: item.isFamiliarWordNewMeaning,
    ...(item.baseMeaning === undefined ? {} : { baseMeaning: item.baseMeaning }),
  }));
}

function optionalText(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

/** Normalise one draft row into the persisted schema shape (optional fields omitted). */
export function toContextVocabItem(draft: VocabDraft): ContextVocabItem {
  const word = draft.word.trim();
  const lemma = draft.lemma.trim();
  const item: ContextVocabItem = {
    word,
    lemma: lemma === '' ? word.toLowerCase() : lemma,
    contextMeaning: draft.contextMeaning.trim(),
    isFamiliarWordNewMeaning: draft.isFamiliarWordNewMeaning,
  };
  const phonetic = optionalText(draft.phonetic);
  const pos = optionalText(draft.pos);
  const note = optionalText(draft.note);
  if (phonetic !== undefined) item.phonetic = phonetic;
  if (pos !== undefined) item.pos = pos;
  if (note !== undefined) item.note = note;
  if (draft.baseMeaning !== undefined) item.baseMeaning = draft.baseMeaning;
  return item;
}

/** Front-end blocking checks; the task requires word + context meaning. */
export function validateVocabDrafts(drafts: readonly VocabDraft[]): string[] {
  const issues: string[] = [];
  drafts.forEach((draft, index) => {
    const row = `第 ${index + 1} 个词条`;
    if (draft.word.trim() === '') issues.push(`${row}的单词不能为空`);
    if (draft.contextMeaning.trim() === '') issues.push(`${row}的语境义不能为空`);
  });
  return issues;
}

/**
 * Update a row's word, deriving `lemma` in lowercase while it still follows the
 * word (empty, or equal to the previous word's lowercase). An explicit lemma
 * such as `feel` for `felt` is never overwritten.
 */
export function applyVocabWord(draft: VocabDraft, rawWord: string): VocabDraft {
  const derived =
    draft.lemma === '' || draft.lemma === draft.word.trim().toLowerCase();
  return {
    ...draft,
    word: rawWord,
    lemma: derived ? rawWord.trim().toLowerCase() : draft.lemma,
  };
}

/** Apply one free-text field edit without widening the draft type. */
export function withVocabField(
  draft: VocabDraft,
  field: VocabTextField,
  value: string,
): VocabDraft {
  switch (field) {
    case 'lemma':
      return { ...draft, lemma: value };
    case 'phonetic':
      return { ...draft, phonetic: value };
    case 'pos':
      return { ...draft, pos: value };
    case 'contextMeaning':
      return { ...draft, contextMeaning: value };
    case 'note':
      return { ...draft, note: value };
  }
}

/** Stable serialisation used to skip redundant prop-to-draft syncs. */
export function serializeVocabDrafts(drafts: readonly VocabDraft[]): string {
  return JSON.stringify(
    drafts.map((draft) => [
      draft.word,
      draft.lemma,
      draft.phonetic,
      draft.pos,
      draft.contextMeaning,
      draft.note,
      draft.isFamiliarWordNewMeaning,
      draft.baseMeaning ?? '',
    ]),
  );
}
