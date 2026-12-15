import { vi } from 'vitest';
import type {
  BlockEditProps,
  BlockPrintProps,
  BlockTeachProps,
} from '../../../core/registry/block-plugin';
import type {
  DifficultyLevel,
  QuestionResultsMap,
  RateQuestionHandler,
  SpotlightSnapshot,
  StepPhase,
} from '../../../core/registry/step-types';
import type {
  ChoiceBlank,
  ChoiceParagraph,
  InlineChoiceBlock,
} from '../types';

/**
 * Shared fixtures for the inline-choice tests.
 *
 * Default block: two paragraphs, three blanks.
 * - b1 / 21: options A tired / B nervous / C excited / D calm, answer B,
 *   vocab_context — in p1 (`... {{21}} ... {{22}} ...`).
 * - b2 / 22: options A possible / B impossible / C important / D easy, answer C,
 *   reading_inference — also in p1.
 * - b3 / 23: options A Although / B Because / C Unless / D Until, answer A,
 *   grammar_function_word, empty clue — in p2.
 *
 * p1 carries two tokens and p2 one so paragraph lookup can be proven to follow
 * the `{{21}}` token, not the blank array index.
 */
export const TITLE = '语境选词：A Nervous Speech';
export const SUBTITLE = 'Unit 4 语境选词';

export const P1_EN = 'I felt {{21}} before the speech, but I knew it was {{22}} to stay calm.';
export const P1_ZH = '演讲前我感到很紧张，但我知道保持冷静很重要。';
export const P2_EN = '{{23}} I was nervous, I finished the talk and felt proud.';
export const P2_ZH = '尽管我很紧张，我还是完成了演讲并感到自豪。';

export const B1_CLUE = 'My hands were shaking and I could hardly breathe.';
export const B2_CLUE = 'Everyone told me that staying calm mattered most.';

export function makeParagraph(id: string, en: string, zh?: string): ChoiceParagraph {
  return { id, en, anchors: [], ...(zh === undefined ? {} : { zh }) };
}

export function makeChoiceBlock(overrides: Partial<InlineChoiceBlock> = {}): InlineChoiceBlock {
  return {
    id: 'choice-1',
    title: TITLE,
    subtitle: SUBTITLE,
    type: 'inline_choice',
    structureNodes: [],
    keyExpressions: [],
    paragraphs: [
      makeParagraph('p1', P1_EN, P1_ZH),
      makeParagraph('p2', P2_EN, P2_ZH),
    ],
    blanks: [
      {
        id: 'b1',
        number: '21',
        options: [
          { label: 'A', text: 'tired', zh: '疲惫的' },
          { label: 'B', text: 'nervous', zh: '紧张的' },
          { label: 'C', text: 'excited', zh: '兴奋的' },
          { label: 'D', text: 'calm', zh: '平静的' },
        ],
        answer: 'B',
        knowledgeTag: 'vocab_context',
        clue: B1_CLUE,
      },
      {
        id: 'b2',
        number: '22',
        options: [
          { label: 'A', text: 'possible', zh: '可能的' },
          { label: 'B', text: 'impossible' },
          { label: 'C', text: 'important', zh: '重要的' },
          { label: 'D', text: 'easy', zh: '容易的' },
        ],
        answer: 'C',
        knowledgeTag: 'reading_inference',
        clue: B2_CLUE,
      },
      {
        id: 'b3',
        number: '23',
        options: [
          { label: 'A', text: 'Although', zh: '尽管' },
          { label: 'B', text: 'Because', zh: '因为' },
          { label: 'C', text: 'Unless', zh: '除非' },
          { label: 'D', text: 'Until', zh: '直到' },
        ],
        answer: 'A',
        knowledgeTag: 'grammar_function_word',
        clue: '',
      },
    ],
    ...overrides,
  };
}

export function makeSpotlight(overrides: Partial<SpotlightSnapshot> = {}): SpotlightSnapshot {
  return {
    activeIndex: -1,
    activeQuestionId: null,
    activeAnchorId: null,
    activeParagraphId: null,
    phase: 'idle',
    totalTargets: 3,
    ...overrides,
  };
}

/** Build a `questionResults` map from `[blankId, difficulty]` pairs. */
export function makeResults(entries: readonly [string, DifficultyLevel][]): QuestionResultsMap {
  const results: QuestionResultsMap = {};
  for (const [id, difficulty] of entries) results[id] = { difficulty };
  return results;
}

export function makeTeachProps(
  overrides: Partial<BlockTeachProps<'inline_choice'>> = {},
): BlockTeachProps<'inline_choice'> {
  return {
    block: overrides.block ?? makeChoiceBlock(),
    mode: 'teach',
    showTranslation: false,
    onlyDifficult: false,
    questionResults: {},
    onRateQuestion: vi.fn<RateQuestionHandler>(),
    spotlight: makeSpotlight(),
    onSpotlightJump: vi.fn<(questionId: string, phase?: StepPhase) => void>(),
    ...overrides,
  };
}

export function makePrintProps(
  overrides: Partial<BlockPrintProps<'inline_choice'>> = {},
): BlockPrintProps<'inline_choice'> {
  return {
    block: overrides.block ?? makeChoiceBlock(),
    onlyDifficult: false,
    questionResults: {},
    includeAnswers: false,
    ...overrides,
  };
}

export function makeEditProps(
  overrides: Partial<BlockEditProps<'inline_choice'>> = {},
): BlockEditProps<'inline_choice'> {
  return {
    block: overrides.block ?? makeChoiceBlock(),
    onChange: vi.fn<(next: InlineChoiceBlock) => void>(),
    ...overrides,
  };
}

/** Non-null accessor for a paragraph, with a clear failure when the fixture is wrong. */
export function paragraphAt(block: InlineChoiceBlock, index: number): ChoiceParagraph {
  const paragraph = block.paragraphs[index];
  if (paragraph === undefined) throw new Error(`paragraph ${index} missing from fixture`);
  return paragraph;
}

/** Non-null accessor for a blank, with a clear failure when the fixture is wrong. */
export function blankAt(block: InlineChoiceBlock, index: number): ChoiceBlank {
  const blank = block.blanks[index];
  if (blank === undefined) throw new Error(`blank ${index} missing from fixture`);
  return blank;
}
