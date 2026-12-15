import { describe, expect, it } from 'vitest';
import type { Material } from '../../../schema';
import { PROMPT_PRESETS, buildPrompt } from '../prompt-builder';
import { normalizeRawMaterial } from '../json-normalize';
import { parseAiMaterial } from '../json-repair';

function parseMaterial(raw: unknown): Material {
  const result = parseAiMaterial(JSON.stringify(raw), { now: 1700000000000 });
  if (!result.ok) throw new Error(`parse failed: ${result.error}`);
  return result.material;
}

function firstBlock(material: Material) {
  const block = material.blocks[0];
  if (block === undefined) throw new Error('expected at least one block');
  return block;
}

describe('v0.3 prompt presets', () => {
  it('exposes the three v0.3 presets with stable Chinese labels and hints', () => {
    for (const [id, label] of [
      ['pure_reading', '泛读精讲'],
      ['sentence_drill', '单句精练'],
      ['writing_lab', '写作讲评'],
    ] as const) {
      const preset = PROMPT_PRESETS.find((item) => item.id === id);
      expect(preset?.label).toBe(label);
      expect(preset?.hint.trim().length).toBeGreaterThan(0);
    }
  });

  it('builds a pure_reading prompt aligned with complexSentences schema', () => {
    const prompt = buildPrompt('pure_reading');
    expect(prompt).toContain('【本次题型要求】\n泛读精讲：');
    expect(prompt).toContain('只生成 pure_reading 题型（泛读精讲）');
    for (const term of [
      'paragraphs',
      'complexSentences',
      'coreClause',
      'modifiers',
      'sentence',
      '语法角色',
      '定语从句',
      'note',
      'zh',
    ]) {
      expect(prompt, `缺少字段 ${term}`).toContain(term);
    }
    expect(prompt).not.toContain('只生成 reading_mcq');
    expect(prompt).not.toContain('只生成 sentence_drill');
  });

  it('builds a sentence_drill prompt with zero-spoiler and typicalError rules', () => {
    const prompt = buildPrompt('sentence_drill');
    expect(prompt).toContain('【本次题型要求】\n单句精练：');
    expect(prompt).toContain('只生成 sentence_drill 题型（单句精练）');
    for (const term of [
      'items',
      'number',
      'prompt',
      'answer',
      'knowledgeTag',
      'analysis',
      'typicalError',
      '不要提前在 prompt 里泄露答案',
    ]) {
      expect(prompt, `缺少字段 ${term}`).toContain(term);
    }
    expect(prompt).not.toContain('只生成 writing_lab');
  });

  it('builds a writing_lab prompt covering genres, scaffolding and both samples', () => {
    const prompt = buildPrompt('writing_lab');
    expect(prompt).toContain('【本次题型要求】\n写作讲评：');
    expect(prompt).toContain('只生成 writing_lab 题型（写作讲评）');
    for (const term of [
      'genre',
      'applied=应用文',
      'continuation=读后续写',
      'micro=微写作',
      'promptText',
      'scaffoldingSteps',
      'sampleBasic',
      'sampleAdvanced',
      'themeTags',
    ]) {
      expect(prompt, `缺少字段 ${term}`).toContain(term);
    }
    const prompts = [
      buildPrompt('pure_reading'),
      buildPrompt('sentence_drill'),
      buildPrompt('writing_lab'),
    ];
    expect(new Set(prompts).size).toBe(3);
  });
});

