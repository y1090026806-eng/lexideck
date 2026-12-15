/**
 * 听力块（listening_sync）的宽容归一化。
 *
 * 与通用归一化互补：段与题目的数字 id/number 字符串化、题目 id 补全、选项与考点
 * 已由 `json-normalize.ts` 统一处理；这里补上听力字段（段 id、音频时间、题目 id）
 * 的缺口，并把真正会造成信息损失的修补记录为 warning。
 */

type JsonRecord = Record<string, unknown>;

type TimeKey = 'startSec' | 'endSec';

const TIME_KEYS: readonly TimeKey[] = ['startSec', 'endSec'];

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isMissingId(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

function segmentName(index: number): string {
  return `听力第 ${index + 1} 段`;
}

function describeValue(value: unknown): string {
  if (typeof value === 'string') return `"${value}"`;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value) ?? String(value);
}

/** 只接受有限且非负的秒数；空串、非数字、负数与 Infinity 一律视为无效。 */
function toSeconds(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function normalizeSegmentId(segment: JsonRecord, index: number, warnings: string[]): void {
  if (typeof segment.id === 'number') segment.id = String(segment.id);
  if (!isMissingId(segment.id)) return;
  const fallback = `seg-${index + 1}`;
  segment.id = fallback;
  warnings.push(`${segmentName(index)}缺少 id，已自动补全为 "${fallback}"`);
}

function normalizeSeconds(
  segment: JsonRecord,
  key: TimeKey,
  index: number,
  warnings: string[],
): void {
  if (!(key in segment)) return;
  const value = segment[key];
  if (value === undefined) return;
  const seconds = toSeconds(value);
  if (seconds !== null) {
    segment[key] = seconds;
    return;
  }
  delete segment[key];
  warnings.push(
    `${segmentName(index)} ${key} ${describeValue(value)} 不是有效秒数，已自动忽略`,
  );
}

function normalizeQuestion(
  question: JsonRecord,
  questionIndex: number,
  segmentIndex: number,
  warnings: string[],
): void {
  if (typeof question.id === 'number') question.id = String(question.id);
  if (typeof question.number === 'number') question.number = String(question.number);
  if (!isMissingId(question.id)) return;
  const number = question.number;
  const fallback =
    typeof number === 'string' && number.trim() !== '' ? number : String(questionIndex + 1);
  question.id = fallback;
  warnings.push(
    `${segmentName(segmentIndex)}第 ${questionIndex + 1} 题缺少 id，已自动补全为 "${fallback}"`,
  );
}

function normalizeSegment(segment: JsonRecord, index: number, warnings: string[]): void {
  normalizeSegmentId(segment, index, warnings);
  for (const key of TIME_KEYS) normalizeSeconds(segment, key, index, warnings);
  if (!Array.isArray(segment.questions)) return;
  segment.questions.forEach((question, questionIndex) => {
    if (isRecord(question)) normalizeQuestion(question, questionIndex, index, warnings);
  });
}

/**
 * 归一化听力块的 segments：段 id 补全、startSec/endSec 转换与剥离、题目 id 补全。
 * 仅处理 `segments` 数组存在的情况；缺失 segments 等核心字段仍交给 MaterialSchema 拒绝。
 */
export function normalizeListeningSegments(block: JsonRecord, warnings: string[]): void {
  if (!Array.isArray(block.segments)) return;
  block.segments.forEach((segment, index) => {
    if (isRecord(segment)) normalizeSegment(segment, index, warnings);
  });
}
