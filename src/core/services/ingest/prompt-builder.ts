import { CURRENT_SCHEMA_VERSION } from '../../schema/common';

export type PromptPresetId =
  | 'mixed'
  | 'reading'
  | 'gap'
  | 'cloze'
  | 'grammar'
  | 'listening'
  | 'pure_reading'
  | 'sentence_drill'
  | 'writing_lab';

export interface PromptPreset {
  id: PromptPresetId;
  label: string;
  hint: string;
}

const MIXED_PRESET: PromptPreset = {
  id: 'mixed',
  label: '综合试卷/报纸',
  hint: '按素材实际题型自由组合 blocks，适合报纸整版与综合试卷。',
};

export const PROMPT_PRESETS: readonly PromptPreset[] = [
  MIXED_PRESET,
  { id: 'reading', label: '阅读理解', hint: '只生成 reading_mcq，逐题摘录原文依据。' },
  { id: 'gap', label: '七选五', hint: '只生成 gap_matching（七选五），5 空 36-40，选项 A-G。' },
  { id: 'cloze', label: '完形填空', hint: '只生成 inline_choice（完形填空），空位用 {{题号}} 占位。' },
  { id: 'grammar', label: '语法填空', hint: '只生成 inline_fill（语法填空），10 空，空位用 {{题号}} 占位。' },
  {
    id: 'listening',
    label: '听力精讲',
    hint: '只生成 listening_sync（听力精讲），按音频/原文分段，逐题摘录 evidenceQuote。',
  },
  {
    id: 'pure_reading',
    label: '泛读精讲',
    hint: '只生成 pure_reading（泛读精讲），按自然段给全文与译文，并逐句拆解长难句主干/修饰成分。',
  },
  {
    id: 'sentence_drill',
    label: '单句精练',
    hint: '只生成 sentence_drill（单句精练），逐题给出题干、可选典型错句、标准答案与解析。',
  },
  {
    id: 'writing_lab',
    label: '写作讲评',
    hint: '只生成 writing_lab（写作讲评），给出题干、写作支架与基础/升格双档范文。',
  },
];

const FENCE = '```';

