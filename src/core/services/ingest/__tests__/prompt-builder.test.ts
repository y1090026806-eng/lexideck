import { describe, expect, it } from 'vitest';
import {
  PROMPT_PRESETS,
  buildPrompt,
  type PromptPresetId,
} from '../prompt-builder';

const PRESET_IDS: PromptPresetId[] = [
  'mixed',
  'reading',
  'gap',
  'cloze',
  'grammar',
  'listening',
  'pure_reading',
  'sentence_drill',
  'writing_lab',
];

const HARD_RULES = [
  '1. 只输出一个合法的 ```json 代码块，不要输出任何开场白或结束语。',
  '2. 原文保留完整英文，按自然段切分到 paragraphs，并补全地道自然的中文译文 zh。',
  '3. 为每道阅读题在对应段落的 anchors 中摘录精确的原文依据原句 quote，并关联 questionId。',
  '4. 在 contextVocab 中只挑选本素材中的 10-20 个高中核心重难点词、派生词或熟词生义，务必给出精准的「本文语境义 contextMeaning」，严禁机械照搬词典生僻义；lemma 必须为全小写原型。',
  '5. 每道题必须标注标准考点 knowledgeTag（枚举值：reading_detail, reading_inference, reading_main_idea, reading_vocab, reading_purpose, discourse_cohesion, vocab_context, vocab_collocation, grammar_tense, grammar_non_finite, grammar_clause, grammar_morphology, grammar_function_word, listening_detail, listening_inference, writing_structure, other）。',
  '6. 根据素材实际包含的题型自由组合 blocks（可用 type：reading_mcq / gap_matching / inline_choice / inline_fill / listening_sync / pure_reading / sentence_drill / writing_lab），素材里没有的题型不要编造。',
  '7. 七选五、完形填空、语法填空的原文空位统一使用 {{题号}} 占位（例如 {{36}}、{{41}}、{{56}}）。',
  '8. 所有题号 number 与 id 必须使用英文双引号包成字符串（如 "number": "21"），不要写裸数字。',
  '9. 没有内容的选填字段直接省略，不要输出 null。',
];

const SOURCE_PLACEHOLDER =
  '以下是需要解析的原始练习内容：\n---\n（请在此粘贴题目文字，或直接发送试卷/报纸图片与 PDF）';

describe('PROMPT_PRESETS', () => {
  it('提供 9 个预设，id 与中文标签固定且顺序稳定', () => {
    expect(PROMPT_PRESETS.map((preset) => preset.id)).toEqual(PRESET_IDS);
    expect(PROMPT_PRESETS.map((preset) => preset.label)).toEqual([
      '综合试卷/报纸',
      '阅读理解',
      '七选五',
      '完形填空',
      '语法填空',
      '听力精讲',
      '泛读精讲',
      '单句精练',
      '写作讲评',
    ]);
  });

  it('每个预设都有非空 hint，且 id/label 唯一', () => {
    for (const preset of PROMPT_PRESETS) {
      expect(preset.hint.trim()).not.toBe('');
    }
    expect(new Set(PROMPT_PRESETS.map((preset) => preset.id)).size).toBe(9);
    expect(new Set(PROMPT_PRESETS.map((preset) => preset.label)).size).toBe(9);
  });
});

