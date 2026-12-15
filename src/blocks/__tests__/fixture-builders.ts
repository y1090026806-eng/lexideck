import { vi } from 'vitest';
import type {
  BlockOfType,
  BlockPrintProps,
  BlockTeachProps,
  BlockType,
} from '../../core/registry/block-plugin';
import type {
  QuestionResultsMap,
  SpotlightSnapshot,
  StepPhase,
} from '../../core/registry/step-types';

/** Shared identity used by every cross-block fixture and provider harness. */
export const CLASS_ID = 'class-1';
export const MATERIAL_ID = 'material-1';

export interface OptionFixture {
  label: string;
  text: string;
}

export interface ZhOptionFixture extends OptionFixture {
  zh: string;
}

/** Build reading / gap options (`label`, `text`) without repeating object keys. */
export function options(...items: [string, string][]): OptionFixture[] {
  return items.map(([label, text]) => ({ label, text }));
}

/** Build inline-choice options carrying the Chinese gloss (`label`, `text`, `zh`). */
export function zhOptions(...items: [string, string, string][]): ZhOptionFixture[] {
  return items.map(([label, text, zh]) => ({ label, text, zh }));
}

export interface AnalysisFixture {
  whyCorrect: string;
  distractors: { label: string; reason: string }[];
  takeaway?: string;
}

/** Reading analysis block with optional distractors and takeaway. */
export function analysis(
  whyCorrect: string,
  distractors: { label: string; reason: string }[] = [],
  takeaway?: string,
): AnalysisFixture {
  return takeaway === undefined
    ? { whyCorrect, distractors }
    : { whyCorrect, distractors, takeaway };
}

export function makeSpotlight(overrides: Partial<SpotlightSnapshot> = {}): SpotlightSnapshot {
  return {
    activeIndex: -1,
    activeQuestionId: null,
    activeAnchorId: null,
    activeParagraphId: null,
    phase: 'idle',
    totalTargets: 0,
    ...overrides,
  };
}

export interface TeachOverrides {
  mode?: 'teach' | 'prep';
  showTranslation?: boolean;
  onlyDifficult?: boolean;
  questionResults?: QuestionResultsMap;
  spotlight?: SpotlightSnapshot;
}

export function teachProps<T extends BlockType>(
  block: BlockOfType<T>,
  overrides: TeachOverrides = {},
): BlockTeachProps<T> {
  return {
    block,
    mode: overrides.mode ?? 'teach',
    showTranslation: overrides.showTranslation ?? false,
    onlyDifficult: overrides.onlyDifficult ?? false,
    questionResults: overrides.questionResults ?? {},
    onRateQuestion: vi.fn(),
    spotlight: overrides.spotlight ?? makeSpotlight(),
    onSpotlightJump: vi.fn<(questionId: string, phase?: StepPhase) => void>(),
  };
}

export interface PrintOverrides {
  onlyDifficult?: boolean;
  questionResults?: QuestionResultsMap;
  includeAnswers?: boolean;
}

export function printProps<T extends BlockType>(
  block: BlockOfType<T>,
  overrides: PrintOverrides = {},
): BlockPrintProps<T> {
  return {
    block,
    onlyDifficult: overrides.onlyDifficult ?? false,
    questionResults: overrides.questionResults ?? {},
    includeAnswers: overrides.includeAnswers ?? false,
  };
}
