/**
 * Fixtures for the listening-sync teach view tests (Task 07.3).
 *
 * Pure data + prop builders only: no DB, no rendering. The main block carries
 * two segments and five questions so the same data exercises the view switch,
 * evidence highlighting (exact + whitespace-folded + missing quotes), the
 * only-difficult filter, the answer panel and the step-target projection.
 * The zero-spoiler block carries sentinel tokens in `answer` and `analysis`
 * that must never appear before the teacher opens them.
 */
import { vi } from 'vitest';
import type { BlockTeachProps } from '../../../core/registry/block-plugin';
import type {
  QuestionResultsMap,
  RateQuestionHandler,
  SpotlightSnapshot,
  StepPhase,
} from '../../../core/registry/step-types';
import { findQuestionById } from '../steps';
import type { ListeningOption, ListeningSegment, ListeningSyncBlock } from '../types';

export const MATERIAL_ID = 'material-listening-teach';
export const CLASS_ID = 'class-listening-teach';
export const BLOCK_ID = 'block-listening-teach';

export const SEG1_ID = 'seg-listening-1';
export const SEG2_ID = 'seg-listening-2';

/** Sentinels that must not leak into header / collapsed cards / transcript / evidence beat. */
export const ANSWER_LEAK_TOKEN = 'ZZANSWERLEAKZZ';
export const ANALYSIS_LEAK_TOKEN = 'ZZANALYSISLEAKZZ';

export const SEG1_TRANSCRIPT =
  'Good morning, Tom. Where are you going this weekend? I plan to visit the city library with my sister. That sounds great. I will go to the science museum instead.';
export const SEG1_TRANSLATION =
  '早上好，汤姆。这个周末你打算去哪里？我打算和姐姐一起去市图书馆。听起来不错。不过我还是要去科学博物馆。';
export const SEG2_TRANSCRIPT =
  'The school art festival will be held next Friday afternoon in the school hall. Students can sign up for the singing competition before Wednesday.';
export const SEG2_TRANSLATION =
  '学校艺术节将于下周五下午在学校礼堂举行。学生可以在周三之前报名参加歌唱比赛。';

/** Exact evidence quote for q1 — rendered verbatim inside the `<mark>`. */
export const Q1_EVIDENCE = 'I will go to the science museum instead.';
/** Exact evidence quote for q3 (second segment). */
export const Q3_EVIDENCE = 'next Friday afternoon';
/**
 * Whitespace-folded evidence quote for q4: the transcript has single spaces,
 * the quote carries a multi-space run and a newline. `findAnchorRange` must
 * map the match back onto the original transcript slice.
 */
export const Q4_EVIDENCE = 'held   next\nFriday afternoon in the school hall';
export const Q4_MARK_TEXT = 'held next Friday afternoon in the school hall';
/** Evidence quote for q5 that appears nowhere in the transcript. */
export const Q5_MISSING_EVIDENCE =
  'students should register for the singing competition by Tuesday';

function options(a: string, b: string, c: string, d: string): ListeningOption[] {
  return [
    { label: 'A', text: a },
    { label: 'B', text: b },
    { label: 'C', text: c },
    { label: 'D', text: d },
  ];
}

/** Segment 1: two detail questions with exact evidence quotes. */
export function makeSeg1(overrides: Partial<ListeningSegment> = {}): ListeningSegment {
  return {
    id: SEG1_ID,
    label: 'Text 1',
    startSec: 0,
    endSec: 12,
    calibrated: true,
    transcriptEn: SEG1_TRANSCRIPT,
    transcriptZh: SEG1_TRANSLATION,
    questions: [
      {
        id: 'q1',
        number: '1',
        stem: 'Where is Tom going this weekend?',
        options: options('The city library', 'The science museum', 'The school hall', 'The art festival'),
        answer: 'B',
        evidenceQuote: Q1_EVIDENCE,
        analysis: '汤姆说“I will go to the science museum instead.”，因此答案是科学博物馆。',
        knowledgeTag: 'listening_detail',
      },
      {
        id: 'q2',
        number: '2',
        stem: 'Who will Tom go with?',
        options: options('His brother', 'His teacher', 'His sister', 'His friend'),
        answer: 'C',
        evidenceQuote: 'with my sister',
        analysis: '原文提到 with my sister，因此选 C。',
        knowledgeTag: 'listening_detail',
      },
    ],
    ...overrides,
  };
}

/**
 * Segment 2: q3 = exact quote, q4 = whitespace-folded quote, q5 = quote that
 * is missing from the transcript (must leave the text unmarked).
 */
export function makeSeg2(overrides: Partial<ListeningSegment> = {}): ListeningSegment {
  return {
    id: SEG2_ID,
    label: 'Text 2',
    startSec: 20,
    endSec: 34,
    calibrated: true,
    transcriptEn: SEG2_TRANSCRIPT,
    transcriptZh: SEG2_TRANSLATION,
    questions: [
      {
        id: 'q3',
        number: '3',
        stem: 'When will the school art festival be held?',
        options: options(
          'Next Friday afternoon',
          'Next Friday morning',
          'Next Wednesday afternoon',
          'Next Monday morning',
        ),
        answer: 'A',
        evidenceQuote: Q3_EVIDENCE,
        analysis: '原文提到 next Friday afternoon，因此选 A。',
        knowledgeTag: 'listening_detail',
      },
      {
        id: 'q4',
        number: '4',
        stem: 'Where will the school art festival be held?',
        options: options('The school hall', 'The city library', 'The science museum', 'The school garden'),
        answer: 'A',
        evidenceQuote: Q4_EVIDENCE,
        analysis: '原文提到 in the school hall，因此选 A。',
        knowledgeTag: 'listening_detail',
      },
      {
        id: 'q5',
        number: '5',
        stem: 'What can students do before Wednesday?',
        options: options(
          'Sign up for the singing competition',
          'Visit the science museum',
          'Return library books',
          'Clean the school hall',
        ),
        answer: 'A',
        evidenceQuote: Q5_MISSING_EVIDENCE,
        analysis: '原文提到 before Wednesday 报名歌唱比赛，因此选 A。',
        knowledgeTag: 'listening_inference',
      },
    ],
    ...overrides,
  };
}

