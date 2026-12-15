import { MaterialSchema } from '../../core/schema/material';
import type { QuestionResultsMap } from '../../core/registry/step-types';
import { MATERIAL_ID } from './fixture-builders';
import { choiceBlock } from './fixtures-choice';
import { fillBlock } from './fixtures-fill';
import { gapBlock } from './fixtures-gap';
import { readingBlock } from './fixtures-reading';

export {
  CLASS_ID,
  MATERIAL_ID,
  analysis,
  makeSpotlight,
  options,
  printProps,
  teachProps,
  zhOptions,
} from './fixture-builders';
export type {
  AnalysisFixture,
  OptionFixture,
  PrintOverrides,
  TeachOverrides,
  ZhOptionFixture,
} from './fixture-builders';
export {
  CHOICE_P1,
  CHOICE_P1_PLAIN,
  CHOICE_P2,
  CHOICE_P2_PLAIN,
  CHOICE_P3,
  CHOICE_P3_PLAIN,
  choiceBlock,
} from './fixtures-choice';
export {
  FILL_P1,
  FILL_P1_PLAIN,
  FILL_P2,
  FILL_P2_PLAIN,
  FILL_P3,
  FILL_P3_PLAIN,
  fillBlock,
} from './fixtures-fill';
export {
  GAP_OPTION_C,
  GAP_OPTION_F,
  GAP_OPTION_G,
  GAP_P1,
  GAP_P2,
  gapBlock,
} from './fixtures-gap';
export { readingBlock } from './fixtures-reading';

/**
 * Every question id across the four fixtures. Ids are globally unique so one
 * shared result map can drive all blocks.
 */
export const ALL_QUESTION_IDS = [
  'q-1',
  'q-2',
  'q-3',
  'q-4',
  'gap-1',
  'gap-2',
  'gap-3',
  'gap-4',
  'choice-b1',
  'choice-b2',
  'choice-b3',
  'choice-b4',
  'fill-b1',
  'fill-b2',
  'fill-b3',
  'fill-b4',
] as const;

/**
 * Per-block mix: item 1 critical, item 2 warning, item 3 mastered, item 4
 * unrated (absent from the map).
 */
export const questionResults: QuestionResultsMap = {
  'q-1': { difficulty: 'critical', accuracyRate: 42.5 },
  'q-2': { difficulty: 'warning', accuracyRate: 63 },
  'q-3': { difficulty: 'mastered', accuracyRate: 88 },
  'gap-1': { difficulty: 'critical', accuracyRate: 40 },
  'gap-2': { difficulty: 'warning', accuracyRate: 61 },
  'gap-3': { difficulty: 'mastered', accuracyRate: 90 },
  'choice-b1': { difficulty: 'critical', accuracyRate: 35 },
  'choice-b2': { difficulty: 'warning', accuracyRate: 58 },
  'choice-b3': { difficulty: 'mastered', accuracyRate: 86 },
  'fill-b1': { difficulty: 'critical', accuracyRate: 45 },
  'fill-b2': { difficulty: 'warning', accuracyRate: 66 },
  'fill-b3': { difficulty: 'mastered', accuracyRate: 91 },
};

/** Every question mastered, so `onlyDifficult` hides all of them. */
export const allMasteredResults: QuestionResultsMap = Object.fromEntries(
  ALL_QUESTION_IDS.map((id) => [id, { difficulty: 'mastered', accuracyRate: 95 }] as const),
);

/** Validated material that bundles the four core blocks. */
export const material = MaterialSchema.parse({
  id: MATERIAL_ID,
  title: 'Task 05 四题型联测',
  sourceType: 'exam',
  tags: ['task-05', '四题型'],
  contextVocab: [],
  blocks: [readingBlock, gapBlock, choiceBlock, fillBlock],
  createdAt: 1,
  updatedAt: 1,
});
