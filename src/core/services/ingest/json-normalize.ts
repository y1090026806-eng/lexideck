import { KnowledgeTagSchema } from '../../schema/common';
import { MaterialSchema } from '../../schema/material';
import { normalizeListeningSegments } from './json-normalize-listening';

/**
 * 宽容归一化结果。`normalized` 是全新对象，不修改入参；`warnings` 只记录
 * 真正发生语义降级的项（未知考点、未知来源类型、听力段/题 id 补全与非法时间剥离），
 * 不包含纯格式修补。
 */
export interface NormalizeResult {
  normalized: unknown;
  warnings: string[];
}

type JsonRecord = Record<string, unknown>;

const SOURCE_TYPE_SCHEMA = MaterialSchema.shape.sourceType;
const ITEM_COLLECTIONS = ['questions', 'gaps', 'blanks', 'items'] as const;
const ID_COLLECTIONS = [
  'questions',
  'gaps',
  'blanks',
  'items',
  'paragraphs',
  'segments',
  'complexSentences',
] as const;
const SCALAR_ID_KEYS = ['number', 'id', 'questionId', 'evidenceAnchorId'] as const;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isMissingId(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

function forEachRecord(
  value: unknown,
  visit: (item: JsonRecord, index: number) => void,
): void {
  if (!Array.isArray(value)) return;
  value.forEach((item, index) => {
    if (isRecord(item)) visit(item, index);
  });
}

/** 只把这些字段里的数字标量转成字符串，避免误伤 schemaVersion、startSec 等数值字段。 */
function coerceScalarIds(record: JsonRecord, keys: readonly string[]): void {
  for (const key of keys) {
    if (typeof record[key] === 'number') record[key] = String(record[key]);
  }
}

/** 递归剥离 null 属性与数组中的 null 元素，返回新对象。 */
function stripNulls(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.filter((item) => item !== null).map((item) => stripNulls(item));
  }
  if (isRecord(value)) {
    const result: JsonRecord = {};
    for (const [key, item] of Object.entries(value)) {
      if (item === null) continue;
      result[key] = stripNulls(item);
    }
    return result;
  }
  return value;
}

function normalizeTags(tags: unknown): unknown {
  if (typeof tags !== 'string') return tags;
  return tags
    .split(/[,，、;；]/)
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0);
}

function fillContextVocab(value: unknown): void {
  forEachRecord(value, (item) => {
    if (isMissingId(item.lemma) && typeof item.word === 'string' && item.word.trim() !== '') {
      item.lemma = item.word.toLowerCase();
    }
  });
}

function fillCollectionIds(value: unknown): void {
  forEachRecord(value, (item, index) => {
    if (!isMissingId(item.id)) return;
    const number = item.number;
    if (typeof number === 'number') item.id = String(number);
    else if (typeof number === 'string' && number.trim() !== '') item.id = number;
    else item.id = String(index + 1);
  });
}

/** 单句精练：题号 number 缺失时按 id（或其序号）补齐，统一为字符串。 */
function fillSentenceDrillNumbers(items: unknown): void {
  forEachRecord(items, (item, index) => {
    if (isMissingId(item.number)) {
      item.number =
        !isMissingId(item.id) ? String(item.id) : String(index + 1);
    } else if (typeof item.number === 'number') {
      item.number = String(item.number);
    }
  });
}

function normalizeOption(option: unknown, index: number): unknown {
  if (typeof option !== 'string') return option;
  const text = option.trim();
  const match = /^([A-Za-z])\s*[.、．:：)）]\s*(.+)$/.exec(text);
  const label = match?.[1];
  const body = match?.[2];
  if (label !== undefined && body !== undefined) return { label, text: body.trim() };
  return { label: String.fromCharCode(65 + (index % 26)), text };
}

function normalizeOptions(value: unknown[]): unknown[] {
  return value.map((option, index) => normalizeOption(option, index));
}

function normalizeBlockOptions(block: JsonRecord): void {
  if (Array.isArray(block.options)) block.options = normalizeOptions(block.options);
  for (const key of ITEM_COLLECTIONS) {
    forEachRecord(block[key], (item) => {
      if (Array.isArray(item.options)) item.options = normalizeOptions(item.options);
    });
  }
  forEachRecord(block.segments, (segment) => {
    forEachRecord(segment.questions, (question) => {
      if (Array.isArray(question.options)) question.options = normalizeOptions(question.options);
    });
  });
}