export function makeListeningBlock(
  overrides: Partial<ListeningSyncBlock> = {},
): ListeningSyncBlock {
  return {
    id: BLOCK_ID,
    type: 'listening_sync',
    title: '听力理解 Text 1',
    subtitle: '听下面两段材料，回答第 1–5 题。',
    structureNodes: [],
    keyExpressions: [],
    segments: [makeSeg1(), makeSeg2()],
    ...overrides,
  };
}

/** Both segments have no calibrated bounds and no `calibrated` flag. */
export function makeUncalibratedBlock(
  overrides: Partial<ListeningSyncBlock> = {},
): ListeningSyncBlock {
  return makeListeningBlock({
    segments: [
      makeSeg1({ startSec: undefined, endSec: undefined, calibrated: false }),
      makeSeg2({ startSec: undefined, endSec: undefined, calibrated: false }),
    ],
    ...overrides,
  });
}

/** One segment, two questions; q1 hides sentinel tokens in `answer` and `analysis`. */
export function makeZeroSpoilerBlock(): ListeningSyncBlock {
  return {
    id: 'block-listening-zero',
    type: 'listening_sync',
    title: '听力理解 零剧透',
    subtitle: '听下面一段材料，回答第 1–2 题。',
    structureNodes: [],
    keyExpressions: [],
    segments: [
      {
        id: 'zero-seg-1',
        label: 'Text 1',
        startSec: 0,
        endSec: 9,
        calibrated: true,
        transcriptEn:
          'The reading room opens at eight o clock every morning. Students must keep quiet and return books on time.',
        transcriptZh: '阅览室每天早上八点开门。学生必须保持安静并按时还书。',
        questions: [
          {
            id: 'zq1',
            number: '1',
            stem: 'When does the reading room open every morning?',
            options: options('At seven o clock', 'At eight o clock', 'At nine o clock', 'At ten o clock'),
            answer: ANSWER_LEAK_TOKEN,
            evidenceQuote: 'The reading room opens at eight o clock every morning.',
            analysis: ANALYSIS_LEAK_TOKEN,
            knowledgeTag: 'listening_detail',
          },
          {
            id: 'zq2',
            number: '2',
            stem: 'What must students do in the reading room?',
            options: options(
              'Keep quiet and return books on time',
              'Talk with friends loudly',
              'Bring food and drinks',
              'Leave books on the table',
            ),
            answer: 'A',
            evidenceQuote: 'Students must keep quiet and return books on time.',
            analysis: '原文提到 keep quiet and return books on time，因此选 A。',
            knowledgeTag: 'listening_detail',
          },
        ],
      },
    ],
  };
}

/**
 * q1 critical, q2 mastered, q3 warning, q4 mastered, q5 unrated → under
 * `onlyDifficult` exactly q1 and q3 stay visible (one per segment).
 */
export const difficultResults: QuestionResultsMap = {
  q1: { difficulty: 'critical' },
  q2: { difficulty: 'mastered' },
  q3: { difficulty: 'warning' },
  q4: { difficulty: 'mastered' },
};

export const idleSpotlight: SpotlightSnapshot = {
  activeIndex: -1,
  activeQuestionId: null,
  activeAnchorId: null,
  activeParagraphId: null,
  phase: 'idle',
  totalTargets: 5,
};

/**
 * Build a spotlight snapshot pointing at `questionId` in `phase`; the owning
 * segment becomes `activeParagraphId` (the contract produced by `steps.ts`).
 */
export function spotlightOn(
  block: ListeningSyncBlock,
  questionId: string,
  phase: StepPhase = 'question',
  overrides: Partial<SpotlightSnapshot> = {},
): SpotlightSnapshot {
  const active = findQuestionById(block, questionId);
  const totalTargets = block.segments.reduce((sum, segment) => sum + segment.questions.length, 0);
  return {
    activeIndex: 0,
    activeQuestionId: questionId,
    activeAnchorId: null,
    activeParagraphId: active?.segment.id ?? null,
    phase,
    totalTargets,
    ...overrides,
  };
}

/** Default `BlockTeachProps` for TeachView (teach mode, no filters, idle spotlight). */
export function teachProps(
  overrides: Partial<BlockTeachProps<'listening_sync'>> = {},
): BlockTeachProps<'listening_sync'> {
  return {
    block: makeListeningBlock(),
    mode: 'teach',
    showTranslation: false,
    onlyDifficult: false,
    questionResults: {},
    onRateQuestion: vi.fn<RateQuestionHandler>(),
    spotlight: idleSpotlight,
    onSpotlightJump: vi.fn<(questionId: string, phase?: StepPhase) => void>(),
    onUpdateBlock: vi.fn<(next: ListeningSyncBlock) => void>(),
    ...overrides,
  };
}
