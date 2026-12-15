import { describe, expect, it } from 'vitest';
import type { ZodTypeAny } from 'zod';
import {
  BlockSchema, CURRENT_SCHEMA_VERSION, GapMatchingBlockSchema, InlineChoiceBlockSchema, InlineFillBlockSchema,
  KnowledgeTagSchema, ListeningSyncBlockSchema, MaterialSchema, PureReadingBlockSchema, ReadingMcqBlockSchema,
  SentenceDrillBlockSchema, WritingLabBlockSchema,
} from '../index';

const T = 1_700_000_000_000;
const opt = (label: string, text: string) => ({ label, text });
const say = (id: string, extra: Record<string, unknown> = {}) => ({
  id, en: 'Tom felt nervous before the speech.', zh: '汤姆演讲前很紧张。', ...extra,
});
const makeMaterial = (blocks: unknown[]) => ({ id: 'm1', title: '周测讲评', blocks, createdAt: T, updatedAt: T });

const READING_Q1 = {
  id: 'q1', number: '21', stem: 'What did Tom feel before the speech?',
  options: [opt('A', 'Excited.'), opt('B', 'Nervous.'), opt('C', 'Bored.'), opt('D', 'Angry.')], answer: 'B',
  evidenceAnchorId: 'a1',
  analysis: { whyCorrect: '原文 felt nervous 对应 B。', distractors: [{ label: 'A', reason: '与原文相反。' }] },
};
const READING_MCQ = {
  type: 'reading_mcq', id: 'b1', title: '阅读理解 A 篇',
  paragraphs: [say('p1', { anchors: [{ id: 'a1', quote: 'felt nervous', questionId: 'q1' }] })],
  questions: [READING_Q1],
};

const GAP1 = {
  id: 'g1', number: '31', answer: 'A',
  analysis: '后文转折，与 However 呼应；看逻辑连接词。',
};
const GAP_MATCHING = {
  type: 'gap_matching', id: 'b2', title: '七选五',
  paragraphs: [say('p1'), say('p2')],
  options: [{ label: 'A', text: 'However, the habit is hard to break.', zh: '然而这个习惯很难打破。' }, opt('B', 'It can help you relax.')],
  gaps: [GAP1],
};

const INLINE_CHOICE_BLANK = {
  id: 'c1', number: '21', options: [opt('A', 'excited'), opt('B', 'nervous')], answer: 'B',
  clue: '后文 but his hands kept shaking 提示紧张。',
};
const INLINE_CHOICE = {
  type: 'inline_choice', id: 'b3', title: '完形填空',
  paragraphs: [say('p1', { anchors: [{ id: 'a1', quote: 'felt nervous' }] })],
  blanks: [INLINE_CHOICE_BLANK],
};

const INLINE_FILL_BLANK = {
  id: 'k1', number: '61', hint: 'tell', acceptedAnswers: ['to tell', 'to tell the truth'],
  analysis: 'refuse to do sth 固定搭配。',
};
const INLINE_FILL = {
  type: 'inline_fill', id: 'b4', title: '语法填空',
  paragraphs: [say('p1', { en: 'He refused ___ (tell) the truth.', zh: '他拒绝说出真相。', anchors: [{ id: 'a1', quote: 'refused' }] })],
  blanks: [INLINE_FILL_BLANK],
};

const LISTENING_Q1 = {
  id: 'q1', number: '11', stem: 'Where does the speaker work?',
  options: [opt('A', 'At a library.'), opt('B', 'At a hospital.')], answer: 'A',
  evidenceQuote: 'Welcome to the school library.', analysis: '主旨细节题。',
};
const LISTENING_S1 = {
  id: 's1', label: '独白第一段', startSec: 12, endSec: 45, calibrated: true,
  transcriptEn: 'Good morning, everyone. Welcome to the school library.',
  transcriptZh: '大家早上好，欢迎来到学校图书馆。',
  questions: [LISTENING_Q1],
};
const LISTENING_S2 = { id: 's2', label: '独白第二段', transcriptEn: 'The library is open from 8 a.m. to 5 p.m.', questions: [] };
const LISTENING = {
  type: 'listening_sync', id: 'b5', title: '听力 Section B', audioAssetId: 'asset-1',
  segments: [LISTENING_S1, LISTENING_S2],
};

