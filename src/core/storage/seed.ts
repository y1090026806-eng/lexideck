import { CURRENT_SCHEMA_VERSION } from '../schema/common';
import type { ClassProfile, IStorageAdapter, Material } from './adapter';

/** Key under which the first-run seed marker is stored in the meta store. */
export const SEED_MARKER_KEY = 'lexideck:seed-initialized';

/** Stable id of the seeded demo class (tests and UI can locate it directly). */
export const SEED_CLASS_ID = 'seed-class-001';

/** Stable id of the seeded mini reading exercise. */
export const SEED_MATERIAL_ID = 'seed-material-001';

/** Marker payload version; bump when the seeded content changes. */
const SEED_MARKER_VERSION = 1;

export interface SeedResult {
  /** `true` only when this call created the demo class and material. */
  seeded: boolean;
}

function createSeedClassProfile(now: number): ClassProfile {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: SEED_CLASS_ID,
    name: '高一(1)班',
    grade: '高一',
    createdAt: now,
  };
}

function createSeedMaterial(now: number): Material {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: SEED_MATERIAL_ID,
    title: '晨读十分钟：一个小习惯带来的改变',
    sourceType: 'custom',
    tags: ['晨读', '学习习惯', '阅读理解'],
    contextVocab: [
      {
        word: 'confident',
        lemma: 'confident',
        phonetic: '/ˈkɒnfɪdənt/',
        pos: 'adj.',
        contextMeaning: '自信的；有把握的',
        baseMeaning: '自信的',
        isFamiliarWordNewMeaning: false,
        note: 'feel confident when doing sth. 做某事时感到自信',
      },
      {
        word: 'noticed',
        lemma: 'notice',
        phonetic: '/ˈnəʊtɪs/',
        pos: 'v.',
        contextMeaning: '注意到；察觉到',
        baseMeaning: '注意；通知',
        isFamiliarWordNewMeaning: false,
        note: 'notice sb./sth.；notice that + 从句',
      },
      {
        word: 'session',
        lemma: 'session',
        phonetic: '/ˈseʃn/',
        pos: 'n.',
        contextMeaning: '（一段时间的）朗读活动',
        baseMeaning: '会议；学期；一段时间',
        isFamiliarWordNewMeaning: false,
        note: 'a short reading session 一次短时朗读活动',
      },
    ],
    blocks: [
      {
        id: 'seed-block-1',
        title: '阅读理解 · 晨读十分钟',
        subtitle: 'A Small Habit, A Big Change',
        type: 'reading_mcq',
        structureNodes: [
          {
            label: '引出习惯',
            summary: '林梅每天课前朗读英语新闻，并谈到这个习惯带来的变化。',
            quote: 'Every morning before class, Lin Mei spends ten minutes reading English news aloud.',
          },
          {
            label: '影响他人',
            summary: '陈老师注意到变化后邀请她分享方法，同学们也加入晨读。',
          },
        ],
        keyExpressions: [
          { en: 'make sb. more confident', zh: '使某人更加自信', usage: 'make + 宾语 + 形容词' },
          { en: 'invite sb. to do sth.', zh: '邀请某人做某事' },
        ],
        paragraphs: [
          {
            id: 'seed-p1',
            en: 'Every morning before class, Lin Mei spends ten minutes reading English news aloud. She says the habit has made her more confident when she speaks in front of others.',
            zh: '每天早上上课前，林梅都会花十分钟大声朗读英语新闻。她说，这个习惯让她在众人面前说英语时更加自信。',
            anchors: [
              {
                id: 'seed-anchor-1',
                quote: 'She says the habit has made her more confident when she speaks in front of others.',
                questionId: 'seed-q1',
              },
            ],
          },
          {
            id: 'seed-p2',
            en: 'Her teacher, Mr. Chen, noticed the change and invited her to share the method with the class. Since then, several classmates have joined her for a short reading session before the first lesson.',
            zh: '她的老师陈老师注意到了这一变化，便邀请她向全班分享这个方法。从那以后，几位同学也加入了她的晨读小组，在第一节课前一起朗读。',
            anchors: [
              {
                id: 'seed-anchor-2',
                quote: 'Her teacher, Mr. Chen, noticed the change and invited her to share the method with the class.',
                questionId: 'seed-q2',
              },
            ],
          },
        ],
        questions: [
          {
            id: 'seed-q1',
            number: '1',
            stem: 'What does Lin Mei say about her morning reading habit?',
            options: [
              { label: 'A', text: 'It helps her finish her homework faster.' },
              { label: 'B', text: 'It makes her more confident in front of others.' },
              { label: 'C', text: 'It teaches her new grammar rules.' },
              { label: 'D', text: 'It prepares her for the morning news report.' },
            ],
            answer: 'B',
            evidenceAnchorId: 'seed-anchor-1',
            knowledgeTag: 'reading_detail',
            analysis: {
              whyCorrect:
                'The second sentence says the habit has made her more confident when she speaks in front of others, which matches option B.',
              distractors: [
                { label: 'A', reason: 'The passage never mentions homework.' },
                { label: 'C', reason: 'The passage is about confidence, not grammar rules.' },
                { label: 'D', reason: 'She reads news aloud, but she does not report it.' },
              ],
              takeaway: '定位人物自述中的感受与结果，如 "has made her more confident"。',
            },
          },
          {
            id: 'seed-q2',
            number: '2',
            stem: 'What did Mr. Chen do after noticing the change in Lin Mei?',
            options: [
              { label: 'A', text: 'He asked her to read the news in class.' },
              { label: 'B', text: 'He gave the class more homework.' },
              { label: 'C', text: 'He invited her to share her method with the class.' },
              { label: 'D', text: 'He started a reading club in the school garden.' },
            ],
            answer: 'C',
            evidenceAnchorId: 'seed-anchor-2',
            knowledgeTag: 'reading_detail',
            analysis: {
              whyCorrect:
                'The first sentence of paragraph 2 says Mr. Chen noticed the change and invited her to share the method with the class.',
              distractors: [
                {
                  label: 'A',
                  reason: 'She reads the news before class; Mr. Chen did not ask her to read it in class.',
                },
                { label: 'B', reason: 'The passage does not mention homework.' },
                {
                  label: 'D',
                  reason: 'The reading session happens before the first lesson, not in the school garden.',
                },
              ],
              takeaway: '细节题先定位人物动作，再核对选项中的动词短语。',
            },
          },
        ],
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

async function writeSeedMarker(adapter: IStorageAdapter): Promise<void> {
  if (adapter.setMeta === undefined) {
    return;
  }
  await adapter.setMeta(SEED_MARKER_KEY, {
    version: SEED_MARKER_VERSION,
    seededAt: Date.now(),
  });
}

/**
 * Seeds the first-run demo data.
 *
 * Idempotent and anti-zombie:
 * - A truthy `SEED_MARKER_KEY` meta entry means "already handled" -> no writes.
 * - Otherwise, if any class or material already exists, only the marker is
 *   written (when the adapter supports meta) and nothing else changes.
 * - Only a completely empty database receives the demo class and material.
 *
 * Works with adapters that have no meta capability: the count fallback still
 * prevents re-seeding after the sample material alone is deleted.
 */
export async function seedInitialData(adapter: IStorageAdapter): Promise<SeedResult> {
  const marker = await adapter.getMeta?.(SEED_MARKER_KEY);
  if (marker) {
    return { seeded: false };
  }

  const [classes, materials] = await Promise.all([
    adapter.listClasses(),
    adapter.listMaterials(),
  ]);
  if (classes.length > 0 || materials.length > 0) {
    await writeSeedMarker(adapter);
    return { seeded: false };
  }

  const now = Date.now();
  await adapter.saveClass(createSeedClassProfile(now));
  await adapter.saveMaterial(createSeedMaterial(now));
  await writeSeedMarker(adapter);
  return { seeded: true };
}

/** Alias for callers that look for an explicit "seed the database" name. */
export const seedDatabase = seedInitialData;

/** Alias for callers that want an explicit idempotent "if needed" name. */
export const seedIfNeeded = seedInitialData;
