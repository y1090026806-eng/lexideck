import { z } from 'zod';

export const CURRENT_SCHEMA_VERSION = 1;

export const KnowledgeTagSchema = z.enum([
  'reading_detail', // 细节理解
  'reading_inference', // 推理判断
  'reading_main_idea', // 主旨大意
  'reading_vocab', // 词义猜测
  'reading_purpose', // 写作意图
  'discourse_cohesion', // 语篇衔接（七选五）
  'vocab_context', // 语境词义辨析（完形）
  'vocab_collocation', // 固定搭配
  'grammar_tense', // 时态语态
  'grammar_non_finite', // 非谓语动词
  'grammar_clause', // 从句（定/状/名）
  'grammar_morphology', // 词性转换与派生
  'grammar_function_word', // 介词/冠词/连词/代词
  'listening_detail', // 听力细节捕捉
  'listening_inference', // 听力推理
  'writing_structure', // 写作布局与衔接
  'other',
]);
export type KnowledgeTag = z.infer<typeof KnowledgeTagSchema>;

export const DifficultyLevelSchema = z.enum(['critical', 'warning', 'mastered']);
// critical = 🔴重灾精讲 (<50%), warning = 🟡易错点拨 (50-75%), mastered = 🟢过关略过 (>75%)
export type DifficultyLevel = z.infer<typeof DifficultyLevelSchema>;

export const ParagraphSchema = z.object({
  id: z.string(),
  en: z.string(),
  zh: z.string().optional(),
  anchors: z
    .array(
      z.object({
        id: z.string(),
        quote: z.string(),
        questionId: z.string().optional(),
      }),
    )
    .default([]),
});

export type Paragraph = z.infer<typeof ParagraphSchema>;
export type ParagraphAnchor = Paragraph['anchors'][number];

export const ContextVocabItemSchema = z.object({
  word: z.string(),
  lemma: z.string(),
  phonetic: z.string().optional(),
  pos: z.string().optional(),
  contextMeaning: z.string(),
  baseMeaning: z.string().optional(),
  isFamiliarWordNewMeaning: z.boolean().default(false),
  note: z.string().optional(),
});
export type ContextVocabItem = z.infer<typeof ContextVocabItemSchema>;
