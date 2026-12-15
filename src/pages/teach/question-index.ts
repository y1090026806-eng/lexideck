/**
 * Question-number lookup used when applying a pasted accuracy list to the
 * active block.
 *
 * Every block type stores its triageable questions under a different array
 * name (`questions`, `gaps`, `blanks`, `items`, `segments[].questions`), so
 * this walks the block structurally and picks the items that carry the shared
 * triage fields (`id` + `number` + `knowledgeTag`) instead of branching on
 * `block.type` in the page layer.
 */
import { KnowledgeTagSchema } from '../../core/schema';
import type { Block, KnowledgeTag } from '../../core/schema';

export interface LocatedQuestion {
  questionId: string;
  number: string;
  knowledgeTag: KnowledgeTag;
}

/**
 * Compares question numbers the way teachers read them: trimmed, and without
 * leading zeros (`"021"` and `" 21 "` both mean `21`).
 */
export function normalizeQuestionNumber(value: string): string {
  return value.trim().replace(/^0+(?=\d)/, '');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function collect(value: unknown, found: LocatedQuestion[]): void {
  if (Array.isArray(value)) {
    for (const item of value) collect(item, found);
    return;
  }
  if (!isRecord(value)) return;

  const { id, number, knowledgeTag } = value;
  if (typeof id === 'string' && typeof number === 'string') {
    const tag = KnowledgeTagSchema.safeParse(knowledgeTag);
    if (tag.success) {
      found.push({ questionId: id, number, knowledgeTag: tag.data });
    }
  }

  for (const child of Object.values(value)) collect(child, found);
}

/**
 * Map question number → located question for the active block. When a block
 * repeats a number, the first occurrence wins.
 */
export function indexQuestionsByNumber(block: Block): Map<string, LocatedQuestion> {
  const found: LocatedQuestion[] = [];
  collect(block, found);
  const byNumber = new Map<string, LocatedQuestion>();
  for (const item of found) {
    const key = normalizeQuestionNumber(item.number);
    if (!byNumber.has(key)) {
      byNumber.set(key, { ...item, number: item.number.trim() });
    }
  }
  return byNumber;
}