/** 蓝图 §8 提示词模板（硬性规则 1-7 逐字保留；8-9 为针对真实 LLM 输出的补充）。 */
const BASE_PROMPT = `你是一位资深高中英语教研员。请将我提供的英语练习素材（报纸/试卷/练习册/拍照文字）解析为严格符合以下要求的 JSON，用于课堂讲评系统导入。

【输出硬性规则】
1. 只输出一个合法的 ${FENCE}json 代码块，不要输出任何开场白或结束语。
2. 原文保留完整英文，按自然段切分到 paragraphs，并补全地道自然的中文译文 zh。
3. 为每道阅读题在对应段落的 anchors 中摘录精确的原文依据原句 quote，并关联 questionId。
4. 在 contextVocab 中只挑选本素材中的 10-20 个高中核心重难点词、派生词或熟词生义，务必给出精准的「本文语境义 contextMeaning」，严禁机械照搬词典生僻义；lemma 必须为全小写原型。
5. 每道题必须标注标准考点 knowledgeTag（枚举值：reading_detail, reading_inference, reading_main_idea, reading_vocab, reading_purpose, discourse_cohesion, vocab_context, vocab_collocation, grammar_tense, grammar_non_finite, grammar_clause, grammar_morphology, grammar_function_word, listening_detail, listening_inference, writing_structure, other）。
6. 根据素材实际包含的题型自由组合 blocks（可用 type：reading_mcq / gap_matching / inline_choice / inline_fill / listening_sync / pure_reading / sentence_drill / writing_lab），素材里没有的题型不要编造。
7. 七选五、完形填空、语法填空的原文空位统一使用 {{题号}} 占位（例如 {{36}}、{{41}}、{{56}}）。
8. 所有题号 number 与 id 必须使用英文双引号包成字符串（如 "number": "21"），不要写裸数字。
9. 没有内容的选填字段直接省略，不要输出 null。

【JSON 结构约束】
- 顶层必须是一个 JSON 对象（不要输出数组或纯文本），字段：schemaVersion（当前为 ${CURRENT_SCHEMA_VERSION}）、title（资料标题）、sourceType（newspaper / exam / workbook / custom 四选一）、tags（字符串数组）、contextVocab（词条数组）、blocks（题型块数组）。
- contextVocab 每项：{ "word": "文中原词", "lemma": "全小写原型", "contextMeaning": "本文语境义", "baseMeaning": "常见本义（可选）", "isFamiliarWordNewMeaning": false, "note": "补充说明（可选）" }。
- 每个 block 的公共字段：id（整份资料内唯一）、type、title（块标题）、structureNodes（[{ "label", "summary", "quote"? }]，可为空数组）、keyExpressions（[{ "en", "zh", "usage"? }]，可为空数组）；以下按 type 列出各自必填字段。
- reading_mcq：paragraphs 每段 { "id", "en", "zh", "anchors": [{ "id", "quote", "questionId" }] }（zh 为中文译文；anchors 摘录原文依据原句并关联 questionId，没有依据时可为空数组）；questions 每题 { "id", "number", "stem", "options": [{ "label", "text" }], "answer"（选项 label）, "evidenceAnchorId"（对应 anchors[].id，可选）, "knowledgeTag", "analysis": { "whyCorrect", "distractors": [{ "label", "reason" }], "takeaway"? } }。
- gap_matching：paragraphs 段落中的空位用 {{题号}} 占位；options 为 [{ "label", "text" }]；gaps 每空 { "id", "number", "answer"（选项 label）, "cohesionSignals": [衔接依据], "knowledgeTag", "analysis" }。
- inline_choice：paragraphs 段落中的空位用 {{题号}} 占位；blanks 每空 { "id", "number", "options": [{ "label", "text", "zh"? }], "answer"（选项 label）, "knowledgeTag", "clue"（解题线索） }。
- inline_fill：paragraphs 段落中的空位用 {{题号}} 占位；blanks 每空 { "id", "number", "hint"?（提示词）, "acceptedAnswers": [可接受答案], "knowledgeTag", "analysis" }。
- listening_sync：segments 每段 { "id", "label"（段落标签，如 "第 1 段"）, "startSec"?（音频起始秒，数字）, "endSec"?（音频结束秒，数字）, "calibrated"?（可省略，默认 false）, "transcriptEn"（英文听力原文）, "transcriptZh"?（中文译文）, "questions": [{ "id", "number", "stem", "options": [{ "label", "text" }], "answer"（选项 label）, "evidenceQuote"?（对应题目依据原句）, "knowledgeTag", "analysis" }] }；音频由导入台另行关联，不要输出 audioAssetId，也不要输出 base64 音频数据。若试卷仅提供听力题目而无录音稿，仍须生成 listening_sync，将 transcriptEn 置为空串 "" 待备课补录。
- pure_reading：paragraphs 保留完整英文并按自然段切分（每段含 id/en/zh/anchors）；complexSentences 为 [{ "id", "sentence", "coreClause", "modifiers": [{ "text", "role" }], "zh", "note"? }]（可为空数组）。
- sentence_drill：items 为 [{ "id", "number", "prompt", "typicalError"?, "answer", "knowledgeTag", "analysis" }]。
- writing_lab：genre（applied / continuation / micro 三选一）、promptText（完整题干要求）、scaffoldingSteps（[{ "title", "detail" }]，可为空数组）、sampleBasic?、sampleAdvanced?、themeTags（字符串数组）。
- 题号 number 必须与原文中的 {{题号}} 占位一一对应；所有 id 在整份资料内唯一。`;