describe('buildPrompt', () => {
  it('无参默认返回 mixed（综合试卷/报纸）提示词', () => {
    expect(buildPrompt()).toBe(buildPrompt('mixed'));
    expect(buildPrompt()).toContain('综合试卷/报纸');
  });

  it('9 个预设均返回非空且互不相同的提示词', () => {
    const prompts = PRESET_IDS.map((id) => buildPrompt(id));
    for (const prompt of prompts) {
      expect(prompt.trim().length).toBeGreaterThan(500);
    }
    expect(new Set(prompts).size).toBe(9);
  });

  for (const preset of PROMPT_PRESETS) {
    it(`${preset.label}：包含 9 条硬性规则、来源占位与自身标签`, () => {
      const prompt = buildPrompt(preset.id);
      expect(prompt).toContain('【输出硬性规则】');
      for (const rule of HARD_RULES) {
        expect(prompt).toContain(rule);
      }
      expect(prompt).toContain(SOURCE_PLACEHOLDER);
      expect(prompt).toContain(`【本次题型要求】\n${preset.label}：`);
    });
  }

  it('硬性规则恰好 9 条且编号连续，含字符串题号与省略 null 两条加固', () => {
    const prompt = buildPrompt('mixed');
    const rulesBlock = prompt.slice(prompt.indexOf('【输出硬性规则】'), prompt.indexOf('【JSON 结构约束】'));
    expect(rulesBlock.match(/^\d\. /gm)).toHaveLength(9);
    for (let n = 1; n <= 9; n += 1) {
      expect(rulesBlock).toContain(`\n${n}. `);
    }
    expect(rulesBlock).toContain('"number": "21"');
    expect(rulesBlock).toContain('不要写裸数字');
    expect(rulesBlock).toContain('不要输出 null');
  });

  it('JSON 结构约束覆盖顶层字段与四种核心题型字段', () => {
    const prompt = buildPrompt('mixed');
    expect(prompt).toContain('【JSON 结构约束】');
    const requiredTerms = [
      'schemaVersion',
      'title',
      'sourceType',
      'newspaper',
      'exam',
      'workbook',
      'custom',
      'tags',
      'contextVocab',
      'contextMeaning',
      'lemma',
      'baseMeaning',
      'isFamiliarWordNewMeaning',
      'blocks',
      'structureNodes',
      'keyExpressions',
      'reading_mcq',
      'paragraphs',
      'anchors',
      'questionId',
      'evidenceAnchorId',
      'knowledgeTag',
      'whyCorrect',
      'distractors',
      'takeaway',
      'gap_matching',
      'options',
      'gaps',
      'cohesionSignals',
      'inline_choice',
      'blanks',
      'clue',
      'inline_fill',
      'acceptedAnswers',
      '{{题号}}',
    ];
    for (const term of requiredTerms) {
      expect(prompt, `缺少结构字段 ${term}`).toContain(term);
    }
  });

  it('reading 预设只生成 reading_mcq，并强调原文依据', () => {
    const prompt = buildPrompt('reading');
    expect(prompt).toContain('只生成 reading_mcq 题型');
    expect(prompt).toContain('anchors');
    expect(prompt).not.toContain('只生成 gap_matching');
    expect(prompt).not.toContain('只生成 inline_choice');
    expect(prompt).not.toContain('只生成 inline_fill');
  });

  it('gap 预设限定七选五：5 空 36-40、选项 A-G、{{36}} 占位', () => {
    const prompt = buildPrompt('gap');
    expect(prompt).toContain('只生成 gap_matching 题型（七选五）');
    expect(prompt).toContain('{{36}}');
    expect(prompt).toContain('{{40}}');
    expect(prompt).toContain('36-40');
    expect(prompt).toContain('A-G');
  });

  it('cloze 预设限定 inline_choice：选项与 {{题号}} 占位', () => {
    const prompt = buildPrompt('cloze');
    expect(prompt).toContain('只生成 inline_choice 题型（完形填空）');
    expect(prompt).toContain('{{题号}}');
    expect(prompt).toContain('clue');
    expect(prompt).not.toContain('只生成 reading_mcq');
    expect(prompt).not.toContain('只生成 inline_fill');
  });

  it('grammar 预设限定 inline_fill：10 空、{{36}} 示例与 {{题号}} 占位', () => {
    const prompt = buildPrompt('grammar');
    expect(prompt).toContain('只生成 inline_fill 题型（语法填空）');
    expect(prompt).toContain('10 个空');
    expect(prompt).toContain('{{36}}');
    expect(prompt).toContain('{{题号}}');
    expect(prompt).toContain('acceptedAnswers');
    expect(prompt).not.toContain('只生成 reading_mcq');
    expect(prompt).not.toContain('只生成 gap_matching');
  });

  it('JSON 结构约束包含 listening_sync 块结构（audioAssetId 省略、calibrated 可选）', () => {
    const prompt = buildPrompt('mixed');
    expect(prompt).toContain('listening_sync：segments 每段 { "id", "label"（段落标签，如 "第 1 段"）');
    expect(prompt).toContain('"startSec"?（音频起始秒，数字）');
    expect(prompt).toContain('"endSec"?（音频结束秒，数字）');
    expect(prompt).toContain('"calibrated"?（可省略，默认 false）');
    expect(prompt).toContain('"transcriptEn"（英文听力原文）');
    expect(prompt).toContain('"transcriptZh"?（中文译文）');
    expect(prompt).toContain('"questions": [{ "id", "number", "stem", "options": [{ "label", "text" }]');
    expect(prompt).toContain('"evidenceQuote"?（对应题目依据原句）');
    expect(prompt).toContain('不要输出 audioAssetId');
  });

  it('listening 预设限定 listening_sync：分段、时间轴与 evidenceQuote 字段完整', () => {
    const prompt = buildPrompt('listening');
    expect(prompt).toContain('只生成 listening_sync 题型（听力精讲）');
    for (const term of [
      'listening_sync',
      'segments',
      'label',
      'transcriptEn',
      'transcriptZh',
      'questions',
      'evidenceQuote',
      'startSec',
      'endSec',
      '听力精讲',
    ]) {
      expect(prompt, `听力提示词缺少字段 ${term}`).toContain(term);
    }
    expect(prompt).toContain('segments 每段');
    expect(prompt).toContain('"label"（段落标签，如 "第 1 段"）');
    expect(prompt).toContain('"evidenceQuote"?（对应题目依据原句）');
    expect(prompt).not.toContain('只生成 reading_mcq');
    expect(prompt).not.toContain('只生成 gap_matching');
    expect(prompt).not.toContain('只生成 inline_choice');
    expect(prompt).not.toContain('只生成 inline_fill');
  });

  it('mixed 预设覆盖全部 8 种题型并包含无录音稿空串指引', () => {
    const prompt = buildPrompt('mixed');
    expect(prompt).toContain('按素材实际包含的题型自由组合 blocks');
    for (const type of [
      'listening_sync',
      'reading_mcq',
      'gap_matching',
      'inline_choice',
      'inline_fill',
      'pure_reading',
      'sentence_drill',
      'writing_lab',
    ]) {
      expect(prompt, `mixed 提示词缺少题型 ${type}`).toContain(type);
    }
    expect(prompt).toContain('即使无录音稿也应生成并把 transcriptEn 置空串 ""');
    expect(prompt).toContain('若试卷仅提供听力题目而无录音稿，仍须生成 listening_sync');
  });

  it('非法预设（运行期脏数据）回退到综合模式', () => {
    const prompt = buildPrompt('unknown' as PromptPresetId);
    expect(prompt).toBe(buildPrompt('mixed'));
  });
});
