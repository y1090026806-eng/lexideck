import { describe, expect, it } from 'vitest';
import { parseAiMaterial } from '../json-repair';
import { expectOk, NOW } from './normalize-helpers';

describe('normalizeRawMaterial：简写与枚举容错', () => {
  it('常见简写兼容：字符串选项/analysis/tags/acceptedAnswers/answer 迁移', () => {
    const raw = {
      title: '简写兼容',
      sourceType: 'exam',
      tags: '阅读，七选五、完形',
      contextVocab: [],
      blocks: [
        {
          id: 'r',
          type: 'reading_mcq',
          title: '阅读',
          paragraphs: [{ id: 'p1', en: 'A small habit can change a day.', anchors: [] }],
          questions: [
            {
              id: 'q1',
              number: 21,
              stem: 'What?',
              options: ['A. Apple', 'B. Banana'],
              answer: 'A',
              analysis: '因为原文提到 Apple。',
              knowledgeTag: 'reading_detail',
            },
          ],
        },
        {
          id: 'g',
          type: 'gap_matching',
          title: '七选五',
          paragraphs: [{ id: 'gp1', en: 'A small habit. {{36}}' }],
          options: ['A. First', 'B. Second'],
          gaps: [{ id: 'g1', number: 36, answer: 'A', analysis: '衔接' }],
        },
        {
          id: 'c',
          type: 'inline_choice',
          title: '完形',
          paragraphs: [{ id: 'cp1', en: 'She {{41}} it.' }],
          blanks: [
            {
              id: 'c1',
              number: 41,
              options: ['A. start', 'B. challenge'],
              answer: 'B',
              clue: '提示',
              knowledgeTag: 'vocab_context',
            },
          ],
        },
        {
          id: 'f',
          type: 'inline_fill',
          title: '语法',
          paragraphs: [{ id: 'fp1', en: 'She {{56}} it.' }],
          blanks: [
            { id: 'f1', number: 56, acceptedAnswers: 'took', analysis: '时态', knowledgeTag: 'grammar_tense' },
            { id: 'f2', number: 57, answer: 'went', analysis: '时态', knowledgeTag: 'grammar_tense' },
            { id: 'f3', number: 58, answer: ['was', 'were'], analysis: '时态', knowledgeTag: 'grammar_tense' },
          ],
        },
      ],
    };
    const result = expectOk(parseAiMaterial(JSON.stringify(raw), { now: NOW }));
    expect(result.warnings).toEqual([]);
    expect(result.material.tags).toEqual(['阅读', '七选五', '完形']);
    const reading = result.material.blocks.find((block) => block.id === 'r');
    if (reading?.type !== 'reading_mcq') throw new Error('预期 reading_mcq 块');
    expect(reading.questions[0]?.analysis).toEqual({ whyCorrect: '因为原文提到 Apple。', distractors: [] });
    expect(reading.questions[0]?.options).toEqual([
      { label: 'A', text: 'Apple' },
      { label: 'B', text: 'Banana' },
    ]);
    const gap = result.material.blocks.find((block) => block.id === 'g');
    if (gap?.type !== 'gap_matching') throw new Error('预期 gap_matching 块');
    expect(gap.options).toEqual([
      { label: 'A', text: 'First' },
      { label: 'B', text: 'Second' },
    ]);
    const choice = result.material.blocks.find((block) => block.id === 'c');
    if (choice?.type !== 'inline_choice') throw new Error('预期 inline_choice 块');
    expect(choice.blanks[0]?.options).toEqual([
      { label: 'A', text: 'start' },
      { label: 'B', text: 'challenge' },
    ]);
    const fill = result.material.blocks.find((block) => block.id === 'f');
    if (fill?.type !== 'inline_fill') throw new Error('预期 inline_fill 块');
    expect(fill.blanks.map((blank) => blank.acceptedAnswers)).toEqual([
      ['took'],
      ['went'],
      ['was', 'were'],
    ]);
  });

  it('未知 knowledgeTag 降级 other、未知 sourceType 降级 custom，并附可读 warning', () => {
    const raw = {
      title: '枚举容错',
      sourceType: 'quiz',
      tags: [],
      contextVocab: [],
      blocks: [
        {
          id: 'r',
          type: 'reading_mcq',
          title: '阅读',
          paragraphs: [{ id: 'p1', en: 'A small habit can change a day.', anchors: [] }],
          questions: [
            {
              id: 'q1',
              number: 21,
              stem: 'What?',
              options: [{ label: 'A', text: 'A small habit.' }],
              answer: 'A',
              analysis: { whyCorrect: 'It focuses on a small habit.' },
              knowledgeTag: 'reading_weird',
            },
          ],
        },
        {
          id: 'f',
          type: 'inline_fill',
          title: '语法',
          paragraphs: [{ id: 'fp1', en: 'She {{56}} it.' }],
          blanks: [
            {
              id: 'f1',
              number: 56,
              acceptedAnswers: ['took'],
              analysis: '时态',
              knowledgeTag: 'grammar_unknown',
            },
          ],
        },
      ],
    };
    const result = expectOk(parseAiMaterial(JSON.stringify(raw), { now: NOW }));
    expect(result.material.sourceType).toBe('custom');
    const reading = result.material.blocks[0];
    if (reading?.type !== 'reading_mcq') throw new Error('预期 reading_mcq 块');
    expect(reading.questions[0]?.knowledgeTag).toBe('other');
    const fill = result.material.blocks[1];
    if (fill?.type !== 'inline_fill') throw new Error('预期 inline_fill 块');
    expect(fill.blanks[0]?.knowledgeTag).toBe('other');
    expect(result.warnings).toEqual([
      '未知 sourceType "quiz" 已自动降级为 "custom"',
      '第 21 题未知考点 "reading_weird" 已自动归类为“其他”',
      '第 56 题未知考点 "grammar_unknown" 已自动归类为“其他”',
    ]);
  });

  it('核心必填缺失或损坏时仍返回失败（安全底线不放宽）', () => {
    const broken = {
      title: '损坏',
      sourceType: 'exam',
      tags: [],
      blocks: [
        {
          id: 'r',
          type: 'reading_mcq',
          title: '阅读',
          paragraphs: [{ id: 'p1', en: 'A small habit can change a day.' }],
          questions: [
            {
              id: 'q1',
              number: 21,
              options: [{ label: 'A', text: 'A small habit.' }],
              answer: 'A',
              analysis: '纯字符串解析',
            },
          ],
        },
      ],
    };
    const result = parseAiMaterial(JSON.stringify(broken), { now: NOW });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('预期解析失败');
    expect(result.fieldErrors).toContain('blocks.0.questions.0.stem: Required');
    expect(result.error).toContain('校验失败');
    const noBlocks = parseAiMaterial(JSON.stringify({ title: '缺 blocks' }), { now: NOW });
    expect(noBlocks.ok).toBe(false);
    if (!noBlocks.ok) expect(noBlocks.fieldErrors).toContain('blocks: Required');
  });
});
