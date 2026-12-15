import { describe, expect, it } from 'vitest';
import type {
  KnowledgeStat,
  SavedSentenceItem,
  VocabPainPoint,
} from '../../analytics/memory-engine';
import { buildMicroQuiz, buildVariationPrompt } from '../micro-quiz';
import { buildHandoutFileName, buildStandalonePrintHtml } from '../handout-html';

function makePoints(): VocabPainPoint[] {
  return [
    {
      lemma: 'feel',
      word: 'felt',
      totalClicks: 4,
      flaggedAsTricky: true,
      latestContextMeaning: '感到；觉得',
      history: [
        {
          materialId: 'm1',
          materialTitle: 'Reading 1',
          sentence: 'She felt nervous before the speech.',
          createdAt: 2000,
          contextMeaning: '感到；觉得',
        },
        {
          materialId: 'm0',
          materialTitle: 'Old Material',
          sentence: 'She felt tired yesterday.',
          createdAt: 1000,
        },
      ],
    },
    {
      lemma: 'achieve',
      word: 'achieve',
      totalClicks: 2,
      flaggedAsTricky: false,
      latestContextMeaning: '',
      history: [
        {
          materialId: 'm1',
          materialTitle: 'Reading 1',
          sentence: 'Hard work helps you achieve your goals.',
          createdAt: 1500,
          contextMeaning: '实现；达到',
        },
      ],
    },
  ];
}

const clauses: KnowledgeStat = {
  knowledgeTag: 'grammar_clause',
  total: 6,
  critical: 2,
  warning: 2,
  mastered: 2,
  riskScore: 3.1,
};

const readingDetail: KnowledgeStat = {
  knowledgeTag: 'reading_detail',
  total: 5,
  critical: 1,
  warning: 0,
  mastered: 4,
  riskScore: 1.2,
};

const masteredOnly: KnowledgeStat = {
  knowledgeTag: 'other',
  total: 4,
  critical: 0,
  warning: 0,
  mastered: 4,
  riskScore: 9,
};

describe('buildMicroQuiz', () => {
  it('空数据兜底：返回空微测且不崩溃', () => {
    const quiz = buildMicroQuiz({
      className: '高一(3)班',
      vocabPainPoints: [],
      generatedAt: new Date('2026-03-01T08:00:00Z'),
    });

    expect(quiz.title).toBe('高一(3)班 · 早读 5 分钟过关微测');
    expect(quiz.isEmpty).toBe(true);
    expect(quiz.hasSentenceSection).toBe(false);
    expect(quiz.contextItems).toEqual([]);
    expect(quiz.spellingItems).toEqual([]);
    expect(quiz.sentenceItems).toEqual([]);
    expect(quiz.answers).toEqual({ contextMeaning: [], spelling: [], sentences: [] });
    expect(quiz.knowledgeFocus).toEqual([]);
  });

  it('生成语境释义、首字母拼写、长难句与参考答案', () => {
    const saved: SavedSentenceItem = {
      id: 's1',
      classId: 'c1',
      materialId: 'm1',
      materialTitle: 'Reading 1',
      sentence: 'Not until the speech ended did he relax.',
      zh: '直到演讲结束他才放松下来。',
      grammarNote: 'not until 倒装',
      themeTags: ['倒装'],
      createdAt: 2000,
    };

    const quiz = buildMicroQuiz({
      className: '高一(3)班',
      vocabPainPoints: makePoints(),
      savedSentences: [saved],
      knowledgeStats: [clauses, masteredOnly, readingDetail],
      generatedAt: 1_700_000_000_000,
    });

    expect(quiz.isEmpty).toBe(false);
    expect(quiz.generatedAt).toBe(1_700_000_000_000);
    expect(quiz.contextItems).toHaveLength(2);

    const first = quiz.contextItems[0];
    expect(first).toBeDefined();
    if (first === undefined) return;
    expect(first.word).toBe('felt');
    expect(first.meaning).toBe('感到；觉得');
    expect(first.sourceSentence).toBe('She felt nervous before the speech.');
    expect(first.sourceMaterialTitle).toBe('Reading 1');
    expect(first.segments).toContainEqual({ text: 'felt', highlight: true });

    const second = quiz.contextItems[1];
    expect(second).toBeDefined();
    if (second === undefined) return;
    // latestContextMeaning 为空时回退历史记录的语境义。
    expect(second.meaning).toBe('实现；达到');

    expect(quiz.spellingItems).toHaveLength(2);
    expect(quiz.spellingItems[0]?.firstLetter).toBe('f');
    expect(quiz.spellingItems[0]?.masked).toBe('f_____');
    expect(quiz.spellingItems[1]?.masked).toBe('a______');

    expect(quiz.hasSentenceSection).toBe(true);
    expect(quiz.sentenceItems[0]?.sentence).toBe('Not until the speech ended did he relax.');
    expect(quiz.sentenceItems[0]?.zh).toBe('直到演讲结束他才放松下来。');

    expect(quiz.answers.contextMeaning[0]).toEqual({
      lemma: 'feel',
      word: 'felt',
      meaning: '感到；觉得',
    });
    expect(quiz.answers.spelling[0]).toEqual({ lemma: 'feel', word: 'felt' });
    expect(quiz.answers.sentences[0]).toEqual({
      id: 's1',
      sentence: 'Not until the speech ended did he relax.',
      zh: '直到演讲结束他才放松下来。',
    });

    // 只保留有红/黄错题的考点，按风险分降序。
    expect(quiz.knowledgeFocus.map((item) => item.knowledgeTag)).toEqual([
      'grammar_clause',
      'reading_detail',
    ]);
  });
});

