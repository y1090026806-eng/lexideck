import { describe, expect, it } from 'vitest';
import { MaterialSchema } from '../../../schema/material';
import { normalizeRawMaterial } from '../json-normalize';
import { parseAiMaterial } from '../json-repair';
import {
  asRecord,
  blockOf,
  expectOk,
  listeningBlockOf,
  listeningMaterial,
  listeningQuestion,
  listeningSegment,
  NOW,
  segmentsOf,
  type Item,
} from './normalize-helpers';

describe('normalizeRawMaterial：listening_sync 边界与校验安全', () => {
  it('startSec/endSec：数值字符串转数字，空串/非数字/负数/Infinity 剥离并逐项告警，缺省保持可选', () => {
    const raw = listeningMaterial([
      listeningSegment({ id: 's1', startSec: ' 12 ', endSec: '45.5', questions: [] }),
      listeningSegment({ id: 's2', startSec: 'abc', endSec: '', questions: [] }),
      listeningSegment({ id: 's3', startSec: '-3', endSec: 'Infinity', questions: [] }),
      listeningSegment({ id: 's4', questions: [] }),
      listeningSegment({ id: 's5', startSec: '0', endSec: 30, questions: [] }),
      listeningSegment({ id: 's6', startSec: -5, endSec: '12abc', questions: [] }),
    ]);
    const { normalized, warnings } = normalizeRawMaterial(raw);
    const segments = segmentsOf(asRecord(normalized));
    expect(segments[0]).toMatchObject({ startSec: 12, endSec: 45.5 });
    expect(segments[1]).not.toHaveProperty('startSec');
    expect(segments[1]).not.toHaveProperty('endSec');
    expect(segments[2]).not.toHaveProperty('startSec');
    expect(segments[2]).not.toHaveProperty('endSec');
    expect(segments[3]).not.toHaveProperty('startSec');
    expect(segments[3]).not.toHaveProperty('endSec');
    expect(segments[4]).toMatchObject({ startSec: 0, endSec: 30 });
    expect(segments[5]).not.toHaveProperty('startSec');
    expect(segments[5]).not.toHaveProperty('endSec');
    expect(warnings).toEqual([
      '听力第 2 段 startSec "abc" 不是有效秒数，已自动忽略',
      '听力第 2 段 endSec "" 不是有效秒数，已自动忽略',
      '听力第 3 段 startSec "-3" 不是有效秒数，已自动忽略',
      '听力第 3 段 endSec "Infinity" 不是有效秒数，已自动忽略',
      '听力第 6 段 startSec -5 不是有效秒数，已自动忽略',
      '听力第 6 段 endSec "12abc" 不是有效秒数，已自动忽略',
    ]);
    const result = expectOk(parseAiMaterial(JSON.stringify(raw), { now: NOW }));
    expect(result.warnings).toEqual(warnings);
    const block = listeningBlockOf(result);
    expect(block.segments[1]).not.toHaveProperty('startSec');
    expect(block.segments[3]).not.toHaveProperty('endSec');
    expect(block.segments[4]?.startSec).toBe(0);
    expect(block.segments[4]?.endSec).toBe(30);
  });

  it('综合载荷：段 id/题目 id 补全、时间剥离与考点降级按段→题→考点顺序输出 warning', () => {
    const raw = listeningMaterial([
      listeningSegment({
        id: '   ',
        startSec: '0',
        endSec: 'late',
        questions: [
          listeningQuestion({
            id: undefined,
            number: 21,
            options: ['A. Monday.', 'B. Tuesday.'],
            knowledgeTag: 'listening_weird',
          }),
          listeningQuestion({ id: 'q2', number: '22', knowledgeTag: 'listening_inference' }),
        ],
      }),
      listeningSegment({
        id: undefined,
        startSec: '90',
        endSec: 120,
        questions: [
          {
            number: 23,
            stem: 'Q3',
            options: ['A. Friday.', 'B. Monday.'],
            answer: 'A',
            analysis: 'a',
            evidenceQuote: 'On Friday.',
          },
        ],
      }),
    ]);
    const result = expectOk(parseAiMaterial(JSON.stringify(raw), { now: NOW }));
    expect(result.warnings).toEqual([
      '听力第 1 段缺少 id，已自动补全为 "seg-1"',
      '听力第 1 段 endSec "late" 不是有效秒数，已自动忽略',
      '听力第 1 段第 1 题缺少 id，已自动补全为 "21"',
      '听力第 2 段缺少 id，已自动补全为 "seg-2"',
      '听力第 2 段第 1 题缺少 id，已自动补全为 "23"',
      '第 21 题未知考点 "listening_weird" 已自动归类为“其他”',
    ]);
    const block = listeningBlockOf(result);
    expect(block.segments.map((item) => item.id)).toEqual(['seg-1', 'seg-2']);
    const first = block.segments[0];
    if (!first) throw new Error('预期第一段');
    expect(first.startSec).toBe(0);
    expect(first).not.toHaveProperty('endSec');
    expect(first.questions.map((item) => [item.id, item.number])).toEqual([
      ['21', '21'],
      ['q2', '22'],
    ]);
    expect(first.questions[0]?.options).toEqual([
      { label: 'A', text: 'Monday.' },
      { label: 'B', text: 'Tuesday.' },
    ]);
    expect(first.questions[0]?.knowledgeTag).toBe('other');
    expect(first.questions[1]?.knowledgeTag).toBe('listening_inference');
    const second = block.segments[1];
    if (!second) throw new Error('预期第二段');
    expect(second).toMatchObject({ startSec: 90, endSec: 120 });
    expect(second.questions[0]?.id).toBe('23');
    expect(second.questions[0]?.number).toBe('23');
    expect(second.questions[0]?.options).toEqual([
      { label: 'A', text: 'Friday.' },
      { label: 'B', text: 'Monday.' },
    ]);
    expect(second.questions[0]?.evidenceQuote).toBe('On Friday.');
    expect(MaterialSchema.safeParse(result.material).success).toBe(true);
  });

  it('核心字段缺失仍校验失败：缺 segments、缺 transcriptEn、缺题目 number 不被补全掩盖', () => {
    const missingSegments = parseAiMaterial(
      JSON.stringify({
        title: '缺 segments',
        blocks: [{ id: 'b', type: 'listening_sync', title: '听力' }],
      }),
      { now: NOW },
    );
    expect(missingSegments.ok).toBe(false);
    if (missingSegments.ok) throw new Error('预期校验失败');
    expect(missingSegments.fieldErrors).toContain('blocks.0.segments: Required');

    const missingTranscript = parseAiMaterial(
      JSON.stringify(
        listeningMaterial([
          { id: 's1', label: 'S1', transcriptEn: null, questions: [] },
        ]),
      ),
      { now: NOW },
    );
    expect(missingTranscript.ok).toBe(false);
    if (missingTranscript.ok) throw new Error('预期校验失败');
    expect(missingTranscript.fieldErrors).toContain('blocks.0.segments.0.transcriptEn: Required');

    const missingNumber = parseAiMaterial(
      JSON.stringify(
        listeningMaterial([
          listeningSegment({
            questions: [
              { stem: 'Q', options: [{ label: 'A', text: 'x' }], answer: 'A', analysis: 'a' },
            ],
          }),
        ]),
      ),
      { now: NOW },
    );
    expect(missingNumber.ok).toBe(false);
    if (missingNumber.ok) throw new Error('预期校验失败');
    expect(missingNumber.fieldErrors).toContain(
      'blocks.0.segments.0.questions.0.number: Required',
    );
  });

  it('防御性处理：非 listening_sync 块若带 segments 数组，同样补段 id 与剥离非法时间', () => {
    const raw = {
      title: '防御性 segments',
      blocks: [
        {
          id: 'b',
          type: 'pure_reading',
          title: '阅读',
          paragraphs: [],
          segments: [{ label: 'S1', startSec: 'bad', transcriptEn: 'x', questions: [] }],
        },
      ],
    };
    const { normalized, warnings } = normalizeRawMaterial(raw);
    const block = blockOf(asRecord(normalized));
    const segments = block.segments as Item[];
    expect(segments[0]?.id).toBe('seg-1');
    expect(segments[0]).not.toHaveProperty('startSec');
    expect(warnings).toEqual([
      '听力第 1 段缺少 id，已自动补全为 "seg-1"',
      '听力第 1 段 startSec "bad" 不是有效秒数，已自动忽略',
    ]);
  });
});
