import { z } from 'zod';
import {
  CURRENT_SCHEMA_VERSION,
  DifficultyLevelSchema,
  KnowledgeTagSchema,
} from './common';

export type { DifficultyLevel, KnowledgeTag } from './common';

export const ClassProfileSchema = z.object({
  schemaVersion: z.number().default(CURRENT_SCHEMA_VERSION),
  id: z.string(),
  name: z.string(),
  grade: z.string().default('高一'),
  createdAt: z.number(),
});

export const MemoryEventSchema = z.discriminatedUnion('type', [
  z.object({
    schemaVersion: z.number().default(CURRENT_SCHEMA_VERSION),
    id: z.string(),
    type: z.literal('WORD_LOOKUP'),
    classId: z.string(),
    materialId: z.string(),
    blockId: z.string(),
    word: z.string(),
    lemma: z.string(),
    contextMeaning: z.string().optional(),
    sentence: z.string().optional(),
    flaggedAsTricky: z.boolean().default(false),
    createdAt: z.number(),
  }),
  z.object({
    schemaVersion: z.number().default(CURRENT_SCHEMA_VERSION),
    id: z.string(),
    type: z.literal('QUESTION_RESULT'),
    classId: z.string(),
    materialId: z.string(),
    blockId: z.string(),
    questionId: z.string(),
    questionNumber: z.string(),
    knowledgeTag: KnowledgeTagSchema,
    difficulty: DifficultyLevelSchema,
    accuracyRate: z.number().min(0).max(100).optional(),
    updatedAt: z.number(),
  }),
  z.object({
    schemaVersion: z.number().default(CURRENT_SCHEMA_VERSION),
    id: z.string(),
    type: z.literal('SAVED_SENTENCE'),
    classId: z.string(),
    materialId: z.string(),
    sentence: z.string(),
    zh: z.string().optional(),
    grammarNote: z.string().optional(),
    themeTags: z.array(z.string()).default([]),
    createdAt: z.number(),
  }),
  z.object({
    schemaVersion: z.number().default(CURRENT_SCHEMA_VERSION),
    id: z.string(),
    type: z.literal('ANNOTATION'),
    classId: z.string(),
    materialId: z.string(),
    blockId: z.string(),
    paragraphId: z.string(),
    startOffset: z.number(),
    endOffset: z.number(),
    style: z.enum(['highlight', 'underline', 'wavy']),
    color: z.enum(['yellow', 'red', 'green', 'blue']).default('yellow'),
    note: z.string().optional(),
    createdAt: z.number(),
  }),
]);

export type ClassProfile = z.infer<typeof ClassProfileSchema>;
export type MemoryEvent = z.infer<typeof MemoryEventSchema>;
