import { describe, expect, it } from 'vitest';
import type { Material } from '../../../schema/material';
import { material as fixtureMaterial } from '../../../../blocks/__tests__/fixtures';
import { collectMaterialWarnings, parseAiMaterial } from '../json-repair';

function cloneFixture(): Material {
  return JSON.parse(JSON.stringify(fixtureMaterial)) as Material;
}

function gapBlockOf(material: Material) {
  const block = material.blocks.find((item) => item.type === 'gap_matching');
  if (block === undefined || block.type !== 'gap_matching') throw new Error('fixture 缺少 gap_matching 块');
  return block;
}

function readingBlockOf(material: Material) {
  const block = material.blocks.find((item) => item.type === 'reading_mcq');
  if (block === undefined || block.type !== 'reading_mcq') throw new Error('fixture 缺少 reading_mcq 块');
  return block;
}

describe('collectMaterialWarnings', () => {
  it('合法 fixture 资料零告警且不修改入参', () => {
    const material = cloneFixture();
    const before = JSON.stringify(material);
    expect(collectMaterialWarnings(material)).toEqual([]);
    expect(JSON.stringify(material)).toBe(before);
  });

  it('七选五答案不在选项 label 中时告警，含题号、gap id 与非法答案', () => {
    const material = cloneFixture();
    const gap = gapBlockOf(material).gaps[0];
    if (gap === undefined) throw new Error('fixture 缺少 gap');
    gap.answer = 'Z';
    const warnings = collectMaterialWarnings(material);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain(`第 ${gap.number} 题`);
    expect(warnings[0]).toContain(gap.id);
    expect(warnings[0]).toContain('"Z"');
    expect(warnings[0]).toContain('选项 label');
  });

  it('七选五答案前后空白按 trim 后匹配，不误报', () => {
    const material = cloneFixture();
    const gap = gapBlockOf(material).gaps[0];
    if (gap === undefined) throw new Error('fixture 缺少 gap');
    gap.answer = ` ${gap.answer} `;
    expect(collectMaterialWarnings(material)).toEqual([]);
  });

  it('七选五答案大小写敏感：小写 label 不匹配时告警', () => {
    const material = cloneFixture();
    const gap = gapBlockOf(material).gaps[0];
    if (gap === undefined) throw new Error('fixture 缺少 gap');
    gap.answer = gap.answer.toLowerCase();
    const warnings = collectMaterialWarnings(material);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain(`"${gap.answer}"`);
  });

  it('多个空答案非法时逐条告警', () => {
    const material = cloneFixture();
    const gaps = gapBlockOf(material).gaps;
    const first = gaps[0];
    const second = gaps[1];
    if (first === undefined || second === undefined) throw new Error('fixture 缺少 gap');
    first.answer = 'Z';
    second.answer = 'Y';
    const warnings = collectMaterialWarnings(material);
    expect(warnings).toHaveLength(2);
    expect(warnings[0]).toContain(first.id);
    expect(warnings[1]).toContain(second.id);
  });

  it('阅读题 evidenceAnchorId 在段落 anchors 中找不到时告警', () => {
    const material = cloneFixture();
    const question = readingBlockOf(material).questions[0];
    if (question === undefined) throw new Error('fixture 缺少题目');
    question.evidenceAnchorId = 'anchor-missing';
    const warnings = collectMaterialWarnings(material);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain(`第 ${question.number} 题`);
    expect(warnings[0]).toContain(question.id);
    expect(warnings[0]).toContain('anchor-missing');
    expect(warnings[0]).toContain('evidenceAnchorId');
  });

  it('evidenceAnchorId 指向任一已存在锚点时零告警，未设置时不告警', () => {
    const material = cloneFixture();
    const reading = readingBlockOf(material);
    const last = reading.questions[reading.questions.length - 1];
    if (last === undefined) throw new Error('fixture 缺少题目');
    expect(last.evidenceAnchorId).toBeUndefined();
    last.evidenceAnchorId = 'anchor-q3';
    expect(collectMaterialWarnings(material)).toEqual([]);
  });

  it('无七选五/阅读块的资料零告警', () => {
    const material = cloneFixture();
    material.blocks = material.blocks.filter(
      (block) => block.type !== 'gap_matching' && block.type !== 'reading_mcq',
    );
    expect(collectMaterialWarnings(material)).toEqual([]);
  });
});

describe('parseAiMaterial 的 warnings 集成', () => {
  it('结构合法但内容可疑时仍成功导入，并同时返回两类告警', () => {
    const material = cloneFixture();
    const gap = gapBlockOf(material).gaps[0];
    if (gap === undefined) throw new Error('fixture 缺少 gap');
    gap.answer = 'Z';
    const question = readingBlockOf(material).questions[0];
    if (question === undefined) throw new Error('fixture 缺少题目');
    question.evidenceAnchorId = 'anchor-missing';
    const result = parseAiMaterial(JSON.stringify(material));
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('预期解析成功');
    expect(result.material).toEqual(material);
    expect(result.warnings).toHaveLength(2);
    expect(result.warnings.some((warning) => warning.includes('"Z"'))).toBe(true);
    expect(result.warnings.some((warning) => warning.includes('anchor-missing'))).toBe(true);
  });
});
