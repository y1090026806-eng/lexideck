import type { ZodError } from 'zod';
import { MaterialSchema } from '../../core/schema';
import type { ContextVocabItem, Material } from '../../core/schema';
import { SOURCE_TYPE_LABELS } from '../shared/material-labels';

export type SourceType = Material['sourceType'];

export const SOURCE_OPTIONS: ReadonlyArray<{ value: SourceType; label: string }> = [
  { value: 'newspaper', label: SOURCE_TYPE_LABELS.newspaper },
  { value: 'exam', label: SOURCE_TYPE_LABELS.exam },
  { value: 'workbook', label: SOURCE_TYPE_LABELS.workbook },
  { value: 'custom', label: SOURCE_TYPE_LABELS.custom },
];

export interface FieldIssue {
  path: string;
  message: string;
}

/** Split a free-form tags input on ASCII/full-width commas, 顿号 and semicolons. */
export function parseTagInput(raw: string): string[] {
  const parts = raw
    .split(/[,，、;；]/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  return Array.from(new Set(parts));
}

export function formatZodIssues(error: ZodError): FieldIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.join('.') : '(root)',
    message: issue.message,
  }));
}

function normalizeContextVocab(items: readonly ContextVocabItem[]): ContextVocabItem[] {
  return items.map((item) => {
    const word = item.word.trim();
    const lemma = item.lemma.trim();
    return {
      ...item,
      word,
      lemma: lemma === '' ? word.toLowerCase() : lemma,
      contextMeaning: item.contextMeaning.trim(),
    };
  });
}

export interface DraftValidationResult {
  issues: FieldIssue[];
  material: Material | null;
}

/**
 * Validate the quick-correct draft before it is written to storage.
 *
 * `MaterialSchema` keeps `title` and `contextVocab[].contextMeaning` as plain
 * strings, so the workbench adds explicit non-empty checks on top of Zod
 * before normalising whitespace and running `MaterialSchema.safeParse`.
 */
export function validateMaterialDraft(draft: Material): DraftValidationResult {
  const material: Material = {
    ...draft,
    title: draft.title.trim(),
    tags: draft.tags.map((tag) => tag.trim()).filter((tag) => tag.length > 0),
    contextVocab: normalizeContextVocab(draft.contextVocab),
  };
  const issues: FieldIssue[] = [];
  if (material.title === '') {
    issues.push({ path: 'title', message: '请填写材料标题。' });
  }
  material.contextVocab.forEach((item, index) => {
    if (item.word === '') {
      issues.push({
        path: `contextVocab.${index}.word`,
        message: `第 ${index + 1} 个词条的单词不能为空。`,
      });
    }
    if (item.contextMeaning === '') {
      const label = item.word === '' ? `第 ${index + 1} 个词条` : `词条「${item.word}」`;
      issues.push({
        path: `contextVocab.${index}.contextMeaning`,
        message: `${label}的语境释义不能为空。`,
      });
    }
  });
  const parsed = MaterialSchema.safeParse(material);
  if (!parsed.success) {
    issues.push(...formatZodIssues(parsed.error));
    return { issues, material: null };
  }
  if (issues.length > 0) {
    return { issues, material: null };
  }
  return { issues: [], material: parsed.data };
}

/** Monotonic `updatedAt`: always moves forward even within the same millisecond. */
export function nextUpdatedAt(material: Material, now: number = Date.now()): number {
  return Math.max(now, material.updatedAt + 1);
}
