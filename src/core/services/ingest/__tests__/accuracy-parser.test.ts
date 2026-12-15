import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ACCURACY_THRESHOLDS,
  classifyAccuracy,
  parseAccuracyPaste,
  parseAccuracyText,
  type AccuracyRow,
  type AccuracyThresholds,
} from '../accuracy-parser';

function row(questionNumber: string, accuracyRate: number, difficulty: AccuracyRow['difficulty']): AccuracyRow {
  return { questionNumber, accuracyRate, difficulty };
}

describe('classifyAccuracy', () => {
  it('默认阈值分档边界：49.9 critical / 50 warning / 75 warning / 75.1 mastered', () => {
    expect(classifyAccuracy(49.9)).toBe('critical');
    expect(classifyAccuracy(50)).toBe('warning');
    expect(classifyAccuracy(75)).toBe('warning');
    expect(classifyAccuracy(75.1)).toBe('mastered');
  });

  it('0 与 100 端点', () => {
    expect(classifyAccuracy(0)).toBe('critical');
    expect(classifyAccuracy(100)).toBe('mastered');
  });

  it('默认阈值常量固定为 50 / 75', () => {
    expect(DEFAULT_ACCURACY_THRESHOLDS).toEqual({ criticalBelow: 50, masteredAbove: 75 });
  });

  it('支持自定义阈值', () => {
    const thresholds: AccuracyThresholds = { criticalBelow: 30, masteredAbove: 60 };
    expect(classifyAccuracy(29.9, thresholds)).toBe('critical');
    expect(classifyAccuracy(30, thresholds)).toBe('warning');
    expect(classifyAccuracy(60, thresholds)).toBe('warning');
    expect(classifyAccuracy(60.1, thresholds)).toBe('mastered');
  });
});

describe('parseAccuracyText 格式解析', () => {
  const cases: Array<{ input: string; expected: AccuracyRow[] }> = [
    { input: '21 45%', expected: [row('21', 45, 'critical')] },
    { input: '21: 68.5', expected: [row('21', 68.5, 'warning')] },
    { input: '21题\t82%', expected: [row('21', 82, 'mastered')] },
    { input: '21. 35', expected: [row('21', 35, 'critical')] },
    { input: '21：45％', expected: [row('21', 45, 'critical')] },
    { input: '第21题 45%', expected: [row('21', 45, 'critical')] },
    { input: '21\t45%', expected: [row('21', 45, 'critical')] },
    { input: '21, 45%', expected: [row('21', 45, 'critical')] },
    { input: '21 45', expected: [row('21', 45, 'critical')] },
    {
      input: '21:45% 22:80%',
      expected: [row('21', 45, 'critical'), row('22', 80, 'mastered')],
    },
    {
      input: '21：45％ 22：80％',
      expected: [row('21', 45, 'critical'), row('22', 80, 'mastered')],
    },
    {
      input: '２１：４５％ ２２：８０％',
      expected: [row('21', 45, 'critical'), row('22', 80, 'mastered')],
    },
  ];

  for (const { input, expected } of cases) {
    it(`解析 ${JSON.stringify(input)}`, () => {
      expect(parseAccuracyText(input)).toEqual(expected);
    });
  }

  it('跳过表头并解析制表符表格', () => {
    const text = '题号\t得分率\n21\t45%\n22\t80%\n23\t12';
    expect(parseAccuracyText(text)).toEqual([
      row('21', 45, 'critical'),
      row('22', 80, 'mastered'),
      row('23', 12, 'critical'),
    ]);
  });

  it('行尾多余列只取第一对', () => {
    expect(parseAccuracyText('21\t45%\t12')).toEqual([row('21', 45, 'critical')]);
  });

  it('忽略非配对噪音行与行首列表符号', () => {
    const text = '本次考试共 20 题\n请认真订正\n21 45%\n总评：良好';
    expect(parseAccuracyText(text)).toEqual([row('21', 45, 'critical')]);
  });

  it('同题号保留最后一次数值，顺序按首次出现', () => {
    const text = '21 45%\n22 80%\n21 60%\n23 76%';
    expect(parseAccuracyText(text)).toEqual([
      row('21', 60, 'warning'),
      row('22', 80, 'mastered'),
      row('23', 76, 'mastered'),
    ]);
  });

  it('解析小数的分档边界', () => {
    const text = '21 49.9\n22 50\n23 75\n24 75.1\n25 0\n26 100';
    expect(parseAccuracyText(text)).toEqual([
      row('21', 49.9, 'critical'),
      row('22', 50, 'warning'),
      row('23', 75, 'warning'),
      row('24', 75.1, 'mastered'),
      row('25', 0, 'critical'),
      row('26', 100, 'mastered'),
    ]);
  });

  it('跳过越界与无法解析的得分率', () => {
    const text = '21 120%\n22 45%\n23 100.1\n24 -5%\n25 0\n26 100\n27 无效';
    expect(parseAccuracyText(text)).toEqual([
      row('22', 45, 'critical'),
      row('25', 0, 'critical'),
      row('26', 100, 'mastered'),
    ]);
  });

  it('忽略题号区间与度数式小数，不误拆', () => {
    expect(parseAccuracyText('21-25 45%\n68.5')).toEqual([]);
  });

  it('空文本与纯噪音返回空数组', () => {
    expect(parseAccuracyText('')).toEqual([]);
    expect(parseAccuracyText('   \n\t\n')).toEqual([]);
    expect(parseAccuracyText('本次考试平均分 68.5 分，及格率 90%')).toEqual([]);
  });

  it('支持自定义阈值', () => {
    const thresholds: AccuracyThresholds = { criticalBelow: 30, masteredAbove: 60 };
    expect(parseAccuracyText('21 25\n22 30\n23 60\n24 61', thresholds)).toEqual([
      row('21', 25, 'critical'),
      row('22', 30, 'warning'),
      row('23', 60, 'warning'),
      row('24', 61, 'mastered'),
    ]);
  });

  it('parseAccuracyPaste 是 parseAccuracyText 的别名', () => {
    expect(parseAccuracyPaste).toBe(parseAccuracyText);
    expect(parseAccuracyPaste('第21题 45%')).toEqual([row('21', 45, 'critical')]);
  });
});
