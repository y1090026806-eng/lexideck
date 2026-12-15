import { describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION } from '../../../schema/common';
import type { Material } from '../../../schema/material';
import { buildQuickPasteMaterial, splitParagraphs, type QuickPasteInput } from '../quick-paste';

const NOW = 1700000000000;

function sequentialIds(): () => string {
  let next = 0;
  return () => {
    next += 1;
    return `auto-${next}`;
  };
}

function materialWith(overrides: Partial<QuickPasteInput> = {}): Material {
  return buildQuickPasteMaterial(
    {
      title: '  2026 模拟卷 阅读 A 篇  ',
      sourceType: 'exam',
      englishText: 'Paragraph one.\r\n\r\nParagraph two.\r\n\r\n\r\nParagraph three.',
      chineseText: '第一段。\n\n第二段。',
      tags: ['阅读', '模拟'],
      ...overrides,
    },
    { now: NOW, idFactory: sequentialIds() },
  );
}

describe('splitParagraphs', () => {
  it('空串与纯空白返回空数组', () => {
    expect(splitParagraphs('')).toEqual([]);
    expect(splitParagraphs('   \n\t\n  ')).toEqual([]);
  });

  it('按空行切分，兼容 CRLF 与多个连续空行', () => {
    const text = 'Paragraph one.\r\n\r\nParagraph two.\r\n\r\n\r\nParagraph three.';
    expect(splitParagraphs(text)).toEqual(['Paragraph one.', 'Paragraph two.', 'Paragraph three.']);
  });

  it('空行内含空白/制表符也视为分段', () => {
    expect(splitParagraphs('A\n\n \n\t\nB')).toEqual(['A', 'B']);
  });

  it('单段（含段内单个换行）不拆分', () => {
    expect(splitParagraphs('Single paragraph.')).toEqual(['Single paragraph.']);
    expect(splitParagraphs('Line one\nline two')).toEqual(['Line one\nline two']);
  });

  it('去除每段首尾空白', () => {
    expect(splitParagraphs('  A  \n\n  B  ')).toEqual(['A', 'B']);
  });
});

