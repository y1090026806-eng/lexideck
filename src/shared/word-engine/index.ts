/**
 * Shared word engine public surface.
 *
 * Every block/teaching screen uses this single entry point for click-to-lookup;
 * no block may implement its own dictionary popover or lookup state.
 */
export { ClickableText } from './ClickableText';
export type { ClickableTextProps } from './ClickableText';
export { WordEngineProvider, useWordEngine } from './WordEngineProvider';
export type { WordEngineContextValue } from './WordEngineProvider';
export { extractSentenceAt } from './sentence';
export {
  computePopoverPosition,
  POPOVER_ESTIMATED_HEIGHT,
  POPOVER_GAP,
  POPOVER_MARGIN,
  POPOVER_WIDTH,
} from './popover-position';
export type {
  PopoverPlacement,
  PopoverPosition,
  PopoverPositionOptions,
  PopoverViewport,
} from './popover-position';
export type {
  AnchorRect,
  SaveContextVocabHandler,
  SaveVocabOutcome,
  WordClickPayload,
  WordEngineProviderProps,
} from './types';
