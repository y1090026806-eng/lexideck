import type {
  BlockEditProps,
  BlockPrintProps,
  BlockTeachProps,
} from '../../../core/registry/block-plugin';
import type {
  QuestionResultsMap,
  RateQuestionHandler,
  SpotlightSnapshot,
} from '../../../core/registry/step-types';
import type { GapMatchingBlock } from '../types';

export const P1_EN =
  'However, the benefits of reading are clear. {{36}} Many students still prefer screens.';
export const P2_EN =
  'In addition, teachers report better focus. {{37}} Therefore, the school keeps a quiet reading hour.';

export const OPTION_B = 'However, some students find it hard to concentrate.';
export const OPTION_C = 'Reading aloud helps students remember new words.';
export const OPTION_E = 'They also learn to share ideas with classmates.';

export const gapBlockFixture: GapMatchingBlock = {
  id: 'gap-block-1',
  type: 'gap_matching',
  title: '七选五专项练习',
  subtitle: 'Reading habits',
  structureNodes: [{ label: '总—分', summary: '先总述阅读好处，再分述课堂做法' }],
  keyExpressions: [{ en: 'in addition', zh: '此外', usage: '递进' }],
  paragraphs: [
    {
      id: 'p1',
      en: P1_EN,
      anchors: [],
      zh: '然而，阅读的好处显而易见。……许多学生仍然更喜欢屏幕。',
    },
    {
      id: 'p2',
      en: P2_EN,
      anchors: [],
      zh: '此外，老师们反映注意力更集中。……因此，学校保留了安静的阅读时间。',
    },
  ],
  options: [
    { label: 'A', text: 'It is a habit that takes years to build.', zh: '这是一个需要多年养成的习惯。' },
    { label: 'B', text: OPTION_B, zh: '然而，一些学生发现很难集中注意力。' },
    { label: 'C', text: OPTION_C, zh: '大声朗读帮助学生记住新词。' },
    { label: 'D', text: 'For example, many students prefer screens to paper.', zh: '例如，许多学生更喜欢屏幕而不是纸张。' },
    { label: 'E', text: OPTION_E, zh: '他们也学会与同学分享想法。' },
    { label: 'F', text: 'As a result, the library is open every afternoon.', zh: '因此，图书馆每天下午开放。' },
    { label: 'G', text: 'In contrast, the old method wastes a lot of time.', zh: '相比之下，旧方法浪费很多时间。' },
  ],
  gaps: [
    {
      id: 'gap-1',
      number: '36',
      answer: 'C',
      cohesionSignals: ['however', 'moreover'],
      knowledgeTag: 'discourse_cohesion',
      analysis: '前句讲阅读好处，后句转折说学生仍偏爱屏幕，需要承接“阅读有帮助”的选项。',
    },
    {
      id: 'gap-2',
      number: '37',
      answer: 'E',
      cohesionSignals: ['in addition', 'therefore'],
      knowledgeTag: 'discourse_cohesion',
      analysis: 'In addition 引出老师反馈，后文 therefore 得出学校做法，需要补充学生收获的选项。',
    },
  ],
};

/** Fresh deep copy so tests can mutate state without leaking into each other. */
export function makeGapBlock(overrides: Partial<GapMatchingBlock> = {}): GapMatchingBlock {
  return {
    ...gapBlockFixture,
    structureNodes: gapBlockFixture.structureNodes.map((node) => ({ ...node })),
    keyExpressions: gapBlockFixture.keyExpressions.map((item) => ({ ...item })),
    paragraphs: gapBlockFixture.paragraphs.map((paragraph) => ({ ...paragraph })),
    options: gapBlockFixture.options.map((option) => ({ ...option })),
    gaps: gapBlockFixture.gaps.map((gap) => ({ ...gap, cohesionSignals: [...gap.cohesionSignals] })),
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
    totalTargets: 2,
    ...overrides,
  };
}

export const noopRate: RateQuestionHandler = () => undefined;
export const noopJump = (_questionId: string): void => undefined;

export function teachProps(
  overrides: Partial<BlockTeachProps<'gap_matching'>> = {},
): BlockTeachProps<'gap_matching'> {
  return {
    block: makeGapBlock(),
    mode: 'teach',
    showTranslation: false,
    onlyDifficult: false,
    questionResults: {},
    onRateQuestion: noopRate,
    spotlight: makeSpotlight(),
    onSpotlightJump: noopJump,
    ...overrides,
  };
}

export function editProps(
  overrides: Partial<BlockEditProps<'gap_matching'>> = {},
): BlockEditProps<'gap_matching'> {
  return { block: makeGapBlock(), onChange: () => undefined, ...overrides };
}

export function printProps(
  overrides: Partial<BlockPrintProps<'gap_matching'>> = {},
): BlockPrintProps<'gap_matching'> {
  return {
    block: makeGapBlock(),
    onlyDifficult: false,
    questionResults: {},
    includeAnswers: false,
    ...overrides,
  };
}

export type { QuestionResultsMap };
