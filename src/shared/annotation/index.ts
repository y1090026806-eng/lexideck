/**
 * Shared paragraph-anchored annotation surface.
 *
 * All annotations anchor to `blockId + paragraphId + startOffset + endOffset`
 * and persist through the storage adapter as `ANNOTATION` MemoryEvents. There
 * is deliberately no fixed full-screen canvas layer.
 */
export { AnnotationProvider, useAnnotations } from './AnnotationProvider';
export type {
  AddAnnotationInput,
  AnnotationContextValue,
  AnnotationEvent,
  AnnotationProviderProps,
  AnnotationTool,
} from './AnnotationProvider';
export { splitAnnotatedSegments, default } from './range-merge';
export type {
  AnnotatedSegment,
  AnnotationColor,
  AnnotationSpan,
  AnnotationStyle,
  SpotlightRange,
} from './range-merge';
export { resolveSelectionOffsets, ANNOTATION_IGNORE_ATTR } from './selection-offsets';
