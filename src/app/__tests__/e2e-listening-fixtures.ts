/**
 * Data fixtures for the Task 07 listening full-app E2E specs.
 *
 * Pure data only (schemas + real-Dexie seeds); DOM/audio helpers live in
 * `e2e-listening-harness.ts`. Nothing here mocks storage, parsing or routing.
 */
import { CURRENT_SCHEMA_VERSION } from '../../core/schema/common';
import { MaterialSchema, type Material } from '../../core/schema/material';
import type { QuestionResultEvent } from '../../core/storage/adapter';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';

export const LISTENING_CLASS_ID = 'e2e-listening-class';
export const LISTENING_CLASS_NAME = '高二(4)班';
export const LISTENING_MATERIAL_ID = 'e2e-listening-material';
export const LISTENING_BLOCK_ID = 'listen-1';
export const SEEDED_ASSET_ID = 'asset-listening-seeded';
export const SEEDED_AUDIO_FILE = 'campus-radio.mp3';
export const IMPORT_MATERIAL_ID = 'e2e-listening-import';
export const IMPORT_BLOCK_ID = 'listen-import';

const SEG_1_EN =
  'Welcome to our school radio. Today we talk about the reading club. ' +
  'Next week a writer will visit the club. The club meets twice a week, on Tuesday and Thursday.';
const SEG_2_EN =
  'The library will open a new reading room next month. Students can borrow three books at a time.';

export interface ListeningMaterialOverrides {
  /** Override the first segment's bounds/calibration state (e.g. to start uncalibrated). */
  seg1?: { startSec: number; endSec: number; calibrated: boolean };
}

/** Seeded listening material: two calibrated segments with 5 questions + evidence quotes. */
export function listeningMaterial(overrides: ListeningMaterialOverrides = {}): Material {
  const seg1 = overrides.seg1 ?? { startSec: 0, endSec: 12, calibrated: true };
  return MaterialSchema.parse({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: LISTENING_MATERIAL_ID,
    title: '校园广播听力',
    sourceType: 'exam',
    tags: ['听力'],
    contextVocab: [],
    blocks: [
      {
        id: LISTENING_BLOCK_ID,
        type: 'listening_sync',
        title: '校园广播听力',
        subtitle: '听两段广播，完成 5 道小题',
        audioAssetId: SEEDED_ASSET_ID,
        segments: [
          {
            id: 'seg-1',
            label: 'Text 1',
            startSec: seg1.startSec,
            endSec: seg1.endSec,
            calibrated: seg1.calibrated,
            transcriptEn: SEG_1_EN,
            transcriptZh: '欢迎收听校园广播。今天我们聊聊阅读社团。下周一位作家将来访社团。',
            questions: [
              {
                id: 'q1',
                number: '1',
                stem: 'What is the radio programme mainly about?',
                options: [
                  { label: 'A', text: 'A reading club.' },
                  { label: 'B', text: 'A sports meet.' },
                  { label: 'C', text: 'A music festival.' },
                ],
                answer: 'A',
                evidenceQuote: 'Today we talk about the reading club.',
                knowledgeTag: 'listening_detail',
                analysis: '第一段开头直接点明主题。',
              },
              {
                id: 'q2',
                number: '2',
                stem: 'Who will visit the club next week?',
                options: [
                  { label: 'A', text: 'A writer.' },
                  { label: 'B', text: 'A singer.' },
                  { label: 'C', text: 'A coach.' },
                ],
                answer: 'A',
                evidenceQuote: 'Next week a writer will visit the club.',
                knowledgeTag: 'listening_detail',
                analysis: '“a writer will visit”给出答案。',
              },
              {
                id: 'q3',
                number: '3',
                stem: 'How often does the club meet?',
                options: [
                  { label: 'A', text: 'Once a week.' },
                  { label: 'B', text: 'Twice a week.' },
                  { label: 'C', text: 'Every day.' },
                ],
                answer: 'B',
                evidenceQuote: 'The club meets twice a week, on Tuesday and Thursday.',
                knowledgeTag: 'listening_detail',
                analysis: 'twice a week 即每周两次。',
              },
            ],
          },
          {
            id: 'seg-2',
            label: 'Text 2',
            startSec: 20,
            endSec: 34,
            calibrated: true,
            transcriptEn: SEG_2_EN,
            transcriptZh: '图书馆下个月将开放一间新的阅览室。学生一次可以借三本书。',
            questions: [
              {
                id: 'q4',
                number: '4',
                stem: 'When will the new reading room open?',
                options: [
                  { label: 'A', text: 'Next month.' },
                  { label: 'B', text: 'Next week.' },
                  { label: 'C', text: 'Next year.' },
                ],
                answer: 'A',
                evidenceQuote: 'The library will open a new reading room next month.',
                knowledgeTag: 'listening_detail',
                analysis: 'next month 对应选项 A。',
              },
              {
                id: 'q5',
                number: '5',
                stem: 'How many books can students borrow at a time?',
                options: [
                  { label: 'A', text: 'Two.' },
                  { label: 'B', text: 'Three.' },
                  { label: 'C', text: 'Four.' },
                ],
                answer: 'B',
                evidenceQuote: 'Students can borrow three books at a time.',
                knowledgeTag: 'listening_detail',
                analysis: 'three books 即三本。',
              },
            ],
          },
        ],
      },
    ],
    createdAt: 1,
    updatedAt: 1,
  });
}