const PRESET_INSTRUCTIONS: Record<PromptPresetId, string> = {
  mixed:
    '按素材实际包含的题型自由组合 blocks：听力用 listening_sync（即使无录音稿也应生成并把 transcriptEn 置空串 ""）、阅读理解用 reading_mcq、七选五用 gap_matching、完形填空用 inline_choice、语法填空用 inline_fill、泛读精讲用 pure_reading、单句精练用 sentence_drill、写作讲评用 writing_lab；素材里没有的题型不要编造，原文与段落按「输出硬性规则」完整保留。',
  reading:
    '只生成 reading_mcq 题型：每篇阅读保留完整英文并按自然段切分 paragraphs，补全中文译文 zh；为每道题在对应段落的 anchors 中摘录原文依据原句并关联 questionId，不生成其他题型。',
  gap: '只生成 gap_matching 题型（七选五）：原文空位使用 {{36}}、{{37}}、{{38}}、{{39}}、{{40}} 共 5 个占位，题号 36-40，options 为 A-G 七个选项；gaps 的 answer 必须是 A-G 中的选项 label，并在 cohesionSignals 中给出上下文衔接依据，不生成其他题型。',
  cloze:
    '只生成 inline_choice 题型（完形填空）：按短文实际空位编号（number 与原文 {{题号}} 占位一致，例如 {{41}}），每个空给出 4 个选项 { "label": "A", "text": "..." }，answer 为选项 label，并填写 clue 解题线索，不生成其他题型。',
  grammar:
    '只生成 inline_fill 题型（语法填空）：全文共 10 个空，题号与原文 {{题号}} 占位一一对应（例如 {{36}} 表示第 36 题，题号按素材实际编号填写）；每个空给出 acceptedAnswers（可接受答案数组）与 analysis（语法解析），不生成其他题型。',
  listening:
    '只生成 listening_sync 题型（听力精讲）：按音频/原文自然分段生成 segments，每段给出 label（如 "第 1 段"）、transcriptEn（英文听力原文）、transcriptZh（中文译文）与 startSec/endSec（单位秒，纯数字；无法确定时可省略）；每段 questions 逐题给出 id、number、stem、options、answer、analysis，并在 evidenceQuote 中摘录该题对应的英文原文依据；若素材无录音稿，可将 transcriptEn 置空串 "" 并完整保留题干与选项；不生成其他题型。',
  pure_reading:
    '只生成 pure_reading 题型（泛读精讲）：paragraphs 保留完整英文并按自然段切分，每段给出 id、en（英文原文）、zh（中文译文）与 anchors（没有依据时为空数组）；structureNodes 梳理文章结构，keyExpressions 摘录重点表达；complexSentences 逐句拆解长难句，每句给出 id、sentence（完整原句）、coreClause（去掉修饰后的核心主干）、modifiers（数组，每项 { "text": 修饰成分原文片段, "role": 语法角色如 "定语从句"/"状语"/"同位语" }）、zh（中文译文）与 note（语法注释）；不生成其他题型。',
  sentence_drill:
    '只生成 sentence_drill 题型（单句精练）：items 逐题列出，每题给出 id、number、prompt（完整题干；单选请把选项写进题干）、answer（标准答案）、knowledgeTag（考点枚举）、analysis（解析）；有典型错例时补充 typicalError（典型错句/错误选项）；不要提前在 prompt 里泄露答案，不生成其他题型。',
  writing_lab:
    '只生成 writing_lab 题型（写作讲评）：给出 genre（applied=应用文 / continuation=读后续写 / micro=微写作）、promptText（完整题干要求）、scaffoldingSteps（数组，每项 { "title": 步骤标题, "detail": 操作说明 }）、sampleBasic（基础保分版范文）、sampleAdvanced（升格高分版范文）与 themeTags（主题标签数组）；题干与范文均为完整英文，不生成其他题型。',
};

const SOURCE_PLACEHOLDER = `以下是需要解析的原始练习内容：
---
（请在此粘贴题目文字，或直接发送试卷/报纸图片与 PDF）`;

function resolvePreset(presetId: PromptPresetId): PromptPreset {
  // 运行期兜底：持久化/外部传入非法预设时回退到综合模式。
  return PROMPT_PRESETS.find((preset) => preset.id === presetId) ?? MIXED_PRESET;
}

/** 生成免费粘贴轨的解析提示词；presetId 缺省为综合试卷/报纸模式。 */
export function buildPrompt(presetId: PromptPresetId = 'mixed'): string {
  const preset = resolvePreset(presetId);
  const presetSection = `【本次题型要求】\n${preset.label}：${PRESET_INSTRUCTIONS[preset.id]}`;
  return [BASE_PROMPT, presetSection, SOURCE_PLACEHOLDER].join('\n\n');
}