describe('buildVariationPrompt', () => {
  it('包含所选卡壳词、薄弱考点与可导回 LexiDeck 的 JSON 约束', () => {
    const prompt = buildVariationPrompt({
      className: '高一(3)班',
      vocabPainPoints: makePoints().slice(0, 1),
      knowledgeStats: [clauses],
      knowledgeLabel: () => '从句薄弱',
      materialTitle: 'Reading 1',
    });

    expect(prompt).toContain('felt');
    expect(prompt).toContain('感到；觉得');
    expect(prompt).toContain('从句薄弱');
    expect(prompt).toContain('grammar_clause');
    expect(prompt).toContain('Reading 1');
    expect(prompt).toContain('```json');
    expect(prompt).toContain('inline_fill');
    expect(prompt).toContain('sentence_drill');
  });
});

describe('buildStandalonePrintHtml', () => {
  it('自带 A4 @page 样式、零外链并转义/清理危险内容', () => {
    const html = buildStandalonePrintHtml(
      '高一(3)班 · <复盘讲义>',
      [
        '<h1>错题复盘</h1>',
        '<script>alert(1)</script>',
        '<a href="https://evil.example/x" onclick="alert(2)">外部链接</a>',
        '<p style="background:url(https://evil.example/bg.png)">正文</p>',
      ].join(''),
    );

    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('@page');
    expect(html).toContain('size: A4 portrait');
    expect(html).toContain('margin: 12mm');
    expect(html).toContain('class="print-sheet"');
    expect(html).toContain('高一(3)班 · &lt;复盘讲义&gt;');

    // 零外链 / 零脚本。
    expect(html).not.toMatch(/https?:\/\//i);
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toContain('alert(1)');
    expect(html).not.toContain('alert(2)');
    expect(html).not.toContain('evil.example');
    expect(html).not.toContain('onclick="alert(2)"');
    expect(html).toContain('错题复盘');
  });

  it('离线文件名按班名与日期生成并清洗非法字符', () => {
    const name = buildHandoutFileName(
      '高一(3)班/实验',
      '复盘讲义',
      new Date(2026, 2, 1),
    );
    expect(name).toBe('高一(3)班实验-复盘讲义-20260301.html');
  });
});
