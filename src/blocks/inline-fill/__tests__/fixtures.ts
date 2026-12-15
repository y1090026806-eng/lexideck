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
  InlineFillBlank,
  InlineFillBlock,
  InlineFillParagraph,
} from '../display';

/**
 * Shared fixtures for the inline-fill tests.
 *
 * Default block: two paragraphs, three blanks.
 * - b1 / 36: hint `walk`, accepted `walked`, grammar_tense — in p1.
 * - b2 / 37: hint `be`, accepted `was` + `felt` (two accepted answers) — in p1.
 * - b3 / 38: hint `hand in`, accepted `to hand in` + `to hand`, grammar_non_finite — in p2.
 *
 * `p1` deliberately has two gaps and `p2` one, with plain runs on both sides of
 * each gap so ClickableText sentence resolution can be exercised from either
 * side.
 */
export const TITLE = '语法填空：A Morning Routine';
export const SUBTITLE = 'Unit 3 语法填空';

export const B1_ANALYSIS = 'yesterday 提示一般过去时，walk 的过去式为 walked。';
export const B2_ANALYSIS = '主语 she 为第三人称单数，be 动词用 was；felt 亦通。';
export const B3_ANALYSIS = 'ask sb to do sth 结构，故填 to hand in。';

export function makeParagraph(id: string, en: string, zh?: string): InlineFillParagraph {
  return { id, en, anchors: [], ...(zh === undefined ? {} : { zh }) };
}

export function makeBlank(
  overrides: Partial<InlineFillBlank> & Pick<InlineFillBlank, 'id' | 'number'>,
): InlineFillBlank {
  const { id, number, ...rest } = overrides;
  return {
    id,
    number,
    acceptedAnswers: ['answer'],
    knowledgeTag: 'grammar_tense',
    analysis: '',
    ...rest,
  };
}

export function makeInlineFillBlock(overrides: Partial<InlineFillBlock> = {}): InlineFillBlock {
  return {
    id: 'fill-1',
    title: TITLE,
    subtitle: SUBTITLE,
    type: 'inline_fill',
    structureNodes: [],
    keyExpressions: [],
    paragraphs: [
      makeParagraph(
        'p1',
        'She {{36}} to school yesterday, and she {{37}} happy.',
        '她昨天步行去上学，而且她很高兴。',
      ),
      makeParagraph(
        'p2',
        'The teacher asked her {{38}} the homework on time.',
        '老师让她按时交作业。',
      ),
    ],
    blanks: [
      {
        id: 'b1',
        number: '36',
        hint: 'walk',
        acceptedAnswers: ['walked'],
        knowledgeTag: 'grammar_tense',
        analysis: B1_ANALYSIS,
      },
      {
        id: 'b2',
        number: '37',
        hint: 'be',
        acceptedAnswers: ['was', 'felt'],
        knowledgeTag: 'grammar_tense',
        analysis: B2_ANALYSIS,
      },
      {
        id: 'b3',
        number: '38',
        hint: 'hand in',
        acceptedAnswers: ['to hand in', 'to hand'],
        knowledgeTag: 'grammar_non_finite',
        analysis: B3_ANALYSIS,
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
  overrides: Partial<BlockTeachProps<'inline_fill'>> = {},
): BlockTeachProps<'inline_fill'> {
  return {
    block: overrides.block ?? makeInlineFillBlock(),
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
  overrides: Partial<BlockPrintProps<'inline_fill'>> = {},
): BlockPrintProps<'inline_fill'> {
  return {
    block: overrides.block ?? makeInlineFillBlock(),
    onlyDifficult: false,
    questionResults: {},
    includeAnswers: false,
    ...overrides,
  };
}

export function makeEditProps(
  overrides: Partial<BlockEditProps<'inline_fill'>> = {},
): BlockEditProps<'inline_fill'> {
  return {
    block: overrides.block ?? makeInlineFillBlock(),
    onChange: vi.fn<(next: InlineFillBlock) => void>(),
    ...overrides,
  };
}

/** Non-null accessor for a paragraph, with a clear failure when the fixture is wrong. */
export function paragraphAt(block: InlineFillBlock, index: number): InlineFillParagraph {
  const paragraph = block.paragraphs[index];
  if (paragraph === undefined) throw new Error(`paragraph ${index} missing from fixture`);
  return paragraph;
}

/** Non-null accessor for a blank, with a clear failure when the fixture is wrong. */
export function blankAt(block: InlineFillBlock, index: number): InlineFillBlank {
  const blank = block.blanks[index];
  if (blank === undefined) throw new Error(`blank ${index} missing from fixture`);
  return blank;
}