const PURE_READING = {
  type: 'pure_reading', id: 'b6', title: '长难句精读',
  paragraphs: [say('p1'), say('p2', { en: 'Not until the speech ended did he relax.', zh: '直到演讲结束他才放松下来。' })],
  complexSentences: [{
    id: 'cs1', sentence: 'Not until the speech ended did he relax.', coreClause: 'he relax(ed)',
    modifiers: [{ text: 'Not until the speech ended', role: '时间状语（部分倒装触发）' }],
    zh: '直到演讲结束他才放松下来。', note: 'Not until 置于句首，主句部分倒装。',
  }],
};

const DRILL_ITEM = {
  id: 'd1', number: '1', prompt: '用 Not until 改写：He did not realize his mistake until then.',
  typicalError: '主句未部分倒装。', answer: 'Not until then did he realize his mistake.', analysis: 'Not until 置于句首时主句用部分倒装。',
};
const SENTENCE_DRILL = { type: 'sentence_drill', id: 'b7', title: '长难句仿写', items: [DRILL_ITEM] };

const WRITING_LAB = {
  type: 'writing_lab', id: 'b8', title: '应用文写作', genre: 'applied',
  promptText: '假定你是李华，给外教写一封邮件邀请他参加英语角。',
};

const VALID_BLOCKS: Array<[string, unknown]> = [
  ['reading_mcq', READING_MCQ], ['gap_matching', GAP_MATCHING], ['inline_choice', INLINE_CHOICE], ['inline_fill', INLINE_FILL],
  ['listening_sync', LISTENING], ['pure_reading', PURE_READING], ['sentence_drill', SENTENCE_DRILL], ['writing_lab', WRITING_LAB],
];

const DEFAULT_CASES: Array<[string, ZodTypeAny, unknown, Record<string, unknown>]> = [
  ['reading_mcq', ReadingMcqBlockSchema, READING_MCQ, {
    type: 'reading_mcq', structureNodes: [], keyExpressions: [],
    paragraphs: [{ anchors: [{ id: 'a1', quote: 'felt nervous', questionId: 'q1' }] }],
    questions: [{ id: 'q1', knowledgeTag: 'reading_detail' }],
  }],
  ['gap_matching', GapMatchingBlockSchema, GAP_MATCHING, {
    type: 'gap_matching', structureNodes: [], keyExpressions: [], gaps: [{ cohesionSignals: [], knowledgeTag: 'discourse_cohesion' }],
  }],
  ['inline_choice', InlineChoiceBlockSchema, INLINE_CHOICE, {
    type: 'inline_choice', structureNodes: [], keyExpressions: [],
    paragraphs: [{ anchors: [{ id: 'a1', quote: 'felt nervous' }] }], blanks: [{ knowledgeTag: 'vocab_context' }],
  }],
  ['inline_fill', InlineFillBlockSchema, INLINE_FILL, {
    type: 'inline_fill', structureNodes: [], keyExpressions: [], paragraphs: [{ anchors: [{ id: 'a1', quote: 'refused' }] }], blanks: [{ knowledgeTag: 'grammar_tense' }],
  }],
  ['listening_sync', ListeningSyncBlockSchema, LISTENING, {
    type: 'listening_sync', structureNodes: [], keyExpressions: [], segments: [
      { calibrated: true, questions: [{ knowledgeTag: 'listening_detail', analysis: '主旨细节题。' }] }, { calibrated: false, questions: [] },
    ],
  }],
  ['pure_reading', PureReadingBlockSchema, PURE_READING, {
    type: 'pure_reading', structureNodes: [], keyExpressions: [], paragraphs: [{ anchors: [] }, { anchors: [] }],
    complexSentences: [{ modifiers: [{ text: 'Not until the speech ended', role: '时间状语（部分倒装触发）' }] }],
  }],
  ['sentence_drill', SentenceDrillBlockSchema, SENTENCE_DRILL, {
    type: 'sentence_drill', structureNodes: [], keyExpressions: [], items: [{ knowledgeTag: 'other' }],
  }],
  ['writing_lab', WritingLabBlockSchema, WRITING_LAB, {
    type: 'writing_lab', structureNodes: [], keyExpressions: [], scaffoldingSteps: [], themeTags: [],
  }],
];

