import { vi } from 'vitest';
import type {
  BlockEditProps,
  BlockPrintProps,
  BlockTeachProps,
} from '../../../core/registry/block-plugin';
import type { QuestionResultsMap, SpotlightSnapshot } from '../../../core/registry/step-types';
import type { ReadingMcqBlock } from '../types';

/**
 * Shared fixture for the reading-mcq tests.
 *
 * Evidence coverage on purpose:
 * - q-1: `evidenceAnchorId` resolves by anchor id on p-1;
 * - q-2: `evidenceAnchorId` resolves by anchor id on p-2 (anchor has no questionId);
 * - q-3: no `evidenceAnchorId`, falls back to `anchor.questionId === 'q-3'` on p-3;
 * - q-4: no evidence at all, empty distractors and no takeaway.
 */
export const readingBlock: ReadingMcqBlock = {
  id: 'reading-block-1',
  title: '阅读理解 A 篇：The School Garden',
  subtitle: '校园菜园里的劳动课',
  type: 'reading_mcq',
  structureNodes: [
    {
      label: '引入',
      summary: '学校开辟菜园作为劳动课程。',
      quote: 'Students at River High School plant vegetables in the school garden every spring.',
    },
  ],
  keyExpressions: [
    { en: 'take care of', zh: '照顾；照料', usage: 'take care of the garden' },
  ],
  paragraphs: [
    {
      id: 'p-1',
      en: 'Students at River High School plant vegetables in the school garden every spring.',
      zh: '河高中的学生每年春天都在校园菜园里种菜。',
      anchors: [
        {
          id: 'anchor-q1',
          quote: 'plant vegetables in the school garden',
          questionId: 'q-1',
        },
      ],
    },
    {
      id: 'p-2',
      en: 'They water the plants twice a week and record their growth in a notebook.',
      zh: '他们每周给植物浇两次水，并在笔记本上记录它们的生长情况。',
      anchors: [{ id: 'anchor-q2', quote: 'water the plants twice a week' }],
    },
    {
      id: 'p-3',
      en: 'The project teaches them patience and team spirit.',
      zh: '这个项目教会他们耐心与团队精神。',
      anchors: [
        {
          id: 'anchor-q3',
          quote: 'teaches them patience and team spirit',
          questionId: 'q-3',
        },
      ],
    },
  ],
  questions: [
    {
      id: 'q-1',
      number: '1',
      stem: 'What do the students do every spring?',
      options: [
        { label: 'A', text: 'They plant vegetables in the school garden.' },
        { label: 'B', text: 'They sell vegetables at the market.' },
        { label: 'C', text: 'They visit a farm outside the city.' },
        { label: 'D', text: 'They clean the school library.' },
      ],
      answer: 'A',
      evidenceAnchorId: 'anchor-q1',
      knowledgeTag: 'reading_detail',
      analysis: {
        whyCorrect:
          'The first paragraph says that students plant vegetables in the school garden every spring.',
        distractors: [
          { label: 'B', reason: 'The passage never mentions selling vegetables at the market.' },
          { label: 'C', reason: 'No farm outside the city is mentioned in the passage.' },
        ],
        takeaway: '细节题先圈定时间状语 every spring，再回到原文比对动作。',
      },
    },
    {
      id: 'q-2',
      number: '2',
      stem: 'How often do the students water the plants?',
      options: [
        { label: 'A', text: 'Once a week.' },
        { label: 'B', text: 'Twice a week.' },
        { label: 'C', text: 'Every day.' },
        { label: 'D', text: 'Every month.' },
      ],
      answer: 'B',
      evidenceAnchorId: 'anchor-q2',
      knowledgeTag: 'reading_detail',
      analysis: {
        whyCorrect: 'The second paragraph says they water the plants twice a week.',
        distractors: [{ label: 'A', reason: 'The passage says twice a week, not once a week.' }],
        takeaway: '频度题抓住 twice a week 这类频率表达。',
      },
    },
    {
      id: 'q-3',
      number: '3',
      stem: 'What does the school garden project teach the students?',
      options: [
        { label: 'A', text: 'Patience and team spirit.' },
        { label: 'B', text: 'Cooking and shopping.' },
        { label: 'C', text: 'Drawing and singing.' },
        { label: 'D', text: 'Reading and writing.' },
      ],
      answer: 'A',
      knowledgeTag: 'reading_main_idea',
      analysis: {
        whyCorrect: 'The last paragraph says the project teaches them patience and team spirit.',
        distractors: [],
        takeaway: '主旨题关注文末总结句。',
      },
    },
    {
      id: 'q-4',
      number: '4',
      stem: 'Which word best describes the students?',
      options: [
        { label: 'A', text: 'Lazy.' },
        { label: 'B', text: 'Careless.' },
        { label: 'C', text: 'Hard-working.' },
        { label: 'D', text: 'Shy.' },
      ],
      answer: 'C',
      knowledgeTag: 'reading_inference',
      analysis: {
        whyCorrect:
          'The students plant, water and record the plants, so they are hard-working.',
        distractors: [
          { label: 'B', reason: 'They record their growth carefully, so they are not careless.' },
        ],
      },
    },
  ],
};

