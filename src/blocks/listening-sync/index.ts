import type { BlockPlugin } from '../../core/registry/block-plugin';
import { PrintView } from './PrintView';
import { QuickEditView } from './QuickEditView';
import { TeachView } from './TeachView';
import {
  findQuestionById,
  findVisibleQuestion,
  getListeningStepTargets,
  getVisibleListeningQuestions,
  getVisibleSegmentIds,
} from './steps';

/**
 * Listening-segment plugin (`listening_sync`, Task 07).
 *
 * Registered by `src/blocks/index.ts`; pages only see the generic
 * `BlockPlugin` contract. `getStepTargets` delegates to the shared step helper
 * so the clicker targets, TeachView cards and PrintView always apply the same
 * `isQuestionVisible` rule. Teach/Edit/Print views and pure helpers are
 * exported by name for direct use in tests and integration wiring.
 */
export const listeningSyncPlugin: BlockPlugin<'listening_sync'> = {
  type: 'listening_sync',
  displayName: '听力分段精讲',
  description: '听力分段精讲：音频分段标界与播控、原文对照、证据定位与逐题解析',
  createDefaultBlock: (id) => ({
    id,
    type: 'listening_sync',
    title: '听力分段精讲',
    structureNodes: [],
    keyExpressions: [],
    segments: [],
  }),
  getStepTargets: (block, ctx) => getListeningStepTargets(block, ctx),
  supportsColumnView: () => true,
  TeachView,
  QuickEditView,
  PrintView,
};

export default listeningSyncPlugin;

export { TeachView, QuickEditView, PrintView };
export {
  findQuestionById,
  findVisibleQuestion,
  getListeningStepTargets,
  getVisibleListeningQuestions,
  getVisibleSegmentIds,
};
export type {
  ListeningOption,
  ListeningQuestion,
  ListeningSegment,
  ListeningSyncBlock,
  ListeningVisibleQuestion,
} from './types';
