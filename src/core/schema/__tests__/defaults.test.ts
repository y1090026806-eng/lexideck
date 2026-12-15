import { describe, expect, it } from 'vitest';
import { MaterialSchema, PureReadingBlockSchema } from '../index';

const COMPLEX_SENTENCE = {
  id: 'cs1',
  sentence: 'Not until the speech ended did he relax.',
  coreClause: 'he relax(ed)',
  zh: '直到演讲结束他才放松下来。',
} as const;

describe('complexSentences.modifiers 默认值补强', () => {
  it('complexSentences 未提供 modifiers 时补为 []', () => {
    const parsed = PureReadingBlockSchema.parse({
      type: 'pure_reading',
      id: 'b1',
      title: '阅读',
      paragraphs: [{ id: 'p1', en: 'Text.' }],
      complexSentences: [COMPLEX_SENTENCE],
    });

    expect(parsed.complexSentences[0]?.modifiers).toEqual([]);
    expect(parsed.structureNodes).toEqual([]);
    expect(parsed.keyExpressions).toEqual([]);
  });

  it('MaterialSchema 内嵌纯阅读块同样补齐 modifiers 默认值', () => {
    const now = 1_700_000_000_000;
    const material = MaterialSchema.parse({
      id: 'm1',
      title: '周测',
      blocks: [
        {
          type: 'pure_reading',
          id: 'b1',
          title: '阅读',
          paragraphs: [{ id: 'p1', en: 'Text.' }],
          complexSentences: [COMPLEX_SENTENCE],
        },
      ],
      createdAt: now,
      updatedAt: now,
    });

    const block = material.blocks[0];
    if (block?.type !== 'pure_reading') {
      throw new Error('expected pure_reading block');
    }
    expect(block.complexSentences[0]?.modifiers).toEqual([]);
  });
});
