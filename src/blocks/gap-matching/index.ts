import type { BlockPlugin } from '../../core/registry/block-plugin';
import { GapMatchingPrintView } from './PrintView';
import { GapMatchingQuickEditView } from './QuickEditView';
import { GapMatchingTeachView } from './TeachView';
import { getGapMatchingStepTargets } from './step-targets';

/**
 * Gap-matching / 七选五 plugin (`gap_matching`).
 *
 * Registered by `src/blocks/index.ts`; pages only see the generic
 * `BlockPlugin` contract. Teach/Edit/Print views and pure helpers are exported
 * by name for direct use in tests and integration wiring.
 */
export const gapMatchingPlugin: BlockPlugin<'gap_matching'> = {
  type: 'gap_matching',
  displayName: '七选五 / 信息匹配',
  description: '语篇衔接七选五：选项代入预览、衔接信号显影与逐题解析',
  getStepTargets: getGapMatchingStepTargets,
  supportsColumnView: (block) => block.gaps.length > 0,
  TeachView: GapMatchingTeachView,
  QuickEditView: GapMatchingQuickEditView,
  PrintView: GapMatchingPrintView,
};

export { GapMatchingTeachView, GapMatchingQuickEditView, GapMatchingPrintView };
export { getGapMatchingStepTargets };
export { findGapByNumber, findGapParagraph, findOptionByLabel } from './model';
export {
  collectSignals,
  findSignalRanges,
  normalizeSignals,
  splitByRanges,
} from './signals';
export type { GapMatchingBlock } from './types';
export type { TextRange, SignalSegment } from './signals';