describe('BlockSchema：8 类 Block 合法样例与默认值', () => {
  it.each(VALID_BLOCKS)('BlockSchema 接受合法 %s', (_type, sample) => {
    expect(BlockSchema.parse(sample)).toMatchObject({ type: _type });
  });

  it.each(DEFAULT_CASES)('%s 补齐 structureNodes/keyExpressions 与嵌套默认值', (_name, schema, sample, expected) => {
    expect(schema.parse(sample)).toMatchObject(expected);
  });

  it('reading_mcq 保留完整解析字段与锚点', () => {
    const parsed = ReadingMcqBlockSchema.parse(READING_MCQ);
    expect(parsed.questions[0]).toMatchObject({
      id: 'q1', number: '21', stem: 'What did Tom feel before the speech?', answer: 'B', evidenceAnchorId: 'a1',
      knowledgeTag: 'reading_detail', analysis: { whyCorrect: '原文 felt nervous 对应 B。', distractors: [{ label: 'A', reason: '与原文相反。' }] },
    });
    expect(parsed.questions[0]?.options).toHaveLength(4);
    expect(parsed.paragraphs[0]?.anchors).toEqual([{ id: 'a1', quote: 'felt nervous', questionId: 'q1' }]);
    const noDistractors = ReadingMcqBlockSchema.parse({ ...READING_MCQ, questions: [{ ...READING_Q1, analysis: { whyCorrect: 'x' } }] });
    expect(noDistractors.questions[0]?.analysis.distractors).toEqual([]);
  });

  it('writing_lab 接受 3 种 genre 与全部可选字段', () => {
    for (const genre of ['applied', 'continuation', 'micro']) {
      expect(WritingLabBlockSchema.parse({ ...WRITING_LAB, genre })).toMatchObject({ genre });
    }
    const parsed = WritingLabBlockSchema.parse({
      ...WRITING_LAB, subtitle: '邀请信', genre: 'continuation',
      structureNodes: [{ label: '开头', summary: '点明活动', quote: 'I am writing to invite you...' }],
      keyExpressions: [{ en: 'I am writing to invite you to...', zh: '我写信邀请你……', usage: '邀请信开头' }],
      scaffoldingSteps: [{ title: '审题', detail: '确定人称与时态' }],
      sampleBasic: 'Dear teacher, ...', sampleAdvanced: 'Dear teacher, ...', themeTags: ['邀请信', '校园活动'],
    });
    expect(parsed).toMatchObject({
      type: 'writing_lab', subtitle: '邀请信', genre: 'continuation',
      structureNodes: [{ label: '开头', summary: '点明活动', quote: 'I am writing to invite you...' }],
      keyExpressions: [{ en: 'I am writing to invite you to...', zh: '我写信邀请你……', usage: '邀请信开头' }],
      scaffoldingSteps: [{ title: '审题', detail: '确定人称与时态' }],
      sampleBasic: 'Dear teacher, ...', sampleAdvanced: 'Dear teacher, ...', themeTags: ['邀请信', '校园活动'],
    });
  });

  it('未提供的可选字段不进入解析结果，complexSentences 缺省为空数组', () => {
    const parsed = WritingLabBlockSchema.parse(WRITING_LAB);
    expect(parsed).not.toHaveProperty('sampleBasic');
    expect(parsed).not.toHaveProperty('sampleAdvanced');
    expect(PureReadingBlockSchema.parse({ ...PURE_READING, complexSentences: undefined }).complexSentences).toEqual([]);
  });
});

