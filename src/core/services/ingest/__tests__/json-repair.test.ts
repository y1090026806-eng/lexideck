import { describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION } from '../../../schema/common';
import type { Material } from '../../../schema/material';
import { material as fixtureMaterial } from '../../../../blocks/__tests__/fixtures';
import { parseAiMaterial, repairJsonText } from '../json-repair';

const NOW = 1700000000000;

function cloneFixture(): Material {
  return JSON.parse(JSON.stringify(fixtureMaterial)) as Material;
}

/** 去掉顶层辅助字段与各 block 的 id，模拟 AI 偷懒漏字段的输出。 */
function rawWithoutAuxFields(): Record<string, unknown> {
  const clone = JSON.parse(JSON.stringify(fixtureMaterial)) as Record<string, unknown>;
  delete clone.schemaVersion;
  delete clone.id;
  delete clone.createdAt;
  delete clone.updatedAt;
  const blocks = clone.blocks;
  if (Array.isArray(blocks)) {
    for (const block of blocks as Record<string, unknown>[]) delete block.id;
  }
  return clone;
}

function sequentialFactory(prefix: string): () => string {
  let next = 0;
  return () => {
    next += 1;
    return `${prefix}-${next}`;
  };
}

type ParseResult = ReturnType<typeof parseAiMaterial>;

function expectOk(result: ParseResult) {
  if (!result.ok) throw new Error(`预期解析成功，实际失败：${result.error}`);
  return result;
}

function expectFailure(result: ParseResult) {
  if (result.ok) throw new Error('预期解析失败，实际成功');
  return result;
}

describe('repairJsonText', () => {
  it('合法 JSON 原样返回（去除首尾空白），数组形态保留', () => {
    expect(repairJsonText('  {"title":"x"}  ')).toBe('{"title":"x"}');
    expect(repairJsonText('[1, 2, 3]')).toBe('[1, 2, 3]');
  });

  it('去除 BOM', () => {
    expect(repairJsonText('\uFEFF{"title":"x"}')).toBe('{"title":"x"}');
  });

  it('合法 JSON 的字符串值含三反引号时不被误当代码块', () => {
    const raw = '{"text":"```\\nhi\\n```"}';
    expect(JSON.parse(repairJsonText(raw))).toEqual({ text: '```\nhi\n```' });
  });

  it('提取 ```json 代码块并忽略前后说明文字', () => {
    const raw = '好的，以下是结果：\n```json\n{"title":"x"}\n```\n希望对你有帮助。';
    expect(repairJsonText(raw)).toBe('{"title":"x"}');
  });

  it('提取无语言标记的代码块', () => {
    expect(repairJsonText('```\n{"title":"x"}\n```')).toBe('{"title":"x"}');
  });

  it('容忍未闭合的代码块', () => {
    expect(repairJsonText('```json\n{"title":"x"}\n')).toBe('{"title":"x"}');
  });

  it('去掉 JSON 前的开场白与后的结束语', () => {
    expect(repairJsonText('这是解析结果：\n{"title":"x"}\n以上，请查收。')).toBe('{"title":"x"}');
  });

  it('修复字符串外的尾逗号', () => {
    const raw = '{\n  "a": [1, 2,],\n  "b": {"c": 3,},\n}';
    expect(JSON.parse(repairJsonText(raw))).toEqual({ a: [1, 2], b: { c: 3 } });
  });

  it('不破坏字符串内部的逗号、括号、撇号与中文引号', () => {
    const raw = `{"title":"He said “hello”, it's fine","text":"a,} b, ] “你好”，世界"}`;
    expect(JSON.parse(repairJsonText(raw))).toEqual({
      title: "He said “hello”, it's fine",
      text: 'a,} b, ] “你好”，世界',
    });
  });

  it('字符串外的全角引号/冒号/逗号/花括号归一化为 ASCII', () => {
    const raw = '｛“title”：“测试”，“tags”：[“a”，“b”]｝';
    expect(JSON.parse(repairJsonText(raw))).toEqual({ title: '测试', tags: ['a', 'b'] });
  });

  it('全角 JSON 的尾逗号同样修复', () => {
    const raw = '｛“a”：1，“b”：[1，2，]，｝';
    expect(JSON.parse(repairJsonText(raw))).toEqual({ a: 1, b: [1, 2] });
  });

  it('字符串内的全角冒号与逗号保持原样', () => {
    const raw = '{"note":"时间：12:30，地址：北京"}';
    expect(JSON.parse(repairJsonText(raw))).toEqual({ note: '时间：12:30，地址：北京' });
  });

  it('全角引号作定界符时保留字符串内的中文引号', () => {
    const raw = '｛“title”：“他说“你好”。”｝';
    expect(JSON.parse(repairJsonText(raw))).toEqual({ title: '他说“你好”。' });
  });

  it('保留字符串内的转义引号与反斜杠', () => {
    const raw = '{"quote":"He said \\"hi\\"","path":"C:\\\\temp"}';
    expect(JSON.parse(repairJsonText(raw))).toEqual({ quote: 'He said "hi"', path: 'C:\\temp' });
  });
});

