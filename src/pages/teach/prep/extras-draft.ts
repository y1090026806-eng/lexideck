/**
 * Pure draft model for the prep-mode "key expressions + structure nodes" tab.
 *
 * Both lists live on every block, so the editor round-trips them through
 * controlled string drafts and merges the validated payload back on save.
 */
import type { Block } from '../../../core/schema';

export type BlockExtras = Pick<Block, 'keyExpressions' | 'structureNodes'>;

export interface ExprDraft {
  en: string;
  zh: string;
  usage: string;
}

export type ExprField = 'en' | 'zh' | 'usage';

export interface StructureDraft {
  label: string;
  summary: string;
  quote: string;
}

export type StructureField = 'label' | 'summary' | 'quote';

/** Apply one free-text expression edit without widening the draft type. */
export function withExprField(draft: ExprDraft, field: ExprField, value: string): ExprDraft {
  switch (field) {
    case 'en':
      return { ...draft, en: value };
    case 'zh':
      return { ...draft, zh: value };
    case 'usage':
      return { ...draft, usage: value };
  }
}

/** Apply one free-text structure-node edit without widening the draft type. */
export function withStructureField(
  draft: StructureDraft,
  field: StructureField,
  value: string,
): StructureDraft {
  switch (field) {
    case 'label':
      return { ...draft, label: value };
    case 'summary':
      return { ...draft, summary: value };
    case 'quote':
      return { ...draft, quote: value };
  }
}

export interface ExtrasDraft {
  keyExpressions: ExprDraft[];
  structureNodes: StructureDraft[];
}

export function emptyExprDraft(): ExprDraft {
  return { en: '', zh: '', usage: '' };
}

export function emptyStructureDraft(): StructureDraft {
  return { label: '', summary: '', quote: '' };
}

export function emptyExtrasDraft(): ExtrasDraft {
  return { keyExpressions: [], structureNodes: [] };
}

export function toExtrasDraft(
  extras: Pick<Block, 'keyExpressions' | 'structureNodes'>,
): ExtrasDraft {
  return {
    keyExpressions: extras.keyExpressions.map((item) => ({
      en: item.en,
      zh: item.zh,
      usage: item.usage ?? '',
    })),
    structureNodes: extras.structureNodes.map((node) => ({
      label: node.label,
      summary: node.summary,
      quote: node.quote ?? '',
    })),
  };
}

function optionalText(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

/** Normalise drafts into the persisted block fields (optional text omitted when blank). */
export function toBlockExtras(draft: ExtrasDraft): BlockExtras {
  return {
    keyExpressions: draft.keyExpressions.map((item) => ({
      en: item.en.trim(),
      zh: item.zh.trim(),
      ...(optionalText(item.usage) === undefined ? {} : { usage: item.usage.trim() }),
    })),
    structureNodes: draft.structureNodes.map((node) => ({
      label: node.label.trim(),
      summary: node.summary.trim(),
      ...(optionalText(node.quote) === undefined ? {} : { quote: node.quote.trim() }),
    })),
  };
}

/** Merge validated extras onto the latest block, keeping every other field untouched. */
export function withExtras(block: Block, extras: BlockExtras): Block {
  return { ...block, ...extras };
}

/** Front-end blocking checks for the two lists. */
export function validateExtras(draft: ExtrasDraft): string[] {
  const issues: string[] = [];
  draft.keyExpressions.forEach((item, index) => {
    const row = `第 ${index + 1} 条重点短语`;
    if (item.en.trim() === '') issues.push(`${row}的英文不能为空`);
    if (item.zh.trim() === '') issues.push(`${row}的中文不能为空`);
  });
  draft.structureNodes.forEach((node, index) => {
    const row = `第 ${index + 1} 个语篇结构`;
    if (node.label.trim() === '') issues.push(`${row}的标签不能为空`);
    if (node.summary.trim() === '') issues.push(`${row}的概述不能为空`);
  });
  return issues;
}

/** Stable serialisation used to skip redundant prop-to-draft syncs. */
export function serializeExtrasDraft(draft: ExtrasDraft): string {
  return JSON.stringify([
    draft.keyExpressions.map((item) => [item.en, item.zh, item.usage]),
    draft.structureNodes.map((node) => [node.label, node.summary, node.quote]),
  ]);
}
