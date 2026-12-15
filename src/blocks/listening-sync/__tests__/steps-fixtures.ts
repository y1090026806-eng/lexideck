import type { QuestionResultsMap } from '../../../core/registry/step-types';
import type { ListeningQuestion, ListeningSyncBlock } from '../types';

/**
 * Shared fixtures for the listening-sync core step tests.
 *
 * `listeningBlock` has three segments with five questions:
 * - seg-1: q-1 (critical), q-2 (warning)
 * - seg-2: q-3 (mastered), q-4 (unrated / absent from the results map)
 * - seg-3: q-5 (critical)
 *
 * `listeningResults` also carries a `q-ghost` entry with no matching question
 * so tests can prove stale results never create targets.
 */
function question(
  id: string,
  number: string,
  spec: { answer: string; evidenceQuote?: string; knowledgeTag?: ListeningQuestion['knowledgeTag'] },
): ListeningQuestion {
  return {
    id,
    number,
    stem: `What does the speaker say in question ${number}?`,
    options: [
      { label: 'A', text: `Option A for question ${number}` },
      { label: 'B', text: `Option B for question ${number}` },
      { label: 'C', text: `Option C for question ${number}` },
    ],
    answer: spec.answer,
    ...(spec.evidenceQuote === undefined ? {} : { evidenceQuote: spec.evidenceQuote }),
    knowledgeTag: spec.knowledgeTag ?? 'listening_detail',
    analysis: `Analysis for question ${number}.`,
  };
}

export const listeningBlock: ListeningSyncBlock = {
  id: 'block-listening-1',
  type: 'listening_sync',
  title: '听力 Section B',
  subtitle: '对话理解',
  structureNodes: [],
  keyExpressions: [],
  audioAssetId: 'asset-audio-1',
  segments: [
    {
      id: 'seg-1',
      label: 'Text 1',
      startSec: 0,
      endSec: 38.5,
      calibrated: true,
      transcriptEn: 'W: I will meet you at the library at five. M: The train leaves at half past seven.',
      transcriptZh: '女：我五点会在图书馆见你。男：火车七点半发车。',
      questions: [
        question('q-1', '1', { answer: 'A', evidenceQuote: 'I will meet you at the library at five.' }),
        question('q-2', '2', {
          answer: 'B',
          evidenceQuote: 'The train leaves at half past seven.',
          knowledgeTag: 'listening_inference',
        }),
      ],
    },
    {
      id: 'seg-2',
      label: 'Text 2',
      calibrated: false,
      transcriptEn: 'M: The museum opens at nine on weekdays and at ten at weekends.',
      questions: [
        question('q-3', '3', { answer: 'C' }),
        question('q-4', '4', { answer: 'A', evidenceQuote: 'It opens at ten at weekends.' }),
      ],
    },
    {
      id: 'seg-3',
      label: 'Text 3',
      startSec: 85,
      endSec: 120,
      calibrated: true,
      transcriptEn: 'W: Remember to bring your student card to get the discount.',
      transcriptZh: '女：记得带学生证来享受折扣。',
      questions: [
        question('q-5', '5', {
          answer: 'B',
          evidenceQuote: 'Remember to bring your student card to get the discount.',
        }),
      ],
    },
  ],
};

export const listeningResults: QuestionResultsMap = {
  'q-1': { difficulty: 'critical', accuracyRate: 35 },
  'q-2': { difficulty: 'warning', accuracyRate: 62 },
  'q-3': { difficulty: 'mastered', accuracyRate: 92 },
  // q-4 is intentionally unrated (no entry in the map).
  'q-5': { difficulty: 'critical', accuracyRate: 28 },
  'q-ghost': { difficulty: 'critical', accuracyRate: 0 },
};

/** Expected targets for `listeningBlock` with `onlyDifficult` off. */
export const allTargets = [
  { questionId: 'q-1', questionNumber: '1', paragraphId: 'seg-1' },
  { questionId: 'q-2', questionNumber: '2', paragraphId: 'seg-1' },
  { questionId: 'q-3', questionNumber: '3', paragraphId: 'seg-2' },
  { questionId: 'q-4', questionNumber: '4', paragraphId: 'seg-2' },
  { questionId: 'q-5', questionNumber: '5', paragraphId: 'seg-3' },
];

/** Expected targets for `listeningBlock` with `onlyDifficult` on. */
export const difficultTargets = [
  { questionId: 'q-1', questionNumber: '1', paragraphId: 'seg-1' },
  { questionId: 'q-2', questionNumber: '2', paragraphId: 'seg-1' },
  { questionId: 'q-5', questionNumber: '5', paragraphId: 'seg-3' },
];

export const allMasteredResults: QuestionResultsMap = {
  'q-1': { difficulty: 'mastered', accuracyRate: 100 },
  'q-2': { difficulty: 'mastered', accuracyRate: 95 },
  'q-3': { difficulty: 'mastered', accuracyRate: 92 },
  'q-4': { difficulty: 'mastered', accuracyRate: 90 },
  'q-5': { difficulty: 'mastered', accuracyRate: 88 },
};

export const emptySegmentsBlock: ListeningSyncBlock = {
  ...listeningBlock,
  id: 'block-listening-empty-segments',
  segments: [],
};

export const emptyQuestionsBlock: ListeningSyncBlock = {
  ...listeningBlock,
  id: 'block-listening-empty-questions',
  segments: listeningBlock.segments.map((segment, index) => ({
    ...segment,
    id: `empty-seg-${index + 1}`,
    questions: [],
  })),
};