describe('BlockSchema：非法输入与错误定位', () => {
  const INVALID_BLOCKS: Array<[string, unknown, Array<string | number>]> = [
    ['未知 type', { ...READING_MCQ, type: 'cloze' }, ['type']],
    ['reading_mcq 缺 questions', { ...READING_MCQ, questions: undefined }, ['questions']],
    ['reading_mcq 题目缺 stem', { ...READING_MCQ, questions: [{ ...READING_Q1, stem: undefined }] }, ['questions', 0, 'stem']],
    ['gap_matching 缺 gaps', { ...GAP_MATCHING, gaps: undefined }, ['gaps']],
    ['gap_matching 缺 analysis', { ...GAP_MATCHING, gaps: [{ id: 'g1', number: '31', answer: 'A' }] }, ['gaps', 0, 'analysis']],
    ['inline_choice 缺 clue', { ...INLINE_CHOICE, blanks: [{ ...INLINE_CHOICE_BLANK, clue: undefined }] }, ['blanks', 0, 'clue']],
    ['inline_fill 缺 acceptedAnswers', { ...INLINE_FILL, blanks: [{ id: 'k1', number: '61', analysis: 'x' }] }, ['blanks', 0, 'acceptedAnswers']],
    ['listening_sync 缺 segments', { ...LISTENING, segments: undefined }, ['segments']],
    ['listening_sync 段缺 transcriptEn', { ...LISTENING, segments: [{ ...LISTENING_S1, transcriptEn: undefined }] }, ['segments', 0, 'transcriptEn']],
    ['pure_reading 缺 paragraphs', { ...PURE_READING, paragraphs: undefined }, ['paragraphs']],
    ['sentence_drill 缺 items', { ...SENTENCE_DRILL, items: undefined }, ['items']],
    ['sentence_drill 题缺 prompt', { ...SENTENCE_DRILL, items: [{ ...DRILL_ITEM, prompt: undefined }] }, ['items', 0, 'prompt']],
    ['writing_lab 缺 promptText', { ...WRITING_LAB, promptText: undefined }, ['promptText']],
    ['writing_lab 缺 genre', { ...WRITING_LAB, genre: undefined }, ['genre']],
    ['writing_lab 非法 genre', { ...WRITING_LAB, genre: 'essay' }, ['genre']],
  ];

  it.each(INVALID_BLOCKS)('拒绝非法 Block：%s（错误定位 %j）', (_name, bad, path) => {
    const res = BlockSchema.safeParse(bad);
    expect(res.success).toBe(false);
    if (!res.success) expect(res.error.issues[0]?.path).toEqual(path);
  });

  const BAD_TAG_BLOCKS: Array<[string, unknown, Array<string | number>]> = [
    ['reading_mcq', { ...READING_MCQ, questions: [{ ...READING_Q1, knowledgeTag: 'reading_guess' }] }, ['questions', 0, 'knowledgeTag']],
    ['gap_matching', { ...GAP_MATCHING, gaps: [{ ...GAP1, knowledgeTag: 'cloze_logic' }] }, ['gaps', 0, 'knowledgeTag']],
    ['inline_choice', { ...INLINE_CHOICE, blanks: [{ ...INLINE_CHOICE_BLANK, knowledgeTag: 'vocab' }] }, ['blanks', 0, 'knowledgeTag']],
    ['inline_fill', { ...INLINE_FILL, blanks: [{ ...INLINE_FILL_BLANK, knowledgeTag: 'grammar' }] }, ['blanks', 0, 'knowledgeTag']],
    ['listening_sync', { ...LISTENING, segments: [{ ...LISTENING_S1, questions: [{ ...LISTENING_Q1, knowledgeTag: 'listening_main_idea' }] }] }, ['segments', 0, 'questions', 0, 'knowledgeTag']],
    ['sentence_drill', { ...SENTENCE_DRILL, items: [{ ...DRILL_ITEM, knowledgeTag: 'sentence_pattern' }] }, ['items', 0, 'knowledgeTag']],
  ];

  it.each(BAD_TAG_BLOCKS)('%s 拒绝未知 knowledgeTag', (_type, bad, path) => {
    const res = BlockSchema.safeParse(bad);
    expect(res.success).toBe(false);
    if (!res.success) expect(res.error.issues[0]?.path).toEqual(path);
  });
});

const KNOWLEDGE_TAGS = [
  'reading_detail', 'reading_inference', 'reading_main_idea', 'reading_vocab', 'reading_purpose',
  'discourse_cohesion', 'vocab_context', 'vocab_collocation', 'grammar_tense', 'grammar_non_finite',
  'grammar_clause', 'grammar_morphology', 'grammar_function_word', 'listening_detail', 'listening_inference',
  'writing_structure', 'other',
] as const;

describe('KnowledgeTag 枚举', () => {
  it('KnowledgeTagSchema 精确匹配蓝图 17 个标签且每个都可用于 Block', () => {
    expect(KNOWLEDGE_TAGS).toHaveLength(17);
    expect([...KnowledgeTagSchema.options]).toEqual([...KNOWLEDGE_TAGS]);
    for (const tag of KNOWLEDGE_TAGS) {
      expect(KnowledgeTagSchema.safeParse(tag).success).toBe(true);
      expect(BlockSchema.safeParse({ ...READING_MCQ, questions: [{ ...READING_Q1, knowledgeTag: tag }] }).success).toBe(true);
    }
  });

  it.each(['reading_detail ', 'READING_DETAIL', 'unknown', '', 'vocab', 'listening_main_idea'])('拒绝未知 KnowledgeTag：%j', (bad) => {
    expect(KnowledgeTagSchema.safeParse(bad).success).toBe(false);
  });
});