describe('buildQuickPasteMaterial', () => {
  it('30 秒建课：生成单个 reading_mcq 原文精读块，段落与译文按序映射', () => {
    const material = materialWith();
    expect(material.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(material.id).toBe('auto-1');
    expect(material.title).toBe('2026 模拟卷 阅读 A 篇');
    expect(material.sourceType).toBe('exam');
    expect(material.tags).toEqual(['阅读', '模拟']);
    expect(material.contextVocab).toEqual([]);
    expect(material.createdAt).toBe(NOW);
    expect(material.updatedAt).toBe(NOW);
    expect(material.blocks).toHaveLength(1);
    const block = material.blocks[0];
    if (block === undefined || block.type !== 'reading_mcq') throw new Error('应生成 reading_mcq 块');
    expect(block.id).toBe('auto-2');
    expect(block.title).toBe('原文精读');
    expect(block.subtitle).toBe('2026 模拟卷 阅读 A 篇');
    expect(block.questions).toEqual([]);
    expect(block.structureNodes).toEqual([]);
    expect(block.keyExpressions).toEqual([]);
    expect(block.paragraphs).toEqual([
      { id: 'p1', en: 'Paragraph one.', zh: '第一段。', anchors: [] },
      { id: 'p2', en: 'Paragraph two.', zh: '第二段。', anchors: [] },
      { id: 'p3', en: 'Paragraph three.', anchors: [] },
    ]);
    expect('zh' in (block.paragraphs[2] ?? {})).toBe(false);
  });

  it('多余的中文段落被忽略，缺少中文时省略 zh 字段', () => {
    const material = materialWith({
      englishText: 'One.\n\nTwo.',
      chineseText: '一。\n\n二。\n\n三。\n\n四。',
    });
    const block = material.blocks[0];
    if (block === undefined || block.type !== 'reading_mcq') throw new Error('应生成 reading_mcq 块');
    expect(block.paragraphs).toEqual([
      { id: 'p1', en: 'One.', zh: '一。', anchors: [] },
      { id: 'p2', en: 'Two.', zh: '二。', anchors: [] },
    ]);
    const shortZh = materialWith({ englishText: 'One.\n\nTwo.', chineseText: '一。' });
    const shortBlock = shortZh.blocks[0];
    if (shortBlock === undefined || shortBlock.type !== 'reading_mcq') throw new Error('应生成 reading_mcq 块');
    expect(shortBlock.paragraphs).toEqual([
      { id: 'p1', en: 'One.', zh: '一。', anchors: [] },
      { id: 'p2', en: 'Two.', anchors: [] },
    ]);
  });

  it('未提供中文或中文为空时不产生 zh', () => {
    for (const chineseText of [undefined, '', '  \n\n ']) {
      const material = materialWith({ englishText: 'Only English.', chineseText });
      const block = material.blocks[0];
      if (block === undefined || block.type !== 'reading_mcq') throw new Error('应生成 reading_mcq 块');
      expect(block.paragraphs).toEqual([{ id: 'p1', en: 'Only English.', anchors: [] }]);
    }
  });

  it('缺省选项：默认短 id、当前时间戳，单段英文与空 tags', () => {
    const before = Date.now();
    const material = buildQuickPasteMaterial({
      title: '  Newspaper reading  ',
      sourceType: 'newspaper',
      englishText: 'One paragraph only.',
    });
    const after = Date.now();
    expect(material.title).toBe('Newspaper reading');
    expect(material.sourceType).toBe('newspaper');
    expect(material.tags).toEqual([]);
    expect(material.createdAt).toBeGreaterThanOrEqual(before);
    expect(material.createdAt).toBeLessThanOrEqual(after);
    expect(material.updatedAt).toBe(material.createdAt);
    expect(material.id).toMatch(/^mat-[0-9a-z]+-[0-9a-z]+[0-9a-z]*$/);
    const block = material.blocks[0];
    if (block === undefined || block.type !== 'reading_mcq') throw new Error('应生成 reading_mcq 块');
    expect(block.id).toMatch(/^block-[0-9a-z]+-[0-9a-z]+[0-9a-z]*$/);
    expect(block.id).not.toBe(material.id);
    expect(block.paragraphs).toEqual([{ id: 'p1', en: 'One paragraph only.', anchors: [] }]);
  });

  it('idFactory 重复返回值时自动追加后缀保证 id 唯一', () => {
    const material = buildQuickPasteMaterial(
      { title: 'T', sourceType: 'custom', englishText: 'Body.' },
      { now: NOW, idFactory: () => 'same-id' },
    );
    const block = material.blocks[0];
    if (block === undefined) throw new Error('缺少 block');
    expect(material.id).toBe('same-id');
    expect(block.id).toBe('same-id-2');
  });

  it('透传四种 sourceType', () => {
    const sourceTypes: Material['sourceType'][] = ['newspaper', 'exam', 'workbook', 'custom'];
    for (const sourceType of sourceTypes) {
      const material = materialWith({ sourceType, englishText: 'Body.' });
      expect(material.sourceType).toBe(sourceType);
    }
  });

  it('非法 sourceType 由 Zod 抛出错误', () => {
    expect(() =>
      materialWith({ sourceType: 'podcast' as Material['sourceType'], englishText: 'Body.' }),
    ).toThrow();
  });

  it('标题为空/全空白抛出 请填写资料标题', () => {
    expect(() => materialWith({ title: '' })).toThrowError('请填写资料标题');
    expect(() => materialWith({ title: '   ' })).toThrowError('请填写资料标题');
  });

  it('英文正文为空串抛出 请粘贴英文正文', () => {
    expect(() => materialWith({ englishText: '' })).toThrowError('请粘贴英文正文');
  });

  it('英文正文只有空白时抛出 未解析到英文段落', () => {
    expect(() => materialWith({ englishText: '  \n\n \t ' })).toThrowError('未解析到英文段落');
  });
});
