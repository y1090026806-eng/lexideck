import type { BlockOfType } from '../../core/registry/block-plugin';

/** Narrowed schema type for this block; never re-declared locally. */
export type GapMatchingBlock = BlockOfType<'gap_matching'>;

export type GapParagraphModel = GapMatchingBlock['paragraphs'][number];
export type GapOption = GapMatchingBlock['options'][number];
export type GapItem = GapMatchingBlock['gaps'][number];

/** Selected option label per gap id. A missing key means "unanswered". */
export type GapSelections = Readonly<Record<string, string>>;

/** Snapshot produced by 批改: gap id -> whether the selected label matched. */
export type GapResults = Readonly<Record<string, boolean>>;
