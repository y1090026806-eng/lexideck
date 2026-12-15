import { nextSuffix, updateSegment } from './edit-shared';
import type { ListeningSegment, ListeningSyncBlock } from './types';

/**
 * Pure, immutable segment edits for the QuickEdit form. Each helper returns
 * the input block untouched when the edit is a no-op and otherwise a new block
 * with only the affected segment replaced.
 */

/** Append a blank segment with a unique `seg-N` id and `Text N` label. */
export function addSegment(block: ListeningSyncBlock): ListeningSyncBlock {
  const usedIds = block.segments.map((segment) => segment.id);
  const used = new Set(usedIds);
  let suffix = nextSuffix(usedIds, 'seg-');
  while (used.has(`seg-${suffix}`)) suffix += 1;
  const segment: ListeningSegment = {
    id: `seg-${suffix}`,
    label: `Text ${suffix}`,
    calibrated: false,
    transcriptEn: '',
    questions: [],
  };
  return { ...block, segments: [...block.segments, segment] };
}

/** Remove a segment (together with its nested questions). No-op when missing. */
export function removeSegment(block: ListeningSyncBlock, segmentId: string): ListeningSyncBlock {
  const segments = block.segments.filter((segment) => segment.id !== segmentId);
  return segments.length === block.segments.length ? block : { ...block, segments };
}

/** Move a segment one slot up or down; no-op at the edges or when missing. */
export function moveSegment(
  block: ListeningSyncBlock,
  segmentId: string,
  direction: 'up' | 'down',
): ListeningSyncBlock {
  const index = block.segments.findIndex((segment) => segment.id === segmentId);
  if (index < 0) return block;
  const target = direction === 'up' ? index - 1 : index + 1;
  const moved = block.segments[index];
  const swapped = block.segments[target];
  if (moved === undefined || swapped === undefined) return block;
  const segments = [...block.segments];
  segments[index] = swapped;
  segments[target] = moved;
  return { ...block, segments };
}

export function patchSegmentLabel(
  block: ListeningSyncBlock,
  segmentId: string,
  label: string,
): ListeningSyncBlock {
  return updateSegment(block, segmentId, (segment) =>
    segment.label === label ? segment : { ...segment, label },
  );
}

export function patchSegmentTranscriptEn(
  block: ListeningSyncBlock,
  segmentId: string,
  transcriptEn: string,
): ListeningSyncBlock {
  return updateSegment(block, segmentId, (segment) =>
    segment.transcriptEn === transcriptEn ? segment : { ...segment, transcriptEn },
  );
}

/** Empty/whitespace Chinese transcript removes the optional key. */
export function patchSegmentTranscriptZh(
  block: ListeningSyncBlock,
  segmentId: string,
  raw: string,
): ListeningSyncBlock {
  return updateSegment(block, segmentId, (segment) => {
    if (raw.trim() === '') {
      if (segment.transcriptZh === undefined) return segment;
      const next: ListeningSegment = { ...segment };
      delete next.transcriptZh;
      return next;
    }
    return segment.transcriptZh === raw ? segment : { ...segment, transcriptZh: raw };
  });
}

/** Patch for `patchSegmentTimes`; a present `undefined` removes that key. */
export interface SegmentTimePatch {
  startSec?: number;
  endSec?: number;
}

/**
 * Set or clear a segment's calibration bounds. Only keys present in `patch`
 * are touched, so editing `startSec` never disturbs `endSec`.
 */
export function patchSegmentTimes(
  block: ListeningSyncBlock,
  segmentId: string,
  patch: SegmentTimePatch,
): ListeningSyncBlock {
  return updateSegment(block, segmentId, (segment) => {
    const next: ListeningSegment = { ...segment };
    let changed = false;
    if ('startSec' in patch && next.startSec !== patch.startSec) {
      if (patch.startSec === undefined) delete next.startSec;
      else next.startSec = patch.startSec;
      changed = true;
    }
    if ('endSec' in patch && next.endSec !== patch.endSec) {
      if (patch.endSec === undefined) delete next.endSec;
      else next.endSec = patch.endSec;
      changed = true;
    }
    return changed ? next : segment;
  });
}