function normalizeReadingAnalysis(questions: unknown): void {
  forEachRecord(questions, (question) => {
    if (typeof question.analysis === 'string') {
      question.analysis = { whyCorrect: question.analysis, distractors: [] };
    }
  });
}

function normalizeFillBlanks(blanks: unknown): void {
  forEachRecord(blanks, (blank) => {
    if (typeof blank.acceptedAnswers === 'string') {
      blank.acceptedAnswers = [blank.acceptedAnswers];
      return;
    }
    if (blank.acceptedAnswers !== undefined) return;
    const answer = blank.answer;
    if (typeof answer === 'string') {
      blank.acceptedAnswers = [answer];
      delete blank.answer;
    } else if (Array.isArray(answer)) {
      blank.acceptedAnswers = answer;
      delete blank.answer;
    }
  });
}

function itemLabel(item: JsonRecord, index: number): string {
  const number = item.number;
  if (typeof number === 'string' && number.trim() !== '') return number;
  const id = item.id;
  if (typeof id === 'string' && id.trim() !== '') return id;
  return String(index + 1);
}

function normalizeItemTag(item: JsonRecord, index: number, warnings: string[]): void {
  if (!('knowledgeTag' in item)) return;
  const value = item.knowledgeTag;
  if (value === undefined) return;
  if (KnowledgeTagSchema.safeParse(value).success) return;
  warnings.push(
    `第 ${itemLabel(item, index)} 题未知考点 "${String(value)}" 已自动归类为“其他”`,
  );
  item.knowledgeTag = 'other';
}

function normalizeBlockTags(block: JsonRecord, warnings: string[]): void {
  for (const key of ITEM_COLLECTIONS) {
    forEachRecord(block[key], (item, index) => normalizeItemTag(item, index, warnings));
  }
  forEachRecord(block.segments, (segment) => {
    forEachRecord(segment.questions, (question, index) =>
      normalizeItemTag(question, index, warnings),
    );
  });
}

function normalizeSourceType(root: JsonRecord, warnings: string[]): void {
  if (!('sourceType' in root)) return;
  const value = root.sourceType;
  if (value === undefined) return;
  if (SOURCE_TYPE_SCHEMA.safeParse(value).success) return;
  warnings.push(`未知 sourceType "${String(value)}" 已自动降级为 "custom"`);
  root.sourceType = 'custom';
}

function normalizeBlock(block: JsonRecord, warnings: string[]): void {
  coerceScalarIds(block, ['id']);
  for (const key of ID_COLLECTIONS) {
    forEachRecord(block[key], (item) => {
      coerceScalarIds(item, SCALAR_ID_KEYS);
      forEachRecord(item.anchors, (anchor) => coerceScalarIds(anchor, SCALAR_ID_KEYS));
      if (key === 'segments') {
        forEachRecord(item.questions, (question) => coerceScalarIds(question, SCALAR_ID_KEYS));
      }
    });
  }
  forEachRecord(block.paragraphs, (paragraph, index) => {
    if (isMissingId(paragraph.id)) paragraph.id = `p${index + 1}`;
  });
  for (const key of ITEM_COLLECTIONS) fillCollectionIds(block[key]);
  if (block.type === 'sentence_drill') fillSentenceDrillNumbers(block.items);
  if (block.type === 'pure_reading') fillCollectionIds(block.complexSentences);
  if (block.type === 'listening_sync' || Array.isArray(block.segments)) {
    normalizeListeningSegments(block, warnings);
  }
  normalizeBlockOptions(block);
  if (block.type === 'reading_mcq') normalizeReadingAnalysis(block.questions);
  if (block.type === 'inline_fill') normalizeFillBlanks(block.blanks);
  normalizeBlockTags(block, warnings);
}

function normalizeRoot(root: JsonRecord, warnings: string[]): void {
  coerceScalarIds(root, ['id']);
  root.tags = normalizeTags(root.tags);
  fillContextVocab(root.contextVocab);
  normalizeSourceType(root, warnings);
  forEachRecord(root.blocks, (block) => normalizeBlock(block, warnings));
}

/**
 * 宽容归一化免费 LLM 的常见格式偏差：数字 ID/题号、null 选填、缺失子 ID、
 * 简写结构、未知枚举降级。它不做最终校验，核心必填仍由 MaterialSchema 把关。
 */
export function normalizeRawMaterial(raw: unknown): NormalizeResult {
  const warnings: string[] = [];
  if (!isRecord(raw)) return { normalized: raw, warnings };
  const root = stripNulls(raw) as JsonRecord;
  normalizeRoot(root, warnings);
  return { normalized: root, warnings };
}