/**
 * Pasted AI JSON for the import flow: 2 segments / 4 questions, deliberately
 * omitting segment 1's id and the ids of questions 1 and 3 (numeric numbers,
 * bare string options) so the tolerant normalization path is exercised.
 */
export function listeningImportJson(): string {
  const payload = {
    id: IMPORT_MATERIAL_ID,
    title: '校园广播听力（导入）',
    sourceType: 'exam',
    tags: ['听力'],
    contextVocab: [],
    blocks: [
      {
        id: IMPORT_BLOCK_ID,
        type: 'listening_sync',
        title: '校园广播听力',
        subtitle: '听两段广播，完成 4 道小题',
        segments: [
          {
            label: 'Text 1',
            transcriptEn: SEG_1_EN,
            transcriptZh: '欢迎收听校园广播。今天我们聊聊阅读社团。',
            questions: [
              {
                number: 1,
                stem: 'What is the radio programme mainly about?',
                options: ['A reading club.', 'A sports meet.', 'A music festival.'],
                answer: 'A',
                evidenceQuote: 'Today we talk about the reading club.',
                knowledgeTag: 'listening_detail',
                analysis: '开头点明主题。',
              },
              {
                id: 'q2',
                number: 2,
                stem: 'How often does the club meet?',
                options: ['Once a week.', 'Twice a week.', 'Every day.'],
                answer: 'B',
                evidenceQuote: 'The club meets twice a week, on Tuesday and Thursday.',
                knowledgeTag: 'listening_detail',
                analysis: 'twice a week 即每周两次。',
              },
            ],
          },
          {
            id: 'seg-2',
            label: 'Text 2',
            transcriptEn: SEG_2_EN,
            transcriptZh: '图书馆下个月将开放一间新的阅览室。',
            questions: [
              {
                number: 3,
                stem: 'When will the new reading room open?',
                options: ['Next month.', 'Next week.', 'Next year.'],
                answer: 'A',
                evidenceQuote: 'The library will open a new reading room next month.',
                knowledgeTag: 'listening_detail',
                analysis: 'next month 对应选项 A。',
              },
              {
                id: 'q4',
                number: 4,
                stem: 'How many books can students borrow at a time?',
                options: ['Two.', 'Three.', 'Four.'],
                answer: 'B',
                evidenceQuote: 'Students can borrow three books at a time.',
                knowledgeTag: 'listening_detail',
                analysis: 'three books 即三本。',
              },
            ],
          },
        ],
      },
    ],
  };
  return '```json\n' + JSON.stringify(payload, null, 2) + '\n```';
}

/** Real QUESTION_RESULT event for the seeded class/material/block. */
export function listeningResult(
  questionId: string,
  questionNumber: string,
  difficulty: 'critical' | 'warning',
): QuestionResultEvent {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: `qr-${LISTENING_CLASS_ID}-${LISTENING_MATERIAL_ID}-${LISTENING_BLOCK_ID}-${questionId}`,
    type: 'QUESTION_RESULT',
    classId: LISTENING_CLASS_ID,
    materialId: LISTENING_MATERIAL_ID,
    blockId: LISTENING_BLOCK_ID,
    questionId,
    questionNumber,
    knowledgeTag: 'listening_detail',
    difficulty,
    updatedAt: 1,
  };
}

/** Persist the one real class the listening specs use. */
export async function seedListeningClass(adapter: DexieStorageAdapter): Promise<void> {
  await adapter.saveClass({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: LISTENING_CLASS_ID,
    name: LISTENING_CLASS_NAME,
    grade: '高二',
    createdAt: 1,
  });
}
