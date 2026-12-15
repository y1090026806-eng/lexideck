import type { BlockEditProps, BlockPrintProps } from '../../../core/registry/block-plugin';
import type { QuestionResultsMap } from '../../../core/registry/step-types';
import type { ListeningQuestion, ListeningSegment, ListeningSyncBlock } from '../types';

/**
 * Shared fixtures for the listening-sync edit / print tests.
 *
 * The block has two segments and four questions:
 * - `seg-1` (`Text 1`): calibrated `0–75s`; `q-1` (A) and `q-2` (B).
 * - `seg-2` (`Text 2`): uncalibrated; `q-3` (B) and `q-4` (D, no evidenceQuote).
 *
 * Answer/evidence/analysis payloads carry unique `*_SENTINEL_*` markers so a
 * student handout can be checked for leaks with plain `textContent` scans.
 * `q-4` deliberately has no `questionResults` entry (unrated).
 */
export const listeningBlock: ListeningSyncBlock = {
  id: 'listening-block-1',
  type: 'listening_sync',
  title: '听力精讲：校园广播',
  subtitle: 'Campus Radio',
  structureNodes: [],
  keyExpressions: [],
  segments: [
    {
      id: 'seg-1',
      label: 'Text 1',
      calibrated: true,
      startSec: 0,
      endSec: 75,
      transcriptEn:
        'Good morning, students. The school library will open a new reading corner next Monday. Students can borrow two books at a time.',
      transcriptZh: '同学们早上好。学校图书馆将于下周一开放新的阅读角。学生每次可以借两本书。',
      questions: [
        {
          id: 'q-1',
          number: '1',
          stem: 'When will the reading corner open?',
          options: [
            { label: 'A', text: 'Next Monday.' },
            { label: 'B', text: 'Next Friday.' },
            { label: 'C', text: 'This Monday.' },
            { label: 'D', text: 'Next month.' },
          ],
          answer: 'A',
          evidenceQuote: 'The school library will open a new reading corner next Monday.',
          knowledgeTag: 'listening_detail',
          analysis: 'ANALYSIS_SENTINEL_Q1：原文明确提到 next Monday。',
        },
        {
          id: 'q-2',
          number: '2',
          stem: 'How many books can students borrow at a time?',
          options: [
            { label: 'A', text: 'One.' },
            { label: 'B', text: 'Two.' },
            { label: 'C', text: 'Three.' },
            { label: 'D', text: 'Four.' },
          ],
          answer: 'B',
          evidenceQuote: 'Students can borrow two books at a time.',
          knowledgeTag: 'listening_detail',
          analysis: 'ANALYSIS_SENTINEL_Q2：原文明确提到 two books。',
        },
      ],
    },
    {
      id: 'seg-2',
      label: 'Text 2',
      calibrated: false,
      transcriptEn:
        'Next, the teacher asks everyone to bring a notebook to the reading corner and choose a book before Friday. The corner opens at eight every morning.',
      transcriptZh:
        '接着，老师要求大家带笔记本去阅读角，并在周五前选好一本书。阅读角每天早上八点开放。',
      questions: [
        {
          id: 'q-3',
          number: '3',
          stem: 'What should students bring to the reading corner?',
          options: [
            { label: 'A', text: 'A dictionary.' },
            { label: 'B', text: 'A notebook.' },
            { label: 'C', text: 'A library card.' },
            { label: 'D', text: 'A pencil box.' },
          ],
          answer: 'B',
          evidenceQuote: 'bring a notebook to the reading corner',
          knowledgeTag: 'listening_detail',
          analysis: 'ANALYSIS_SENTINEL_Q3：原文明确提到 bring a notebook。',
        },
        {
          id: 'q-4',
          number: '4',
          stem: "What is the speaker's purpose?",
          options: [
            { label: 'A', text: 'To invite students to a party.' },
            { label: 'B', text: 'To explain a new rule.' },
            { label: 'C', text: 'To complain about the library.' },
            { label: 'D', text: 'To introduce a reading corner.' },
          ],
          answer: 'D',
          knowledgeTag: 'listening_inference',
          analysis: 'ANALYSIS_SENTINEL_Q4：全段都在介绍阅读角。',
        },
      ],
    },
  ],
};

/** q-1 critical, q-2 warning, q-3 mastered, q-4 intentionally unrated. */
export const questionResults: QuestionResultsMap = {
  'q-1': { difficulty: 'critical', accuracyRate: 0.3 },
  'q-2': { difficulty: 'warning', accuracyRate: 0.55 },
  'q-3': { difficulty: 'mastered', accuracyRate: 0.9 },
};

/** Every question mastered → `onlyDifficult` hides them all. */
export const allMasteredResults: QuestionResultsMap = {
  'q-1': { difficulty: 'mastered' },
  'q-2': { difficulty: 'mastered' },
  'q-3': { difficulty: 'mastered' },
  'q-4': { difficulty: 'mastered' },
};

export function blockWith(overrides: Partial<ListeningSyncBlock>): ListeningSyncBlock {
  return { ...listeningBlock, ...overrides };
}

/** A block with no segments at all (fresh block before any input). */
export function blockWithoutSegments(): ListeningSyncBlock {
  return blockWith({ segments: [] });
}

/** A block whose segments exist but carry no questions. */
export function blockWithoutQuestions(): ListeningSyncBlock {
  return blockWith({
    segments: listeningBlock.segments.map((segment) => ({ ...segment, questions: [] })),
  });
}

export function editProps(
  overrides: Partial<BlockEditProps<'listening_sync'>> = {},
): BlockEditProps<'listening_sync'> {
  return { block: listeningBlock, onChange: () => undefined, ...overrides };
}

export function printProps(
  overrides: Partial<BlockPrintProps<'listening_sync'>> = {},
): BlockPrintProps<'listening_sync'> {
  return {
    block: listeningBlock,
    onlyDifficult: false,
    questionResults: {},
    includeAnswers: false,
    ...overrides,
  };
}

/** Locate a segment in `block` by id (test helper; throws when absent). */
export function findSegment(block: ListeningSyncBlock, segmentId: string): ListeningSegment {
  const segment = block.segments.find((item) => item.id === segmentId);
  if (segment === undefined) throw new Error(`fixture segment not found: ${segmentId}`);
  return segment;
}

/** Locate a segment by position (test helper; throws when absent). */
export function segmentAt(block: ListeningSyncBlock, index: number): ListeningSegment {
  const segment = block.segments[index];
  if (segment === undefined) throw new Error(`fixture segment index out of range: ${index}`);
  return segment;
}

/** Locate a question in `block` by id (test helper; throws when absent). */
export function findQuestion(block: ListeningSyncBlock, questionId: string): ListeningQuestion {
  for (const segment of block.segments) {
    const question = segment.questions.find((item) => item.id === questionId);
    if (question !== undefined) return question;
  }
  throw new Error(`fixture question not found: ${questionId}`);
}

/** Recursively freeze a value so any in-place mutation throws in strict mode. */
export function deepFreeze<T>(value: T): T {
  if (typeof value !== 'object' || value === null) return value;
  const record = value as unknown as Record<string, unknown>;
  if (!Object.isFrozen(record)) {
    Object.freeze(record);
    for (const child of Object.values(record)) deepFreeze(child);
  }
  return value;
}
