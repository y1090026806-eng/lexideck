/**
 * 讲评台双轨字号设置：原文（passage）与题目（question）独立调节。
 * 数值以 px 为单位，均为偶数步长，范围与默认值见下。
 */

export const PASSAGE_FONT_SIZE_MIN = 16;
export const PASSAGE_FONT_SIZE_MAX = 36;
export const PASSAGE_FONT_SIZE_STEP = 2;
export const DEFAULT_PASSAGE_FONT_SIZE = 20;

export const QUESTION_FONT_SIZE_MIN = 14;
export const QUESTION_FONT_SIZE_MAX = 30;
export const QUESTION_FONT_SIZE_STEP = 2;
export const DEFAULT_QUESTION_FONT_SIZE = 18;

export const PASSAGE_FONT_PRESETS = [16, 20, 24, 28, 32] as const;
export const QUESTION_FONT_PRESETS = [14, 18, 22, 26, 30] as const;

function clamp(size: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(size)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(size)));
}

export function clampPassageFontSize(size: number): number {
  return clamp(size, PASSAGE_FONT_SIZE_MIN, PASSAGE_FONT_SIZE_MAX, DEFAULT_PASSAGE_FONT_SIZE);
}

export function clampQuestionFontSize(size: number): number {
  return clamp(size, QUESTION_FONT_SIZE_MIN, QUESTION_FONT_SIZE_MAX, DEFAULT_QUESTION_FONT_SIZE);
}
