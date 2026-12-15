import type { Material } from '../../../schema/material';
import { parseAiMaterial } from '../json-repair';


export const NOW = 1700000000000;
export type Item = Record<string, unknown>;

export function asRecord(value: unknown): Item {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('expected object');
  }
  return value as Item;
}

export function readingBlock(id: string, numbers: number[]): Item {
  return {
    id,
    type: 'reading_mcq',
    title: '阅读',
    paragraphs: [{ id: `${id}-p1`, en: 'A small habit can change a day.', anchors: [] }],
    questions: numbers.map((number, index) => ({
      id: `${id}-q${index}`,
      number,
      stem: 'What is the passage mainly about?',
      options: [
        { label: 'A', text: 'A small habit.' },
        { label: 'B', text: 'A long journey.' },
      ],
      answer: 'A',
      analysis: { whyCorrect: 'It focuses on a small habit.', distractors: [] },
      knowledgeTag: 'reading_detail',
    })),
  };
}

export function gapBlock(numbers: number[]): Item {
  return {
    id: 'gap',
    type: 'gap_matching',
    title: '七选五',
    paragraphs: [{ id: 'gp1', en: 'A small habit can change a day. {{36}}', anchors: [] }],
    options: [
      { label: 'A', text: 'It starts with a tiny choice.' },
      { label: 'B', text: 'It ends with a big result.' },
    ],
    gaps: numbers.map((number, index) => ({
      id: `g${index}`,
      number,
      answer: 'A',
      analysis: 'The option explains the habit.',
      knowledgeTag: 'discourse_cohesion',
    })),
  };
}

export function choiceBlock(numbers: number[]): Item {
  return {
    id: 'choice',
    type: 'inline_choice',
    title: '完形',
    paragraphs: [{ id: 'cp1', en: 'She {{41}} the challenge.', anchors: [] }],
    blanks: numbers.map((number, index) => ({
      id: `c${index}`,
      number,
      options: [
        { label: 'A', text: 'start' },
        { label: 'B', text: 'challenge' },
      ],
      answer: 'B',
      knowledgeTag: 'vocab_context',
      clue: '后文提示。',
    })),
  };
}

export function fillBlock(numbers: number[]): Item {
  return {
    id: 'fill',
    type: 'inline_fill',
    title: '语法',
    paragraphs: [{ id: 'fp1', en: 'She {{56}} the challenge.', anchors: [] }],
    blanks: numbers.map((number, index) => ({
      id: `f${index}`,
      number,
      acceptedAnswers: ['took'],
      analysis: '考查时态。',
      knowledgeTag: 'grammar_tense',
    })),
  };
}

/** 7 块 45 小题：阅读 15 + 七选五 5 + 完形 15 + 语法 10，题号全部是裸数字。 */
export function numericMaterial(): Item {
  return {
    title: '全数字题号',
    sourceType: 'exam',
    tags: ['测试'],
    contextVocab: [],
    blocks: [
      readingBlock('r1', [21, 22, 23]),
      readingBlock('r2', [24, 25, 26, 27]),
      readingBlock('r3', [28, 29, 30, 31]),
      readingBlock('r4', [32, 33, 34, 35]),
      gapBlock([36, 37, 38, 39, 40]),
      choiceBlock(Array.from({ length: 15 }, (_, index) => 41 + index)),
      fillBlock(Array.from({ length: 10 }, (_, index) => 56 + index)),
    ],
  };
}

export function numbersOf(material: Material): string[] {
  return material.blocks.flatMap((block) => {
    if (block.type === 'reading_mcq') return block.questions.map((question) => question.number);
    if (block.type === 'gap_matching') return block.gaps.map((gap) => gap.number);
    if (block.type === 'inline_choice' || block.type === 'inline_fill') {
      return block.blanks.map((blank) => blank.number);
    }
    return [];
  });
}

export function expectOk(result: ReturnType<typeof parseAiMaterial>) {
  if (!result.ok) throw new Error(`预期解析成功，实际失败：${result.error}`);
  return result;
}

// ---- listening_sync 听力归一化测试夹具 ----
export function listeningQuestion(overrides: Item = {}): Item {
  return {
    id: 'q1',
    number: '21',
    stem: 'What does the speaker suggest?',
    options: [
      { label: 'A', text: 'Take a short walk.' },
      { label: 'B', text: 'Stay indoors.' },
    ],
    answer: 'A',
    evidenceQuote: 'You can take a short walk after class.',
    knowledgeTag: 'listening_detail',
    analysis: '原文明确建议课后散步。',
    ...overrides,
  };
}

export function listeningSegment(overrides: Item = {}): Item {
  return {
    id: 's1',
    label: '独白第一段',
    transcriptEn: 'You can take a short walk after class.',
    transcriptZh: '课后你可以散散步。',
    questions: [listeningQuestion()],
    ...overrides,
  };
}

export function listeningMaterial(segments: unknown): Item {
  return {
    title: '听力专项：校园广播',
    sourceType: 'exam',
    tags: ['听力'],
    contextVocab: [],
    blocks: [
      { id: 'b-listening', type: 'listening_sync', title: '听力精讲', segments },
    ],
  };
}

export function blockOf(material: Item): Item {
  return asRecord((material.blocks as Item[])[0]);
}

export function segmentsOf(material: Item): Item[] {
  return blockOf(material).segments as Item[];
}

export function listeningBlockOf(result: ReturnType<typeof expectOk>) {
  const block = result.material.blocks[0];
  if (block?.type !== 'listening_sync') throw new Error('预期 listening_sync 块');
  return block;
}