describe('MaterialSchema：默认值、聚合与非法输入', () => {
  it('最小合法输入补齐 schemaVersion/sourceType/tags/contextVocab 默认值', () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(1);
    expect(MaterialSchema.parse(makeMaterial([]))).toEqual({
      schemaVersion: 1, id: 'm1', title: '周测讲评', sourceType: 'custom', tags: [], contextVocab: [], blocks: [], createdAt: T, updatedAt: T,
    });
  });

  it('接受 8 类 Block 同卷、完整可选字段与 ContextVocab 默认值', () => {
    const parsed = MaterialSchema.parse({
      ...makeMaterial(VALID_BLOCKS.map(([, sample]) => sample)),
      sourceType: 'exam', tags: ['周测', '阅读'],
      contextVocab: [
        { word: 'felt', lemma: 'feel', phonetic: '/felt/', pos: 'v.', contextMeaning: '感到', baseMeaning: '感觉', note: '系动词' },
        { word: 'bank', lemma: 'bank', contextMeaning: '河岸', isFamiliarWordNewMeaning: true },
      ],
    });
    expect(parsed.blocks.map((block) => block.type)).toEqual(VALID_BLOCKS.map(([type]) => type));
    expect(parsed.blocks).toHaveLength(8);
    expect(parsed.sourceType).toBe('exam');
    expect(parsed.tags).toEqual(['周测', '阅读']);
    expect(parsed.contextVocab[0]).toEqual({
      word: 'felt', lemma: 'feel', phonetic: '/felt/', pos: 'v.', contextMeaning: '感到', baseMeaning: '感觉', isFamiliarWordNewMeaning: false, note: '系动词',
    });
    expect(parsed.contextVocab[1]).toEqual({ word: 'bank', lemma: 'bank', contextMeaning: '河岸', isFamiliarWordNewMeaning: true });
  });

  it.each(['newspaper', 'exam', 'workbook', 'custom'])('接受 sourceType=%s', (sourceType) => {
    expect(MaterialSchema.parse({ ...makeMaterial([]), sourceType })).toMatchObject({ sourceType, schemaVersion: 1 });
  });

  const INVALID_MATERIALS: Array<[string, unknown, Array<string | number>]> = [
    ['缺 id', { title: 't', blocks: [], createdAt: T, updatedAt: T }, ['id']],
    ['缺 title', { id: 'm1', blocks: [], createdAt: T, updatedAt: T }, ['title']],
    ['缺 blocks', { id: 'm1', title: 't', createdAt: T, updatedAt: T }, ['blocks']],
    ['缺 createdAt', { id: 'm1', title: 't', blocks: [], updatedAt: T }, ['createdAt']],
    ['缺 updatedAt', { id: 'm1', title: 't', blocks: [], createdAt: T }, ['updatedAt']],
    ['非法 sourceType', { ...makeMaterial([]), sourceType: 'midterm' }, ['sourceType']],
    ['blocks 非数组', { ...makeMaterial([]), blocks: 'none' }, ['blocks']],
    ['含未知 type Block', makeMaterial([{ ...READING_MCQ, type: 'cloze' }]), ['blocks', 0, 'type']],
    ['Block 含非法 knowledgeTag', makeMaterial([{ ...READING_MCQ, questions: [{ ...READING_Q1, knowledgeTag: 'reading_guess' }] }]), ['blocks', 0, 'questions', 0, 'knowledgeTag']],
    ['contextVocab 缺 contextMeaning', { ...makeMaterial([]), contextVocab: [{ word: 'felt', lemma: 'feel' }] }, ['contextVocab', 0, 'contextMeaning']],
    ['contextVocab 缺 word', { ...makeMaterial([]), contextVocab: [{ lemma: 'feel', contextMeaning: '感到' }] }, ['contextVocab', 0, 'word']],
    ['schemaVersion 非数字', { ...makeMaterial([]), schemaVersion: '1' }, ['schemaVersion']],
  ];

  it.each(INVALID_MATERIALS)('拒绝非法 Material：%s（错误定位 %j）', (_name, bad, path) => {
    const res = MaterialSchema.safeParse(bad);
    expect(res.success).toBe(false);
    if (!res.success) expect(res.error.issues[0]?.path).toEqual(path);
  });
});