/** q-1 critical, q-2 warning, q-3 mastered, q-4 unrated. */
export const questionResults: QuestionResultsMap = {
  'q-1': { difficulty: 'critical', accuracyRate: 42.5 },
  'q-2': { difficulty: 'warning', accuracyRate: 63 },
  'q-3': { difficulty: 'mastered', accuracyRate: 88 },
};

/** Results where nothing is critical/warning, so onlyDifficult hides everything. */
export const allMasteredResults: QuestionResultsMap = {
  'q-1': { difficulty: 'mastered', accuracyRate: 90 },
  'q-2': { difficulty: 'mastered', accuracyRate: 85 },
  'q-3': { difficulty: 'mastered', accuracyRate: 88 },
  'q-4': { difficulty: 'mastered', accuracyRate: 92 },
};

export function blockWith(overrides: Partial<ReadingMcqBlock>): ReadingMcqBlock {
  return { ...readingBlock, ...overrides };
}

export function snapshot(overrides: Partial<SpotlightSnapshot> = {}): SpotlightSnapshot {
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

export const idleSpotlight: SpotlightSnapshot = snapshot();

export function answerSpotlight(questionId: string): SpotlightSnapshot {
  return snapshot({
    activeIndex: 0,
    activeQuestionId: questionId,
    activeAnchorId: 'anchor-q1',
    activeParagraphId: 'p-1',
    phase: 'answer',
    totalTargets: 4,
  });
}

export function questionSpotlight(questionId: string): SpotlightSnapshot {
  return snapshot({
    activeIndex: 0,
    activeQuestionId: questionId,
    phase: 'question',
    totalTargets: 4,
  });
}

export function teachProps(
  overrides: Partial<BlockTeachProps<'reading_mcq'>> = {},
): BlockTeachProps<'reading_mcq'> {
  return {
    block: readingBlock,
    mode: 'teach',
    showTranslation: false,
    onlyDifficult: false,
    questionResults: {},
    onRateQuestion: vi.fn(),
    spotlight: idleSpotlight,
    onSpotlightJump: vi.fn(),
    ...overrides,
  };
}

export function editProps(
  overrides: Partial<BlockEditProps<'reading_mcq'>> = {},
): BlockEditProps<'reading_mcq'> {
  return { block: readingBlock, onChange: vi.fn(), ...overrides };
}

export function printProps(
  overrides: Partial<BlockPrintProps<'reading_mcq'>> = {},
): BlockPrintProps<'reading_mcq'> {
  return {
    block: readingBlock,
    onlyDifficult: false,
    questionResults: {},
    includeAnswers: false,
    ...overrides,
  };
}
