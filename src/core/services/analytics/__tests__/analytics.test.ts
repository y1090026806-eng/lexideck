import { describe, expect, it } from 'vitest';
import {
  BlockSchema,
  CURRENT_SCHEMA_VERSION,
  MaterialSchema,
} from '../../../schema';
import type { KnowledgeTag, Material, MemoryEvent } from '../../../schema';
import {
  UNKNOWN_MATERIAL_TITLE,
  aggregateKnowledgeStats,
  aggregateSavedSentences,
  aggregateVocabPainPoints,
  buildMemoryAnalytics,
} from '../memory-engine';
import { findMemoryCallbacks } from '../callback';

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const CLASS_ID = 'class-analytics';

type WordLookupEvent = Extract<MemoryEvent, { type: 'WORD_LOOKUP' }>;
type QuestionResultEvent = Extract<MemoryEvent, { type: 'QUESTION_RESULT' }>;
type SavedSentenceEvent = Extract<MemoryEvent, { type: 'SAVED_SENTENCE' }>;

interface MaterialOptions {
  paragraphs?: string[];
  vocab?: Array<{ word: string; lemma: string; contextMeaning?: string }>;
  tags?: KnowledgeTag[];
  listening?: string[];
}

function makeMaterial(id: string, title: string, options: MaterialOptions = {}): Material {
  const paragraphs = options.paragraphs ?? ['A small habit can change a day.'];
  const tags = options.tags ?? ['reading_detail'];
  const blocks = [
    BlockSchema.parse({
      id: `${id}-reading`,
      title: '阅读理解',
      type: 'reading_mcq',
      paragraphs: paragraphs.map((en, index) => ({ id: `${id}-p${index}`, en })),
      questions: tags.map((knowledgeTag, index) => ({
        id: `${id}-q${index}`,
        number: `${index + 1}`,
        stem: 'What is the passage mainly about?',
        options: [
          { label: 'A', text: 'A small habit.' },
          { label: 'B', text: 'A long journey.' },
        ],
        answer: 'A',
        knowledgeTag,
        analysis: { whyCorrect: 'The passage focuses on a small habit.' },
      })),
    }),
  ];
  if (options.listening !== undefined) {
    blocks.push(
      BlockSchema.parse({
        id: `${id}-listening`,
        title: '听力',
        type: 'listening_sync',
        audioAssetId: `${id}-audio`,
        segments: options.listening.map((transcriptEn, index) => ({
          id: `${id}-s${index}`,
          label: `S${index + 1}`,
          startSec: 0,
          endSec: 2,
          transcriptEn,
          questions: [
            {
              id: `${id}-lq${index}`,
              number: `${index + 1}`,
              stem: 'What did they discuss?',
              options: [
                { label: 'A', text: 'A project.' },
                { label: 'B', text: 'A holiday.' },
              ],
              answer: 'A',
              knowledgeTag: 'listening_detail',
              analysis: 'The transcript mentions a project.',
            },
          ],
        })),
      }),
    );
  }
  return MaterialSchema.parse({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id,
    title,
    sourceType: 'exam',
    tags: [],
    contextVocab: (options.vocab ?? []).map((item) => ({
      word: item.word,
      lemma: item.lemma,
      contextMeaning: item.contextMeaning ?? '语境义',
    })),
    blocks,
    createdAt: NOW - 40 * DAY,
    updatedAt: NOW - 40 * DAY,
  });
}

function wordEvent(
  id: string,
  lemma: string,
  createdAt: number,
  overrides: Partial<WordLookupEvent> = {},
): WordLookupEvent {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id,
    type: 'WORD_LOOKUP',
    classId: CLASS_ID,
    materialId: 'mat-old',
    blockId: 'old-b1',
    word: lemma,
    lemma,
    contextMeaning: '语境义',
    sentence: `We met ${lemma} yesterday.`,
    flaggedAsTricky: false,
    createdAt,
    ...overrides,
  };
}

function resultEvent(
  id: string,
  knowledgeTag: KnowledgeTag,
  difficulty: QuestionResultEvent['difficulty'],
  updatedAt: number,
  accuracyRate?: number,
): QuestionResultEvent {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id,
    type: 'QUESTION_RESULT',
    classId: CLASS_ID,
    materialId: 'mat-old',
    blockId: 'old-b1',
    questionId: `q-${id}`,
    questionNumber: '1',
    knowledgeTag,
    difficulty,
    ...(accuracyRate === undefined ? {} : { accuracyRate }),
    updatedAt,
  };
}

function sentenceEvent(
  id: string,
  materialId: string,
  createdAt: number,
  sentence: string,
): SavedSentenceEvent {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id,
    type: 'SAVED_SENTENCE',
    classId: CLASS_ID,
    materialId,
    sentence,
    themeTags: [],
    createdAt,
  };
}

