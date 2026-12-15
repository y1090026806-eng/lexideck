import { describe, expect, it } from 'vitest';
import { normalizeRawMaterial } from '../json-normalize';
import { parseAiMaterial } from '../json-repair';
import { asRecord, expectOk, NOW, numericMaterial, numbersOf, type Item } from './normalize-helpers';

describe('normalizeRawMaterial：宽容归一化', () => {
  it('7 块 45 题全数字 number 一次通过，全部归一为字符串', () => {
    const result = expectOk(parseAiMaterial(JSON.stringify(numericMaterial()), { now: NOW }));
    expect(result.warnings).toEqual([]);
    expect(result.material.blocks).toHaveLength(7);
    const numbers = numbersOf(result.material);
    expect(numbers).toHaveLength(45);
    expect(numbers.every((number) => typeof number === 'string')).toBe(true);
    expect(numbers[0]).toBe('21');
    expect(numbers[44]).toBe('65');
  });

  it('顶层、block、段落、锚点与题目的数字 id 全部转为字符串', () => {
    const raw = {
      id: 7,
      title: '数字 ID',
      sourceType: 'exam',
      tags: [],
      contextVocab: [],
      blocks: [
        {
          id: 8,
          type: 'reading_mcq',
          title: '阅读',
          paragraphs: [
            {
              id: 1,
              en: 'A small habit can change a day.',
              anchors: [{ id: 2, quote: 'A small habit', questionId: 4 }],
            },
          ],
          questions: [
            {
              id: 4,
              number: 5,
              stem: 'What?',
              options: [{ label: 'A', text: 'A small habit.' }],
              answer: 'A',
              evidenceAnchorId: 2,
              analysis: { whyCorrect: 'It focuses on a small habit.' },
              knowledgeTag: 'reading_detail',
            },
          ],
        },
      ],
    };
    const result = expectOk(parseAiMaterial(JSON.stringify(raw), { now: NOW }));
    expect(result.warnings).toEqual([]);
    expect(result.material.id).toBe('7');
    const block = result.material.blocks[0];
    if (block?.type !== 'reading_mcq') throw new Error('预期 reading_mcq 块');
    expect(block.id).toBe('8');
    expect(block.paragraphs[0]?.id).toBe('1');
    expect(block.paragraphs[0]?.anchors[0]?.id).toBe('2');
    expect(block.paragraphs[0]?.anchors[0]?.questionId).toBe('4');
    expect(block.questions[0]?.id).toBe('4');
    expect(block.questions[0]?.number).toBe('5');
    expect(block.questions[0]?.evidenceAnchorId).toBe('2');
  });

  it('segments 与 items 里的数字 id/number 同样转为字符串', () => {
    const raw = {
      blocks: [
        {
          id: 1,
          type: 'listening_sync',
          title: '听力',
          segments: [
            {
              id: 2,
              label: 'S1',
              transcriptEn: 'Hello.',
              questions: [
                {
                  id: 3,
                  number: 4,
                  stem: 'What?',
                  options: [{ label: 'A', text: 'Hi.' }],
                  answer: 'A',
                  analysis: '寒暄。',
                },
              ],
            },
          ],
        },
        {
          id: 5,
          type: 'sentence_drill',
          title: '句型',
          items: [{ id: 6, number: 7, prompt: 'p', answer: 'a', analysis: 'x' }],
        },
      ],
    };
    const { normalized } = normalizeRawMaterial(raw);
    const blocks = asRecord(normalized).blocks as Item[];
    const listening = asRecord(blocks[0]);
    const segment = asRecord((listening.segments as Item[])[0]);
    const segmentQuestion = asRecord((segment.questions as Item[])[0]);
    expect(listening.id).toBe('1');
    expect(segment.id).toBe('2');
    expect(segmentQuestion.id).toBe('3');
    expect(segmentQuestion.number).toBe('4');
    const drill = asRecord(blocks[1]);
    const drillItem = asRecord((drill.items as Item[])[0]);
    expect(drill.id).toBe('5');
    expect(drillItem.id).toBe('6');
    expect(drillItem.number).toBe('7');
  });

  it('递归剥离 null 选填字段与数组 null 元素，且不修改入参', () => {
    const raw = {
      title: 'null 测试',
      sourceType: 'exam',
      tags: ['阅读', null, '高一'],
      contextVocab: [
        {
          word: 'Apple',
          lemma: 'apple',
          contextMeaning: '苹果',
          phonetic: null,
          note: null,
          baseMeaning: null,
          isFamiliarWordNewMeaning: false,
        },
      ],
      blocks: [
        {
          id: 'b1',
          type: 'reading_mcq',
          title: '阅读',
          subtitle: null,
          structureNodes: [{ label: '结构', summary: '总', quote: null }],
          keyExpressions: [],
          paragraphs: [
            {
              id: 'p1',
              en: 'A small habit can change a day.',
              zh: null,
              anchors: [{ id: 'a1', quote: 'A small habit', questionId: null }],
            },
          ],
          questions: [
            {
              id: 'q1',
              number: '1',
              stem: 'What?',
              options: [
                { label: 'A', text: 'A small habit.' },
                { label: 'B', text: 'A long journey.' },
              ],
              answer: 'A',
              evidenceAnchorId: null,
              analysis: { whyCorrect: 'It focuses on a small habit.', takeaway: null },
              knowledgeTag: 'reading_detail',
            },
          ],
        },
      ],
    };
    const before = JSON.stringify(raw);
    const normalized = normalizeRawMaterial(raw);
    expect(JSON.stringify(raw)).toBe(before);
    expect(normalized.warnings).toEqual([]);
    const result = expectOk(parseAiMaterial(JSON.stringify(raw), { now: NOW }));
    expect(JSON.stringify(raw)).toBe(before);
    expect(result.warnings).toEqual([]);
    const material = result.material;
    expect(material.tags).toEqual(['阅读', '高一']);
    expect(material.contextVocab[0]).not.toHaveProperty('phonetic');
    expect(material.contextVocab[0]).not.toHaveProperty('note');
    expect(material.contextVocab[0]).not.toHaveProperty('baseMeaning');
    const reading = material.blocks[0];
    if (reading?.type !== 'reading_mcq') throw new Error('预期 reading_mcq 块');
    expect(reading).not.toHaveProperty('subtitle');
    expect(reading.structureNodes[0]).not.toHaveProperty('quote');
    expect(reading.paragraphs[0]).not.toHaveProperty('zh');
    expect(reading.paragraphs[0]?.anchors[0]).not.toHaveProperty('questionId');
    expect(reading.questions[0]).not.toHaveProperty('evidenceAnchorId');
    expect(reading.questions[0]?.analysis).not.toHaveProperty('takeaway');
  });

  it('缺失段落/题目/词条 id 自动补全：段落 p1、题目优先题号否则序号、lemma 取小写 word', () => {
    const fallback = normalizeRawMaterial({
      blocks: [
        {
          id: 'b1',
          type: 'reading_mcq',
          title: '阅读',
          paragraphs: [],
          questions: [{ stem: 'Q1' }, { stem: 'Q2' }],
        },
      ],
    });
    const fallbackBlock = asRecord((asRecord(fallback.normalized).blocks as Item[])[0]);
    expect((fallbackBlock.questions as Item[]).map((question) => question.id)).toEqual(['1', '2']);

    const raw = {
      title: '补 ID',
      sourceType: 'custom',
      tags: [],
      contextVocab: [{ word: 'Apple', contextMeaning: '苹果' }],
      blocks: [
        {
          id: 'b1',
          type: 'reading_mcq',
          title: '阅读',
          paragraphs: [{ en: 'A small habit can change a day.' }, { en: 'Second paragraph.' }],
          questions: [
            {
              number: 21,
              stem: 'Q1?',
              options: [{ label: 'A', text: 'A small habit.' }],
              answer: 'A',
              analysis: { whyCorrect: 'It focuses on a small habit.' },
              knowledgeTag: 'reading_detail',
            },
            {
              number: 22,
              stem: 'Q2?',
              options: [{ label: 'A', text: 'A small habit.' }],
              answer: 'A',
              analysis: { whyCorrect: 'It focuses on a small habit.' },
              knowledgeTag: 'reading_detail',
            },
          ],
        },
      ],
    };
    const result = expectOk(parseAiMaterial(JSON.stringify(raw), { now: NOW }));
    expect(result.warnings).toEqual([]);
    expect(result.material.contextVocab[0]?.lemma).toBe('apple');
    const reading = result.material.blocks[0];
    if (reading?.type !== 'reading_mcq') throw new Error('预期 reading_mcq 块');
    expect(reading.paragraphs.map((paragraph) => paragraph.id)).toEqual(['p1', 'p2']);
    expect(reading.questions.map((question) => question.id)).toEqual(['21', '22']);
    expect(reading.questions[0]?.number).toBe('21');
  });
});
