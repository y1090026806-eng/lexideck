import { z } from 'zod';
import {
  CURRENT_SCHEMA_VERSION,
  ContextVocabItemSchema,
  KnowledgeTagSchema,
  ParagraphSchema,
} from './common';

const BaseBlockSchema = z.object({
  id: z.string(),
  title: z.string(),
  subtitle: z.string().optional(),
  structureNodes: z
    .array(
      z.object({
        label: z.string(),
        summary: z.string(),
        quote: z.string().optional(),
      }),
    )
    .default([]),
  keyExpressions: z
    .array(
      z.object({
        en: z.string(),
        zh: z.string(),
        usage: z.string().optional(),
      }),
    )
    .default([]),
});

export const ReadingMcqBlockSchema = BaseBlockSchema.extend({
  type: z.literal('reading_mcq'),
  paragraphs: z.array(ParagraphSchema),
  questions: z.array(
    z.object({
      id: z.string(),
      number: z.string(),
      stem: z.string(),
      options: z.array(z.object({ label: z.string(), text: z.string() })),
      answer: z.string(),
      evidenceAnchorId: z.string().optional(),
      knowledgeTag: KnowledgeTagSchema.default('reading_detail'),
      analysis: z.object({
        whyCorrect: z.string(),
        distractors: z
          .array(z.object({ label: z.string(), reason: z.string() }))
          .default([]),
        takeaway: z.string().optional(),
      }),
    }),
  ),
});

export const GapMatchingBlockSchema = BaseBlockSchema.extend({
  type: z.literal('gap_matching'),
  paragraphs: z.array(ParagraphSchema), // 段落中用 {{gapNumber}} 占位
  options: z.array(
    z.object({
      label: z.string(),
      text: z.string(),
      zh: z.string().optional(),
    }),
  ),
  gaps: z.array(
    z.object({
      id: z.string(),
      number: z.string(),
      answer: z.string(),
      cohesionSignals: z.array(z.string()).default([]),
      knowledgeTag: KnowledgeTagSchema.default('discourse_cohesion'),
      analysis: z.string(),
    }),
  ),
});

export const InlineChoiceBlockSchema = BaseBlockSchema.extend({
  type: z.literal('inline_choice'),
  paragraphs: z.array(ParagraphSchema), // 段落中用 {{blankNumber}} 占位
  blanks: z.array(
    z.object({
      id: z.string(),
      number: z.string(),
      options: z.array(
        z.object({
          label: z.string(),
          text: z.string(),
          zh: z.string().optional(),
        }),
      ),
      answer: z.string(),
      knowledgeTag: KnowledgeTagSchema.default('vocab_context'),
      clue: z.string(),
    }),
  ),
});

export const InlineFillBlockSchema = BaseBlockSchema.extend({
  type: z.literal('inline_fill'),
  paragraphs: z.array(ParagraphSchema), // 段落中用 {{blankNumber}} 占位
  blanks: z.array(
    z.object({
      id: z.string(),
      number: z.string(),
      hint: z.string().optional(),
      acceptedAnswers: z.array(z.string()),
      knowledgeTag: KnowledgeTagSchema.default('grammar_tense'),
      analysis: z.string(),
    }),
  ),
});

export const ListeningSyncBlockSchema = BaseBlockSchema.extend({
  type: z.literal('listening_sync'),
  audioAssetId: z.string().optional(), // 指向 media_assets.id
  segments: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      startSec: z.number().optional(),
      endSec: z.number().optional(),
      calibrated: z.boolean().default(false),
      transcriptEn: z.string(),
      transcriptZh: z.string().optional(),
      questions: z.array(
        z.object({
          id: z.string(),
          number: z.string(),
          stem: z.string(),
          options: z.array(z.object({ label: z.string(), text: z.string() })),
          answer: z.string(),
          evidenceQuote: z.string().optional(),
          knowledgeTag: KnowledgeTagSchema.default('listening_detail'),
          analysis: z.string(),
        }),
      ),
    }),
  ),
});

export const PureReadingBlockSchema = BaseBlockSchema.extend({
  type: z.literal('pure_reading'),
  paragraphs: z.array(ParagraphSchema),
  complexSentences: z
    .array(
      z.object({
        id: z.string(),
        sentence: z.string(),
        coreClause: z.string(),
        modifiers: z
          .array(z.object({ text: z.string(), role: z.string() }))
          .default([]),
        zh: z.string(),
        note: z.string().optional(),
      }),
    )
    .default([]),
});

export const SentenceDrillBlockSchema = BaseBlockSchema.extend({
  type: z.literal('sentence_drill'),
  items: z.array(
    z.object({
      id: z.string(),
      number: z.string(),
      prompt: z.string(),
      typicalError: z.string().optional(),
      answer: z.string(),
      knowledgeTag: KnowledgeTagSchema.default('other'),
      analysis: z.string(),
    }),
  ),
});

export const WritingLabBlockSchema = BaseBlockSchema.extend({
  type: z.literal('writing_lab'),
  genre: z.enum(['applied', 'continuation', 'micro']),
  promptText: z.string(),
  scaffoldingSteps: z
    .array(z.object({ title: z.string(), detail: z.string() }))
    .default([]),
  sampleBasic: z.string().optional(),
  sampleAdvanced: z.string().optional(),
  themeTags: z.array(z.string()).default([]),
});

export const BlockSchema = z.discriminatedUnion('type', [
  ReadingMcqBlockSchema,
  GapMatchingBlockSchema,
  InlineChoiceBlockSchema,
  InlineFillBlockSchema,
  ListeningSyncBlockSchema,
  PureReadingBlockSchema,
  SentenceDrillBlockSchema,
  WritingLabBlockSchema,
]);

export const MaterialSchema = z.object({
  schemaVersion: z.number().default(CURRENT_SCHEMA_VERSION),
  id: z.string(),
  title: z.string(),
  sourceType: z
    .enum(['newspaper', 'exam', 'workbook', 'custom'])
    .default('custom'),
  tags: z.array(z.string()).default([]),
  contextVocab: z.array(ContextVocabItemSchema).default([]),
  blocks: z.array(BlockSchema),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export type Material = z.infer<typeof MaterialSchema>;
export type Block = z.infer<typeof BlockSchema>;
export type BlockType = Block['type'];