describe('parseAiMaterial 成功路径', () => {
  it('完整 fixture 资料：解析成功且无 warnings', () => {
    const result = parseAiMaterial(JSON.stringify(fixtureMaterial));
    expect(result.ok).toBe(true);
    const success = expectOk(result);
    expect(success.material).toEqual(fixtureMaterial);
    expect(success.warnings).toEqual([]);
  });

  it('容错解析 AI 的说明文字+代码块+尾逗号输出，并自动补齐辅助字段', () => {
    const inner = JSON.stringify(rawWithoutAuxFields());
    const messy = `好的，以下为解析结果：\n\`\`\`json\n${inner.slice(0, -1)},\n}\n\`\`\`\n请核对后使用。`;
    const result = parseAiMaterial(messy, { now: NOW, idFactory: sequentialFactory('fixed') });
    const success = expectOk(result);
    expect(success.warnings).toEqual([]);
    const expected = cloneFixture();
    expected.id = 'fixed-1';
    expected.createdAt = NOW;
    expected.updatedAt = NOW;
    expected.blocks.forEach((block, index) => {
      block.id = `fixed-${index + 2}`;
    });
    expect(success.material).toEqual(expected);
    expect(success.material.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
  });

  it('缺省 options：默认短 id 唯一且 created/updated 取当前时间', () => {
    const before = Date.now();
    const result = parseAiMaterial(JSON.stringify(rawWithoutAuxFields()));
    const after = Date.now();
    const { material } = expectOk(result);
    expect(material.id).toMatch(/^mat-/);
    expect(material.id).not.toBe(fixtureMaterial.id);
    const ids = [material.id, ...material.blocks.map((block) => block.id)];
    expect(new Set(ids).size).toBe(ids.length);
    for (const block of material.blocks) expect(block.id).toMatch(/^block-/);
    expect(material.createdAt).toBeGreaterThanOrEqual(before);
    expect(material.createdAt).toBeLessThanOrEqual(after);
    expect(material.updatedAt).toBe(material.createdAt);
    expect(material.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(material.title).toBe(fixtureMaterial.title);
    expect(material.sourceType).toBe(fixtureMaterial.sourceType);
    expect(material.blocks.map((block) => block.type)).toEqual(
      fixtureMaterial.blocks.map((block) => block.type),
    );
  });

  it('不覆盖已有 id，仅对缺失 id 的 block 调用 idFactory', () => {
    const raw = rawWithoutAuxFields();
    raw.id = 'keep-material';
    const blocks = raw.blocks as Record<string, unknown>[];
    const firstBlock = blocks[0];
    if (firstBlock === undefined) throw new Error('fixture 缺少 block');
    firstBlock.id = 'keep-block';
    let calls = 0;
    const result = parseAiMaterial(JSON.stringify(raw), {
      now: NOW,
      idFactory: () => {
        calls += 1;
        return `gen-${calls}`;
      },
    });
    const { material } = expectOk(result);
    expect(material.id).toBe('keep-material');
    expect(material.blocks[0]?.id).toBe('keep-block');
    expect(material.blocks.slice(1).map((block) => block.id)).toEqual(
      Array.from({ length: blocks.length - 1 }, (_, index) => `gen-${index + 1}`),
    );
    expect(calls).toBe(blocks.length - 1);
  });

  it('idFactory 返回值冲突时追加后缀保证整份资料 id 唯一', () => {
    const result = parseAiMaterial(JSON.stringify(rawWithoutAuxFields()), {
      now: NOW,
      idFactory: () => 'same',
    });
    const { material } = expectOk(result);
    const ids = [material.id, ...material.blocks.map((block) => block.id)];
    expect(ids).toEqual(['same', ...material.blocks.map((_, index) => `same-${index + 2}`)]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('parseAiMaterial 失败路径', () => {
  it('找不到 JSON 对象时返回中文错误与空 fieldErrors', () => {
    const expected = { ok: false, error: '未找到有效的 JSON 对象', fieldErrors: [] };
    expect(parseAiMaterial('这是一段普通文字，没有花括号。')).toEqual(expected);
    expect(parseAiMaterial('')).toEqual(expected);
  });

  it('JSON 语法错误时返回原始错误信息', () => {
    const failure = expectFailure(parseAiMaterial('{"title": "x" "blocks": []}'));
    expect(failure.error).toMatch(/^JSON 语法错误：/);
    expect(failure.fieldErrors).toEqual([]);
  });

  it('代码块内 JSON 不完整时返回语法错误', () => {
    const failure = expectFailure(parseAiMaterial('```json\n{"title": \n```'));
    expect(failure.error).toMatch(/^JSON 语法错误：/);
    expect(failure.fieldErrors).toEqual([]);
  });

  it('数组与原始值返回 导入内容必须是一个 JSON 对象', () => {
    for (const raw of ['[1, 2, 3]', '```json\n[{"title":"x"}]\n```', 'null', '42', '"text"', 'true']) {
      expect(parseAiMaterial(raw), raw).toEqual({
        ok: false,
        error: '导入内容必须是一个 JSON 对象',
        fieldErrors: [],
      });
    }
  });

  it('空对象缺少必填字段时汇总字段错误', () => {
    const failure = expectFailure(parseAiMaterial('{}'));
    expect(failure.error.startsWith('校验失败：')).toBe(true);
    expect(failure.fieldErrors).toEqual(['title: Required', 'blocks: Required']);
    expect(failure.error).toContain('title: Required');
    expect(failure.error).toContain('blocks: Required');
  });

  it('嵌套字段缺失时字段错误包含 Zod 路径', () => {
    const raw = rawWithoutAuxFields();
    const blocks = raw.blocks as Record<string, unknown>[];
    const reading = blocks[0];
    if (reading === undefined) throw new Error('fixture 缺少 reading_mcq 块');
    const questions = reading.questions as Record<string, unknown>[];
    const firstQuestion = questions[0];
    if (firstQuestion === undefined) throw new Error('fixture 缺少题目');
    delete firstQuestion.answer;
    const failure = expectFailure(parseAiMaterial(JSON.stringify(raw), { now: NOW }));
    expect(failure.fieldErrors).toContain('blocks.0.questions.0.answer: Required');
    expect(failure.error).toContain('blocks.0.questions.0.answer: Required');
  });

  it('blocks 不是数组时交给 Zod 报告错误', () => {
    const failure = expectFailure(parseAiMaterial('{"title": "x", "blocks": "oops"}', { now: NOW }));
    expect(failure.fieldErrors.some((item) => item.startsWith('blocks:'))).toBe(true);
    expect(failure.error.startsWith('校验失败：')).toBe(true);
  });
});
