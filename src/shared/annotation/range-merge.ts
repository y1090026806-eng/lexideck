/**
 * Pure range splitting for paragraph annotations.
 *
 * Annotation and spotlight ranges are half-open UTF-16 `[start, end)` ranges
 * into the original paragraph text. This module turns them into a list of
 * mutually non-overlapping render segments, each carrying the exact
 * `start` offset so callers can pass it as `sentenceOffset` to
 * `<ClickableText />` and keep full-sentence extraction correct.
 */

export type AnnotationStyle = 'highlight' | 'underline' | 'wavy';
export type AnnotationColor = 'yellow' | 'red' | 'green' | 'blue';

export interface AnnotationSpan {
  id: string;
  startOffset: number;
  endOffset: number;
  style: AnnotationStyle;
  color?: AnnotationColor;
  note?: string;
}

export interface SpotlightRange {
  start: number;
  end: number;
}

export interface AnnotatedSegment {
  /** Start offset of this segment inside the full paragraph text. */
  start: number;
  /** End offset (exclusive) of this segment inside the full paragraph text. */
  end: number;
  /** Verbatim text slice for `[start, end)`. */
  text: string;
  /** Whether this segment lies inside the spotlight range. */
  inSpotlight: boolean;
  /** Annotations covering this segment, in input order. */
  annotations: AnnotationSpan[];
}

function clampRange(start: number, end: number, length: number): SpotlightRange | null {
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  const clampedStart = Math.max(0, Math.min(Math.floor(start), length));
  const clampedEnd = Math.max(0, Math.min(Math.floor(end), length));
  if (clampedEnd <= clampedStart) return null;
  return { start: clampedStart, end: clampedEnd };
}

/**
 * Split `text` at every spotlight / annotation boundary.
 *
 * Every returned segment is non-empty, segments are sorted and contiguous,
 * the concatenated `text` always equals the input, and an annotation is
 * attached to a segment only when it covers the whole segment. Offsets outside
 * the text, reversed ranges and empty ranges are ignored.
 */
export function splitAnnotatedSegments(
  text: string,
  spotlightRange: SpotlightRange | null | undefined,
  annotations: readonly AnnotationSpan[],
): AnnotatedSegment[] {
  const length = text.length;
  if (length === 0) return [];

  const spotlight =
    spotlightRange === null || spotlightRange === undefined
      ? null
      : clampRange(spotlightRange.start, spotlightRange.end, length);

  const normalized: { span: AnnotationSpan; start: number; end: number }[] = [];
  for (const annotation of annotations) {
    const range = clampRange(annotation.startOffset, annotation.endOffset, length);
    if (range === null) continue;
    normalized.push({ span: annotation, start: range.start, end: range.end });
  }

  const boundaries = new Set<number>([0, length]);
  if (spotlight !== null) {
    boundaries.add(spotlight.start);
    boundaries.add(spotlight.end);
  }
  for (const item of normalized) {
    boundaries.add(item.start);
    boundaries.add(item.end);
  }

  const sorted = [...boundaries].sort((a, b) => a - b);
  const segments: AnnotatedSegment[] = [];
  for (let index = 0; index < sorted.length - 1; index += 1) {
    const start = sorted[index];
    const end = sorted[index + 1];
    if (start === undefined || end === undefined || end <= start) continue;
    const covering = normalized
      .filter((item) => item.start <= start && item.end >= end)
      .map((item) => item.span);
    segments.push({
      start,
      end,
      text: text.slice(start, end),
      inSpotlight: spotlight !== null && spotlight.start <= start && end <= spotlight.end,
      annotations: covering,
    });
  }
  return segments;
}

export default splitAnnotatedSegments;
