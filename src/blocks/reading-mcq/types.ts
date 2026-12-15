import type { BlockOfType } from '../../core/registry/block-plugin';

/**
 * Narrowed types for the reading-mcq block. The schema in
 * `src/core/schema/material.ts` stays the single source of truth; these are
 * pure aliases so components and helpers never re-declare the shape.
 */
export type ReadingMcqBlock = BlockOfType<'reading_mcq'>;
export type ReadingParagraph = ReadingMcqBlock['paragraphs'][number];
export type ReadingAnchor = ReadingParagraph['anchors'][number];
export type ReadingQuestion = ReadingMcqBlock['questions'][number];
export type ReadingOption = ReadingQuestion['options'][number];
export type ReadingAnalysis = ReadingQuestion['analysis'];
export type ReadingDistractor = ReadingAnalysis['distractors'][number];
