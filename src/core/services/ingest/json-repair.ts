import { CURRENT_SCHEMA_VERSION } from '../../schema/common';
import { MaterialSchema, type Material } from '../../schema/material';
import { normalizeRawMaterial } from './json-normalize';
import { repairJsonText } from './json-text';

export { repairJsonText };

export interface JsonRepairSuccess {
  ok: true;
  material: Material;
  warnings: string[];
}

export interface JsonRepairFailure {
  ok: false;
  error: string;
  fieldErrors: string[];
}

export type JsonRepairResult = JsonRepairSuccess | JsonRepairFailure;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isMissingId(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

let idCounter = 0;

function fallbackId(prefix: string): string {
  idCounter += 1;
  const time = Date.now().toString(36);
  const seq = idCounter.toString(36);
  const rand = Math.floor(Math.random() * 36 ** 3).toString(36);
  return `${prefix}-${time}-${seq}${rand}`;
}

interface IdAllocator {
  allocate: (prefix: string) => string;
  reserve: (id: string) => void;
}

/** 生成唯一 id：优先 idFactory，重复时追加 `-2`、`-3` 后缀；已存在的 id 先占位。 */
function createIdAllocator(idFactory?: () => string): IdAllocator {
  const used = new Set<string>();
  const allocate = (prefix: string): string => {
    const base = idFactory ? idFactory() : fallbackId(prefix);
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate)) {
      candidate = `${base}-${suffix}`;
      suffix += 1;
    }
    used.add(candidate);
    return candidate;
  };
  return {
    allocate,
    reserve: (id: string) => {
      used.add(id);
    },
  };
}

function reserveExistingIds(source: Record<string, unknown>, reserve: (id: string) => void): void {
  if (typeof source.id === 'string' && source.id.trim() !== '') reserve(source.id);
  const blocks = source.blocks;
  if (!Array.isArray(blocks)) return;
  for (const block of blocks as unknown[]) {
    if (isRecord(block) && typeof block.id === 'string' && block.id.trim() !== '') reserve(block.id);
  }
}

function cloneBlocks(blocks: unknown): unknown {
  if (!Array.isArray(blocks)) return blocks;
  return (blocks as unknown[]).map((block) => (isRecord(block) ? { ...block } : block));
}

/** 克隆并补齐辅助字段；不覆盖已有值，也不修改入参对象。 */
function fillMissingFields(
  source: Record<string, unknown>,
  options: { now?: number; idFactory?: () => string },
): Record<string, unknown> {
  const allocator = createIdAllocator(options.idFactory);
  reserveExistingIds(source, allocator.reserve);
  const now = options.now ?? Date.now();
  const blocks = cloneBlocks(source.blocks);
  const filled: Record<string, unknown> = { ...source, blocks };
  if (filled.schemaVersion === undefined || filled.schemaVersion === null) {
    filled.schemaVersion = CURRENT_SCHEMA_VERSION;
  }
  if (isMissingId(filled.id)) filled.id = allocator.allocate('mat');
  if (filled.createdAt === undefined || filled.createdAt === null) filled.createdAt = now;
  if (filled.updatedAt === undefined || filled.updatedAt === null) filled.updatedAt = now;
  if (Array.isArray(blocks)) {
    for (const block of blocks as unknown[]) {
      if (isRecord(block) && isMissingId(block.id)) block.id = allocator.allocate('block');
    }
  }
  return filled;
}

/** 非阻断提醒：七选五答案不在选项 label 中；阅读题 evidenceAnchorId 找不到对应锚点。 */
export function collectMaterialWarnings(material: Material): string[] {
  const warnings: string[] = [];
  for (const block of material.blocks) {
    if (block.type === 'gap_matching') {
      const labels = new Set(block.options.map((option) => option.label));
      for (const gap of block.gaps) {
        if (!labels.has(gap.answer.trim())) {
          warnings.push(
            `七选五第 ${gap.number} 题（${gap.id}）的答案 "${gap.answer}" 不在选项 label 中，请核对。`,
          );
        }
      }
    }
    if (block.type === 'reading_mcq') {
      const anchorIds = new Set<string>();
      for (const paragraph of block.paragraphs) {
        for (const anchor of paragraph.anchors) anchorIds.add(anchor.id);
      }
      for (const question of block.questions) {
        const anchorId = question.evidenceAnchorId;
        if (anchorId !== undefined && !anchorIds.has(anchorId)) {
          warnings.push(
            `阅读理解第 ${question.number} 题（${question.id}）的 evidenceAnchorId "${anchorId}" 在段落 anchors 中不存在，请核对。`,
          );
        }
      }
    }
  }
  return warnings;
}

/**
 * 解析 AI 输出的资料 JSON：容错修复 → JSON.parse → 宽容归一化 → 补齐辅助字段 → Zod 校验。
 * 失败时返回中文可读错误与逐字段错误列表，不抛出异常。
 */
export function parseAiMaterial(
  raw: string,
  options: { now?: number; idFactory?: () => string } = {},
): JsonRepairResult {
  const repaired = repairJsonText(raw);
  let data: unknown;
  try {
    data = JSON.parse(repaired);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const hasObjectBrace = repaired.includes('{') || repaired.includes('｛');
    return {
      ok: false,
      error: hasObjectBrace ? `JSON 语法错误：${message}` : '未找到有效的 JSON 对象',
      fieldErrors: [],
    };
  }
  if (!isRecord(data)) {
    return { ok: false, error: '导入内容必须是一个 JSON 对象', fieldErrors: [] };
  }
  const normalized = normalizeRawMaterial(data);
  if (!isRecord(normalized.normalized)) {
    return { ok: false, error: '导入内容必须是一个 JSON 对象', fieldErrors: [] };
  }
  const filled = fillMissingFields(normalized.normalized, options);
  const parsed = MaterialSchema.safeParse(filled);
  if (!parsed.success) {
    const fieldErrors = parsed.error.issues.map((issue) => {
      const path = issue.path.join('.');
      return path === '' ? issue.message : `${path}: ${issue.message}`;
    });
    return { ok: false, error: `校验失败：${fieldErrors.join('；')}`, fieldErrors };
  }
  return {
    ok: true,
    material: parsed.data,
    warnings: [...normalized.warnings, ...collectMaterialWarnings(parsed.data)],
  };
}