describe('memory analytics', () => {
  it('aggregates vocab lookups by lemma, dedupes history, keeps latest meaning and ranks starred first', () => {
    const materials = [
      makeMaterial('mat-old', '旧卷：城市观鸟'),
      makeMaterial('mat-new', '新卷：湿地保护'),
    ];
    const events = [
      wordEvent('w1', 'observe', NOW - 5 * DAY, {
        materialId: 'mat-old',
        blockId: 'b1',
        sentence: 'Birds observe the sky.',
        contextMeaning: '观察',
      }),
      wordEvent('w2', 'observe', NOW - 3 * DAY, {
        materialId: 'mat-old',
        blockId: 'b1',
        sentence: 'Birds observe the sky.',
        contextMeaning: '观察',
        word: 'observes',
      }),
      wordEvent('w3', 'observe', NOW - 1 * DAY, {
        materialId: 'mat-new',
        blockId: 'b2',
        word: 'observed',
        sentence: 'They observed the moon.',
        contextMeaning: '注意到',
        flaggedAsTricky: true,
      }),
      wordEvent('p1', 'protect', NOW - 2 * DAY),
      wordEvent('p2', 'protect', NOW - 4 * DAY),
      wordEvent('p3', 'protect', NOW - 6 * DAY),
      wordEvent('p4', 'protect', NOW - 8 * DAY),
    ];

    const points = aggregateVocabPainPoints(events, materials);

    expect(points.map((point) => point.lemma)).toEqual(['observe', 'protect']);
    const observe = points[0];
    expect(observe).toBeDefined();
    if (observe === undefined) return;
    expect(observe.totalClicks).toBe(3);
    expect(observe.flaggedAsTricky).toBe(true);
    expect(observe.word).toBe('observed');
    expect(observe.latestContextMeaning).toBe('注意到');
    expect(observe.history).toHaveLength(2);
    expect(observe.history.map((item) => item.materialTitle)).toEqual([
      '新卷：湿地保护',
      '旧卷：城市观鸟',
    ]);
    expect(points[1]?.totalClicks).toBe(4);
    expect(points[1]?.flaggedAsTricky).toBe(false);
  });

  it('filters events by the requested time window with an injectable now', () => {
    const events = [
      wordEvent('old', 'ancient', NOW - 10 * DAY),
      wordEvent('recent', 'recent', NOW - 2 * DAY),
    ];

    const week = buildMemoryAnalytics({ events, materials: [], range: '7d', now: NOW });
    expect(week.vocabPainPoints.map((point) => point.lemma)).toEqual(['recent']);

    const month = buildMemoryAnalytics({ events, materials: [], range: '30d', now: NOW });
    expect(month.vocabPainPoints.map((point) => point.lemma).sort()).toEqual([
      'ancient',
      'recent',
    ]);

    const all = buildMemoryAnalytics({ events, materials: [], range: 'all', now: NOW });
    expect(all.vocabPainPoints).toHaveLength(2);
  });

  it('computes knowledge risk counts, optional average accuracy and risk ordering', () => {
    const events = [
      resultEvent('d1', 'reading_detail', 'critical', NOW - DAY, 40),
      resultEvent('d2', 'reading_detail', 'warning', NOW - DAY, 60),
      resultEvent('d3', 'reading_detail', 'mastered', NOW - DAY, 80),
      resultEvent('v1', 'vocab_context', 'critical', NOW - DAY),
      resultEvent('i1', 'reading_inference', 'warning', NOW - DAY, 70),
      resultEvent('i2', 'reading_inference', 'mastered', NOW - DAY, 90),
      resultEvent('g1', 'grammar_tense', 'mastered', NOW - DAY, 100),
    ];

    const stats = aggregateKnowledgeStats(events);

    expect(stats.map((stat) => stat.knowledgeTag)).toEqual([
      'vocab_context',
      'reading_detail',
      'reading_inference',
      'grammar_tense',
    ]);
    expect(stats[0]?.riskScore).toBe(2);
    expect(stats[0]?.averageAccuracyRate).toBeUndefined();
    expect(stats[1]).toMatchObject({
      total: 3,
      critical: 1,
      warning: 1,
      mastered: 1,
      averageAccuracyRate: 60,
      riskScore: 1,
    });
    expect(stats[2]?.riskScore).toBe(0.5);
    expect(stats[3]?.riskScore).toBe(0);
  });

  it('collects saved sentences with material titles and newest-first ordering', () => {
    const materials = [
      makeMaterial('mat-old', '旧卷：语法'),
      makeMaterial('mat-new', '新卷：写作'),
    ];
    const events = [
      sentenceEvent('s1', 'mat-old', NOW - 3 * DAY, 'Not until then did he smile.'),
      sentenceEvent('s2', 'mat-new', NOW - 1 * DAY, 'Only in this way can we improve.'),
      sentenceEvent('s3', 'mat-deleted', NOW - 2 * DAY, 'What matters is the attempt.'),
    ];

    const items = aggregateSavedSentences(events, materials);

    expect(items.map((item) => item.id)).toEqual(['s2', 's3', 's1']);
    expect(items[0]?.materialTitle).toBe('新卷：写作');
    expect(items[1]?.materialTitle).toBe(UNKNOWN_MATERIAL_TITLE);
    expect(items[2]?.materialTitle).toBe('旧卷：语法');
  });

  it('scans current material text for cross-material callbacks and excludes self events', () => {
    const current = makeMaterial('mat-current', '新卷：观鸟', {
      paragraphs: ['We observed the birds.', 'They protect the forest.'],
      vocab: [{ word: 'solitary', lemma: 'solitary', contextMeaning: '独自的' }],
      tags: ['reading_detail', 'reading_inference', 'reading_main_idea', 'reading_vocab'],
      listening: ['The students discussed the project.'],
    });
    const history = makeMaterial('mat-history', '历史卷：候鸟');
    const materials = [current, history];
    const events: MemoryEvent[] = [
      wordEvent('h1', 'observe', NOW - 9 * DAY, {
        materialId: 'mat-history',
        sentence: 'Scientists observe the flyway.',
        contextMeaning: '观察',
      }),
      wordEvent('h2', 'observe', NOW - 8 * DAY, {
        materialId: 'mat-history',
        sentence: 'They observe the flock.',
        contextMeaning: '观察',
      }),
      wordEvent('h3', 'protect', NOW - 7 * DAY, {
        materialId: 'mat-history',
        flaggedAsTricky: true,
        sentence: 'Volunteers protect the wetland.',
      }),
      wordEvent('h4', 'project', NOW - 6 * DAY, {
        materialId: 'mat-history',
        flaggedAsTricky: true,
        sentence: 'The project started last year.',
      }),
      wordEvent('ignored', 'discuss', NOW - 5 * DAY, { materialId: 'mat-history' }),
      wordEvent('self-observe-1', 'observe', NOW - 4 * DAY, { materialId: 'mat-current' }),
      wordEvent('self-observe-2', 'observe', NOW - 4 * DAY, { materialId: 'mat-current' }),
      wordEvent('self-observe-3', 'observe', NOW - 4 * DAY, { materialId: 'mat-current' }),
      wordEvent('self-solitary-1', 'solitary', NOW - 3 * DAY, {
        materialId: 'mat-current',
      }),
      wordEvent('self-solitary-2', 'solitary', NOW - 3 * DAY, {
        materialId: 'mat-current',
      }),
      resultEvent('r1', 'reading_detail', 'critical', NOW - 2 * DAY),
      resultEvent('r2', 'reading_detail', 'critical', NOW - 2 * DAY),
      resultEvent('r3', 'reading_inference', 'critical', NOW - 2 * DAY),
      resultEvent('r4', 'reading_inference', 'warning', NOW - 2 * DAY),
      resultEvent('r5', 'reading_main_idea', 'warning', NOW - 2 * DAY),
      resultEvent('r6', 'reading_vocab', 'warning', NOW - 2 * DAY),
      resultEvent('r7', 'grammar_tense', 'critical', NOW - 2 * DAY),
    ];

    const result = findMemoryCallbacks({ material: current, materials, events });

    expect(result.items.map((item) => item.lemma).sort()).toEqual([
      'observe',
      'project',
      'protect',
    ]);
    const observe = result.items.find((item) => item.lemma === 'observe');
    expect(observe?.totalCount).toBe(2);
    expect(observe?.sources.every((source) => source.materialId === 'mat-history')).toBe(
      true,
    );
    expect(observe?.sources[0]?.materialTitle).toBe('历史卷：候鸟');
    expect(result.items.find((item) => item.lemma === 'protect')?.flaggedAsTricky).toBe(
      true,
    );
    expect(result.items.find((item) => item.lemma === 'project')).toBeDefined();
    expect(result.items.some((item) => item.lemma === 'solitary')).toBe(false);
    expect(result.items.some((item) => item.lemma === 'discuss')).toBe(false);
    expect(result.weakKnowledge.map((stat) => stat.knowledgeTag)).toEqual([
      'reading_detail',
      'reading_inference',
      'reading_main_idea',
    ]);
  });
});
