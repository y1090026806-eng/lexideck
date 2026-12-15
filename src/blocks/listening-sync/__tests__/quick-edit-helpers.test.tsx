import { describe, expect, it } from 'vitest';
import {
  addSegment,
  answerChoices,
  formatSecondsInput,
  moveSegment,
  parseOptionalSeconds,
  patchOptionText,
  patchSegmentLabel,
  patchSegmentTimes,
  patchSegmentTranscriptEn,
  patchSegmentTranscriptZh,
  removeSegment,
} from '../edit-helpers';
import type { ListeningQuestion, ListeningSegment, ListeningSyncBlock } from '../types';
import { blockWith, deepFreeze, listeningBlock } from './edit-fixtures';

function seg(block: ListeningSyncBlock, id: string): ListeningSegment {
  const found = block.segments.find((item) => item.id === id);
  if (found === undefined) throw new Error(`segment ${id} not found`);
  return found;
}

function q(block: ListeningSyncBlock, id: string): ListeningQuestion {
  for (const segment of block.segments) {
    const found = segment.questions.find((item) => item.id === id);
    if (found !== undefined) return found;
  }
  throw new Error(`question ${id} not found`);
}

describe('parseOptionalSeconds / formatSecondsInput', () => {
  it('parses blank, non-numeric and negative input to undefined', () => {
    expect(parseOptionalSeconds('')).toBeUndefined();
    expect(parseOptionalSeconds('   ')).toBeUndefined();
    expect(parseOptionalSeconds('abc')).toBeUndefined();
    expect(parseOptionalSeconds('12abc')).toBeUndefined();
    expect(parseOptionalSeconds('-1')).toBeUndefined();
    expect(parseOptionalSeconds('-0.5')).toBeUndefined();
    expect(parseOptionalSeconds('Infinity')).toBeUndefined();
  });

  it('parses finite non-negative numbers, including partial decimals', () => {
    expect(parseOptionalSeconds('0')).toBe(0);
    expect(parseOptionalSeconds('-0')).toBe(0);
    expect(parseOptionalSeconds(' 12.5 ')).toBe(12.5);
    expect(parseOptionalSeconds('1.')).toBe(1);
    expect(parseOptionalSeconds('75')).toBe(75);
  });

  it('formats a bound for its text input', () => {
    expect(formatSecondsInput(undefined)).toBe('');
    expect(formatSecondsInput(0)).toBe('0');
    expect(formatSecondsInput(12.5)).toBe('12.5');
  });
});

describe('answerChoices', () => {
  it('offers the option labels in order', () => {
    expect(answerChoices(q(listeningBlock, 'q-1'))).toEqual(['A', 'B', 'C', 'D']);
  });

  it('appends a current answer that is not one of the option labels', () => {
    const custom = { ...q(listeningBlock, 'q-1'), answer: 'E' };
    expect(answerChoices(custom)).toEqual(['A', 'B', 'C', 'D', 'E']);
  });

  it('keeps an empty answer selectable instead of dropping it', () => {
    const blank = { ...q(listeningBlock, 'q-1'), answer: '' };
    expect(answerChoices(blank)).toEqual(['A', 'B', 'C', 'D', '']);
  });
});