describe('v0.3 json-normalize', () => {
  it('fills pure_reading complexSentence ids and paragraph ids without mutating input', () => {
    const raw = {
      id: 'm1',
      title: '泛读',
      blocks: [
        {
          id: 9,
          type: 'pure_reading',
          title: '泛读块',
          paragraphs: [{ en: 'A short paragraph.' }],
          complexSentences: [
            {
              sentence: 'The report warns that wetlands are disappearing.',
              coreClause: 'The report warns.',
              modifiers: [{ text: 'that wetlands are disappearing', role: '宾语从句' }],
              zh: '报告警告湿地正在消失。',
            },
          ],
        },
      ],
    };
    const { warnings } = normalizeRawMaterial(raw);
    expect(warnings).toEqual([]);
    expect(raw.blocks[0]?.id).toBe(9);
    expect(raw.blocks[0]?.paragraphs[0]).toEqual({ en: 'A short paragraph.' });

    const material = parseMaterial(raw);
    const block = firstBlock(material);
    if (block.type !== 'pure_reading') throw new Error('expected pure_reading');
    expect(block.id).toBe('9');
    expect(block.paragraphs[0]?.id).toBe('p1');
    expect(block.complexSentences[0]?.id).toBe('1');
    expect(block.complexSentences[0]?.modifiers[0]).toEqual({
      text: 'that wetlands are disappearing',
      role: '宾语从句',
    });

    const secondRaw = {
      id: 'm1',
      title: '泛读',
      blocks: [
        {
          id: 'b1',
          type: 'pure_reading',
          title: '泛读块',
          paragraphs: [],
          complexSentences: [
            { id: 'cs-a', sentence: 'S1', coreClause: 'C1', zh: '句1' },
            { sentence: 'S2', coreClause: 'C2', zh: '句2' },
          ],
        },
      ],
    };
    const second = normalizeRawMaterial(secondRaw);
    const secondMaterial = parseMaterial(secondRaw);
    expect(second.warnings).toEqual([]);
    const secondBlock = firstBlock(secondMaterial);
    if (secondBlock.type !== 'pure_reading') throw new Error('expected pure_reading');
    expect(secondBlock.complexSentences.map((sentence) => sentence.id)).toEqual([
      'cs-a',
      '2',
    ]);
  });

  it('coerces sentence_drill numeric numbers/ids and fills missing ids/numbers', () => {
    const raw = {
      id: 'm2',
      title: '单句',
      blocks: [
        {
          id: 7,
          type: 'sentence_drill',
          title: '单句块',
          items: [
            { number: 21, prompt: 'P1', answer: 'A1', analysis: 'X1' },
            { id: 'd2', number: 22, prompt: 'P2', answer: 'A2', analysis: 'X2' },
            { id: 3, prompt: 'P3', answer: 'A3', analysis: 'X3' },
            { prompt: 'P4', answer: 'A4', analysis: 'X4' },
          ],
        },
      ],
    };
    const { warnings } = normalizeRawMaterial(raw);
    expect(warnings).toEqual([]);
    expect(raw.blocks[0]?.id).toBe(7);
    expect(raw.blocks[0]?.items[0]?.number).toBe(21);
    expect('id' in raw.blocks[0]!.items[0]!).toBe(false);

    const material = parseMaterial(raw);
    const block = firstBlock(material);
    if (block.type !== 'sentence_drill') throw new Error('expected sentence_drill');
    expect(block.id).toBe('7');
    expect(block.items.map((item) => item.id)).toEqual(['21', 'd2', '3', '4']);
    expect(block.items.map((item) => item.number)).toEqual(['21', '22', '3', '4']);
    expect(block.items[0]?.knowledgeTag).toBe('other');
    for (const item of block.items) {
      expect(typeof item.id).toBe('string');
      expect(typeof item.number).toBe('string');
    }
  });

  it('degrades an unknown sentence_drill knowledgeTag to other with a warning', () => {
    const raw = {
      id: 'm3',
      title: '单句',
      blocks: [
        {
          id: 'b1',
          type: 'sentence_drill',
          title: '单句块',
          items: [
            {
              id: 'd1',
              number: 21,
              prompt: 'P1',
              answer: 'A1',
              analysis: 'X1',
              knowledgeTag: 'unknown_tag',
            },
          ],
        },
      ],
    };
    const { warnings } = normalizeRawMaterial(raw);
    expect(warnings).toEqual([
      '第 21 题未知考点 "unknown_tag" 已自动归类为“其他”',
    ]);
    const block = firstBlock(parseMaterial(raw));
    if (block.type !== 'sentence_drill') throw new Error('expected sentence_drill');
    expect(block.items[0]?.knowledgeTag).toBe('other');
  });

  it('normalizes a combined v0.3 material into a schema-valid Material', () => {
    const raw = {
      id: 'm4',
      title: 'v0.3 综合',
      sourceType: 'custom',
      tags: ['泛读', '写作'],
      contextVocab: [{ word: 'Wetlands', contextMeaning: '湿地' }],
      blocks: [
        {
          id: 1,
          type: 'pure_reading',
          title: '泛读',
          paragraphs: [{ en: 'Wetlands matter.' }],
          complexSentences: [
            { sentence: 'Wetlands matter.', coreClause: 'Wetlands matter.', zh: '湿地很重要。' },
          ],
        },
        {
          id: 2,
          type: 'sentence_drill',
          title: '单句',
          items: [
            { number: 21, prompt: 'Translate.', answer: '译文', analysis: '解析' },
          ],
        },
        {
          id: 3,
          type: 'writing_lab',
          title: '写作',
          genre: 'applied',
          promptText: 'Write a letter.',
          scaffoldingSteps: [{ title: '审题', detail: '明确文体' }],
          sampleBasic: 'Basic sample.',
          sampleAdvanced: 'Advanced sample.',
          themeTags: ['environment'],
        },
      ],
    };
    const { warnings } = normalizeRawMaterial(raw);
    expect(warnings).toEqual([]);
    const material = parseMaterial(raw);
    expect(material.blocks.map((block) => block.type)).toEqual([
      'pure_reading',
      'sentence_drill',
      'writing_lab',
    ]);
    expect(material.blocks.map((block) => block.id)).toEqual(['1', '2', '3']);
    const writing = material.blocks[2];
    if (writing?.type !== 'writing_lab') throw new Error('expected writing_lab');
    expect(writing.themeTags).toEqual(['environment']);
    expect(writing.scaffoldingSteps[0]?.title).toBe('审题');
    expect(material.contextVocab[0]?.lemma).toBe('wetlands');
  });
});
