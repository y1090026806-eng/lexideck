import { describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION } from '../../../schema/common';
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

describe('normalizeRawMaterial：listening_sync 听力归一化', () => {
  it('2 段 3 题完整载荷：数字 id/number 转字符串、时间字符串转数字、选项转对象、null 剥离且无 warning', () => {
    const raw = {
      title: '听力专项：校园广播',
      sourceType: 'exam',
      tags: ['听力'],
      contextVocab: [],
      blocks: [
        {
          id: 11,
          type: 'listening_sync',
          title: '听力精讲',
          segments: [
            {
              id: 101,
              label: '独白第一段',
              startSec: '12',
              endSec: '45.5',
              transcriptEn: 'You can take a short walk after class.',
              transcriptZh: '课后你可以散散步。',
              questions: [
                {
                  id: 1,
                  number: 21,
                  stem: 'What does the speaker suggest?',
                  options: ['A. Take a short walk.', 'B. Stay indoors.'],
                  answer: 'A',
                  evidenceQuote: 'You can take a short walk after class.',
                  knowledgeTag: 'listening_detail',
                  analysis: '原文明确建议课后散步。',
                },
                {
                  id: 2,
                  number: 22,
                  stem: 'How does the speaker sound?',
                  options: [
                    { label: 'A', text: 'Calm.' },
                    { label: 'B', text: 'Angry.' },
                  ],
                  answer: 'A',
                  evidenceQuote: null,
                  knowledgeTag: 'listening_inference',
                  analysis: '语气平和。',
                },
              ],
            },
            {
              id: 's2',
              label: '独白第二段',
              startSec: 60,
              endSec: '75',
              calibrated: null,
              transcriptEn: 'Remember to return the radio on Friday.',
              transcriptZh: null,
              questions: [
                {
                  id: 3,
                  number: 23,
                  stem: 'When should students return the radio?',
                  options: ['A. On Friday.', 'B. On Monday.'],
                  answer: 'A',
                  evidenceQuote: 'Remember to return the radio on Friday.',
                  knowledgeTag: 'listening_detail',
                  analysis: '原文提到周五归还。',
                },
              ],
            },
          ],
        },
      ],
    };
    const { normalized, warnings } = normalizeRawMaterial(raw);
    expect(warnings).toEqual([]);
    const normalizedBlock = blockOf(asRecord(normalized));
    expect(normalizedBlock.id).toBe('11');
    const normalizedSegments = normalizedBlock.segments as Item[];
    expect(normalizedSegments.map((item) => item.id)).toEqual(['101', 's2']);
    expect(normalizedSegments[0]?.startSec).toBe(12);
    expect(normalizedSegments[0]?.endSec).toBe(45.5);
    expect(normalizedSegments[1]?.startSec).toBe(60);
    expect(normalizedSegments[1]?.endSec).toBe(75);

    const forSchema = {
      ...asRecord(normalized),
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id: 'mat-listening',
      createdAt: NOW,
      updatedAt: NOW,
    };
    expect(MaterialSchema.safeParse(forSchema).success).toBe(true);

    const result = expectOk(parseAiMaterial(JSON.stringify(raw), { now: NOW }));
    expect(result.warnings).toEqual([]);
    const block = listeningBlockOf(result);
    expect(block.id).toBe('11');
    expect(block.audioAssetId).toBeUndefined();
    expect(block.segments).toHaveLength(2);
    const first = block.segments[0];
    if (!first) throw new Error('预期第一段');
    expect(first).toMatchObject({ id: '101', startSec: 12, endSec: 45.5, calibrated: false });
    expect(first.questions.map((item) => [item.id, item.number])).toEqual([
      ['1', '21'],
      ['2', '22'],
    ]);
    expect(first.questions[0]?.options).toEqual([
      { label: 'A', text: 'Take a short walk.' },
      { label: 'B', text: 'Stay indoors.' },
    ]);
    expect(first.questions[1]).not.toHaveProperty('evidenceQuote');
    const second = block.segments[1];
    if (!second) throw new Error('预期第二段');
    expect(second).toMatchObject({ id: 's2', startSec: 60, endSec: 75, calibrated: false });
    expect(second).not.toHaveProperty('transcriptZh');
    expect(second.questions[0]?.id).toBe('3');
    expect(second.questions[0]?.number).toBe('23');
    expect(second.questions[0]?.options).toEqual([
      { label: 'A', text: 'On Friday.' },
      { label: 'B', text: 'On Monday.' },
    ]);
  });

  it('缺失或空白的段 id 依次补 seg-1/seg-2，数字段 id 字符串化且不告警', () => {
    const raw = listeningMaterial([
      { label: '独白第一段', transcriptEn: 'First part.', questions: [] },
      { id: '   ', label: '独白第二段', transcriptEn: 'Second part.', questions: [] },
      { id: 77, label: '独白第三段', transcriptEn: 'Third part.', questions: [] },
    ]);
    const { normalized, warnings } = normalizeRawMaterial(raw);
    expect(segmentsOf(asRecord(normalized)).map((item) => item.id)).toEqual([
      'seg-1',
      'seg-2',
      '77',
    ]);
    expect(warnings).toEqual([
      '听力第 1 段缺少 id，已自动补全为 "seg-1"',
      '听力第 2 段缺少 id，已自动补全为 "seg-2"',
    ]);
    const result = expectOk(parseAiMaterial(JSON.stringify(raw), { now: NOW }));
    expect(result.warnings).toEqual(warnings);
    expect(listeningBlockOf(result).segments.map((item) => item.id)).toEqual([
      'seg-1',
      'seg-2',
      '77',
    ]);
  });

  it('题目缺失 id 时优先取 number，否则取段内序号；number 保持字符串', () => {
    const raw = listeningMaterial([
      listeningSegment({
        questions: [
          { number: 21, stem: 'Q1', options: [{ label: 'A', text: 'x' }], answer: 'A', analysis: 'a' },
          { number: '22', stem: 'Q2', options: [{ label: 'A', text: 'x' }], answer: 'A', analysis: 'a' },
          { number: '', stem: 'Q3', options: [{ label: 'A', text: 'x' }], answer: 'A', analysis: 'a' },
        ],
      }),
    ]);
    const { normalized, warnings } = normalizeRawMaterial(raw);
    const questions = segmentsOf(asRecord(normalized))[0]?.questions as Item[];
    expect(questions.map((item) => item.id)).toEqual(['21', '22', '3']);
    expect(questions.map((item) => item.number)).toEqual(['21', '22', '']);
    expect(warnings).toEqual([
      '听力第 1 段第 1 题缺少 id，已自动补全为 "21"',
      '听力第 1 段第 2 题缺少 id，已自动补全为 "22"',
      '听力第 1 段第 3 题缺少 id，已自动补全为 "3"',
    ]);
  });

  it('听力题选项字符串转对象、未知 knowledgeTag 降级 other 并告警、null 选填剥离', () => {
    const raw = listeningMaterial([
      listeningSegment({
        transcriptZh: null,
        startSec: null,
        questions: [
          listeningQuestion({
            id: 'q1',
            number: 21,
            options: ['A. Monday.', 'B. Tuesday.', 'C. Sunday.'],
            evidenceQuote: null,
            knowledgeTag: 'listening_weird',
          }),
          listeningQuestion({
            id: 'q2',
            number: 22,
            knowledgeTag: 'listening_inference',
            evidenceQuote: null,
          }),
        ],
      }),
    ]);
    const { normalized, warnings } = normalizeRawMaterial(raw);
    const seg = segmentsOf(asRecord(normalized))[0];
    if (!seg) throw new Error('预期第一段');
    expect(seg).not.toHaveProperty('transcriptZh');
    expect(seg).not.toHaveProperty('startSec');
    const questions = seg.questions as Item[];
    expect(questions[0]?.options).toEqual([
      { label: 'A', text: 'Monday.' },
      { label: 'B', text: 'Tuesday.' },
      { label: 'C', text: 'Sunday.' },
    ]);
    expect(questions[0]?.knowledgeTag).toBe('other');
    expect(questions[0]).not.toHaveProperty('evidenceQuote');
    expect(questions[1]?.knowledgeTag).toBe('listening_inference');
    expect(warnings).toEqual(['第 21 题未知考点 "listening_weird" 已自动归类为“其他”']);

    const result = expectOk(parseAiMaterial(JSON.stringify(raw), { now: NOW }));
    expect(result.warnings).toEqual(warnings);
    const parsedSeg = listeningBlockOf(result).segments[0];
    expect(parsedSeg).not.toHaveProperty('transcriptZh');
    expect(parsedSeg?.questions[0]?.options).toEqual([
      { label: 'A', text: 'Monday.' },
      { label: 'B', text: 'Tuesday.' },
      { label: 'C', text: 'Sunday.' },
    ]);
    expect(parsedSeg?.questions[0]?.knowledgeTag).toBe('other');
    expect(parsedSeg?.questions[0]).not.toHaveProperty('evidenceQuote');
  });
});
