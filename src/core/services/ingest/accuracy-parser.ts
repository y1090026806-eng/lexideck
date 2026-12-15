import type { DifficultyLevel } from '../../schema/common';

export interface AccuracyRow {
  questionNumber: string;
  accuracyRate: number;
  difficulty: DifficultyLevel;
}

export interface AccuracyThresholds {
  criticalBelow: number;
  masteredAbove: number;
}

export const DEFAULT_ACCURACY_THRESHOLDS: AccuracyThresholds = { criticalBelow: 50, masteredAbove: 75 };

/** 得分率分档：< criticalBelow 为 critical，> masteredAbove 为 mastered，其余 warning。 */
export function classifyAccuracy(
  rate: number,
  thresholds: AccuracyThresholds = DEFAULT_ACCURACY_THRESHOLDS,
): DifficultyLevel {
  if (rate < thresholds.criticalBelow) return 'critical';
  if (rate > thresholds.masteredAbove) return 'mastered';
  return 'warning';
}

/** 全角数字/冒号/逗号/句点/百分号与全角空格归一化，保留换行与制表符。 */
function normalizeText(text: string): string {
  return text
    .replace(/[\uFF10-\uFF19]/g, (digit) => String.fromCharCode(digit.charCodeAt(0) - 0xfee0))
    .replace(/：/g, ':')
    .replace(/，/g, ',')
    .replace(/％/g, '%')
    .replace(/．/g, '.')
    .replace(/\u3000/g, ' ');
}

/**
 * 题号 + 得分率配对：
 * `21 45%` / `21: 68.5` / `21题\t82%` / `21. 35` / `21：45％` / `第21题 45%` / `21, 45%` / `21 45` 等。
 * 题号前不能紧跟数字、`.` 或 `-`，避免把 `21-25`、`68.5` 误拆；`21. 35` 的点号分隔要求后跟空白。
 * 多对同行（`21:45% 22:80%`）可连续匹配；行尾多余列（`21\t45%\t12`）只取第一对。
 */
const PAIR_PATTERN =
  /(?<![\d.-])(?:第[ \t]*)?(\d+)[ \t]*(?:题[ \t]*)?(?:[:,、][ \t]*|\.[ \t]+|[ \t]+)(\d+(?:\.\d+)?)[ \t]*%?/g;

/**
 * 解析粘贴的得分率文本，返回按题号首次出现顺序排列的行。
 * 得分率超出 0-100 或无法解析的条目被跳过；同题号重复出现时后者覆盖前者的数值，顺序不变。
 */
export function parseAccuracyText(
  text: string,
  thresholds: AccuracyThresholds = DEFAULT_ACCURACY_THRESHOLDS,
): AccuracyRow[] {
  const normalized = normalizeText(text);
  const rows = new Map<string, AccuracyRow>();
  for (const match of normalized.matchAll(PAIR_PATTERN)) {
    const questionNumber = match[1];
    const rateText = match[2];
    if (questionNumber === undefined || rateText === undefined) continue;
    const rate = Number(rateText);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) continue;
    rows.set(questionNumber, {
      questionNumber,
      accuracyRate: rate,
      difficulty: classifyAccuracy(rate, thresholds),
    });
  }
  return [...rows.values()];
}

export const parseAccuracyPaste: typeof parseAccuracyText = parseAccuracyText;