describe('segment helpers', () => {
  it('adds a blank segment continuing seg-N and Text N', () => {
    const next = addSegment(listeningBlock);
    expect(next).not.toBe(listeningBlock);
    expect(next.segments).toHaveLength(3);
    const added = next.segments[2];
    expect(added).toBeDefined();
    expect(added).toMatchObject({
      id: 'seg-3',
      label: 'Text 3',
      calibrated: false,
      transcriptEn: '',
      questions: [],
    });
    expect(added !== undefined && 'startSec' in added).toBe(false);
    expect(added !== undefined && 'endSec' in added).toBe(false);
    expect(added !== undefined && 'transcriptZh' in added).toBe(false);
    expect(listeningBlock.segments).toHaveLength(2);
  });

  it('skips an occupied seg-N id instead of colliding', () => {
    const base = blockWith({
      segments: [{ ...seg(listeningBlock, 'seg-1'), id: 'seg-5' }],
    });
    const added = addSegment(base).segments[1];
    expect(added?.id).toBe('seg-6');
    expect(added?.label).toBe('Text 6');
  });

  it('removes a segment with its questions; unknown ids are a no-op', () => {
    const next = removeSegment(listeningBlock, 'seg-1');
    expect(next.segments.map((item) => item.id)).toEqual(['seg-2']);
    expect(next.segments.flatMap((item) => item.questions.map((item2) => item2.id))).toEqual([
      'q-3',
      'q-4',
    ]);
    expect(removeSegment(listeningBlock, 'seg-404')).toBe(listeningBlock);
    expect(removeSegment(listeningBlock, 'seg-2').segments.map((item) => item.id)).toEqual([
      'seg-1',
    ]);
  });

  it('moves a segment up/down and no-ops at the edges', () => {
    const down = moveSegment(listeningBlock, 'seg-1', 'down');
    expect(down.segments.map((item) => item.id)).toEqual(['seg-2', 'seg-1']);
    const back = moveSegment(down, 'seg-1', 'up');
    expect(back.segments.map((item) => item.id)).toEqual(['seg-1', 'seg-2']);
    expect(moveSegment(listeningBlock, 'seg-1', 'up')).toBe(listeningBlock);
    expect(moveSegment(listeningBlock, 'seg-2', 'down')).toBe(listeningBlock);
    expect(moveSegment(listeningBlock, 'seg-404', 'up')).toBe(listeningBlock);
    expect(listeningBlock.segments.map((item) => item.id)).toEqual(['seg-1', 'seg-2']);
  });

  it('patches label and English transcript', () => {
    const labelled = patchSegmentLabel(listeningBlock, 'seg-2', 'Text 2 (改编)');
    expect(seg(labelled, 'seg-2').label).toBe('Text 2 (改编)');
    expect(patchSegmentLabel(labelled, 'seg-2', 'Text 2 (改编)')).toBe(labelled);
    expect(patchSegmentLabel(listeningBlock, 'seg-404', 'X')).toBe(listeningBlock);

    const edited = patchSegmentTranscriptEn(listeningBlock, 'seg-2', 'New transcript.');
    expect(seg(edited, 'seg-2').transcriptEn).toBe('New transcript.');
    expect(seg(edited, 'seg-1').transcriptEn).toBe(seg(listeningBlock, 'seg-1').transcriptEn);
    expect(patchSegmentTranscriptEn(edited, 'seg-2', 'New transcript.')).toBe(edited);
  });

  it('sets the Chinese transcript, and clears/omits it when blank', () => {
    const cleared = patchSegmentTranscriptZh(listeningBlock, 'seg-1', '');
    const clearedSeg = seg(cleared, 'seg-1');
    expect(clearedSeg.transcriptZh).toBeUndefined();
    expect('transcriptZh' in clearedSeg).toBe(false);
    expect(patchSegmentTranscriptZh(cleared, 'seg-1', '   ')).toBe(cleared);

    const filled = patchSegmentTranscriptZh(listeningBlock, 'seg-1', '新的中文对照');
    expect(seg(filled, 'seg-1').transcriptZh).toBe('新的中文对照');
    expect(patchSegmentTranscriptZh(filled, 'seg-1', '新的中文对照')).toBe(filled);

    const other = patchSegmentTranscriptZh(listeningBlock, 'seg-1', '');
    expect(seg(other, 'seg-2').transcriptZh).toBe(seg(listeningBlock, 'seg-2').transcriptZh);
  });

  it('patches start/end bounds independently and removes cleared keys', () => {
    const start = patchSegmentTimes(listeningBlock, 'seg-2', { startSec: 75 });
    expect(seg(start, 'seg-2').startSec).toBe(75);
    expect('endSec' in seg(start, 'seg-2')).toBe(false);
    expect(seg(start, 'seg-1').startSec).toBe(0);
    expect(seg(start, 'seg-1').endSec).toBe(75);

    const end = patchSegmentTimes(start, 'seg-2', { endSec: 130.5 });
    expect(seg(end, 'seg-2').startSec).toBe(75);
    expect(seg(end, 'seg-2').endSec).toBe(130.5);

    const clearedStart = patchSegmentTimes(end, 'seg-1', { startSec: undefined });
    expect('startSec' in seg(clearedStart, 'seg-1')).toBe(false);
    expect(seg(clearedStart, 'seg-1').endSec).toBe(75);

    const clearedEnd = patchSegmentTimes(clearedStart, 'seg-2', { endSec: undefined });
    expect('endSec' in seg(clearedEnd, 'seg-2')).toBe(false);
    expect(seg(clearedEnd, 'seg-2').startSec).toBe(75);

    expect(patchSegmentTimes(clearedEnd, 'seg-2', { startSec: 75 })).toBe(clearedEnd);
    expect(patchSegmentTimes(listeningBlock, 'seg-404', { startSec: 1 })).toBe(listeningBlock);
  });
});

describe('immutability', () => {
  it('never mutates a frozen block; no-op edits keep the same reference', () => {
    const frozen = deepFreeze(structuredClone(listeningBlock));
    const edited = patchSegmentLabel(frozen, 'seg-1', 'Text 1 (改)');
    expect(edited).not.toBe(frozen);
    expect(seg(edited, 'seg-2')).toBe(seg(frozen, 'seg-2'));
    expect(seg(frozen, 'seg-1').label).toBe('Text 1');

    const frozenWithQuestions = deepFreeze(structuredClone(listeningBlock));
    expect(patchOptionText(frozenWithQuestions, 'q-4', 3, 'To introduce a reading corner.')).toBe(
      frozenWithQuestions,
    );
    expect(removeSegment(frozenWithQuestions, 'nope')).toBe(frozenWithQuestions);
    expect(seg(frozenWithQuestions, 'seg-2').label).toBe('Text 2');
  });
});
