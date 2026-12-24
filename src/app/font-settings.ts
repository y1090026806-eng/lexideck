import { z } from 'zod';

/**
 * 讲评台双轨字号设置：原文（passage）与题目（question）独立调节。
 * 数值以 px 为单位。课堂投屏需要照顾后排学生，因此上限较高、步长为 4px
 * （2px 的步长在投影上几乎看不出变化）。
 */

export const PASSAGE_FONT_SIZE_MIN = 16;
export const PASSAGE_FONT_SIZE_MAX = 48;
export const PASSAGE_FONT_SIZE_STEP = 4;
export const DEFAULT_PASSAGE_FONT_SIZE = 20;

export const QUESTION_FONT_SIZE_MIN = 14;
export const QUESTION_FONT_SIZE_MAX = 40;
export const QUESTION_FONT_SIZE_STEP = 4;
export const DEFAULT_QUESTION_FONT_SIZE = 18;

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

/**
 * Uniform scale for everything in the classroom reader that is not passage or
 * question body text (labels such as “正确答案：”, badges, hints, toolbars,
 * the word popover). 1 at the default question size, so the default look is
 * unchanged; the CSS contract lives in `index.css` (`.lexi-scaled`).
 */
export function readerScale(questionFontSize: number): number {
  const scale = clampQuestionFontSize(questionFontSize) / DEFAULT_QUESTION_FONT_SIZE;
  return Math.round(scale * 100) / 100;
}

/** Meta key under which the teacher's font sizes survive reloads. */
export const FONT_PREFS_META_KEY = 'ui.fontSizes';

const FontPrefsSchema = z.object({
  passageFontSize: z.number(),
  questionFontSize: z.number(),
});

export interface FontPrefs {
  passageFontSize: number;
  questionFontSize: number;
}

/** Standard desktop preset (matching default passage/question sizes). */
export const DESKTOP_FONT_PRESET: FontPrefs = {
  passageFontSize: DEFAULT_PASSAGE_FONT_SIZE,
  questionFontSize: DEFAULT_QUESTION_FONT_SIZE,
};

/** One-tap classroom big-screen preset for back-row readability. */
export const BIG_SCREEN_FONT_PRESET: FontPrefs = {
  passageFontSize: 32,
  questionFontSize: 26,
};

export function isBigScreenFontPreset(passageFontSize: number, questionFontSize: number): boolean {
  return (
    passageFontSize === BIG_SCREEN_FONT_PRESET.passageFontSize &&
    questionFontSize === BIG_SCREEN_FONT_PRESET.questionFontSize
  );
}

/** Validates a persisted value; anything malformed falls back to `null` (defaults). */
export function parseFontPrefs(value: unknown): FontPrefs | null {
  const parsed = FontPrefsSchema.safeParse(value);
  if (!parsed.success) return null;
  return {
    passageFontSize: clampPassageFontSize(parsed.data.passageFontSize),
    questionFontSize: clampQuestionFontSize(parsed.data.questionFontSize),
  };
}
