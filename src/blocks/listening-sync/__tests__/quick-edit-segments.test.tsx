import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ListeningSyncBlock } from '../types';
import { QuickEditView } from '../QuickEditView';
import {
  blockWith,
  blockWithoutSegments,
  deepFreeze,
  findSegment,
  listeningBlock,
  segmentAt,
} from './edit-fixtures';

/**
 * Behavioural tests for the segment list of the listening QuickEdit form:
 * add/remove/reorder, label, transcripts and calibration bounds.
 */

afterEach(cleanup);

interface Calls {
  calls: ListeningSyncBlock[];
  last: () => ListeningSyncBlock;
}

function renderStateful(initial: ListeningSyncBlock): Calls & { frozen: ListeningSyncBlock } {
  const frozen = deepFreeze(initial);
  const calls: ListeningSyncBlock[] = [];
  function Harness() {
    const [block, setBlock] = useState<ListeningSyncBlock>(frozen);
    return (
      <QuickEditView
        block={block}
        onChange={(next) => {
          calls.push(next);
          setBlock(next);
        }}
      />
    );
  }
  render(<Harness />);
  const last = (): ListeningSyncBlock => {
    const value = calls[calls.length - 1];
    if (value === undefined) throw new Error('onChange was not called');
    return value;
  };
  return { calls, last, frozen };
}

function segmentOrder(): string[] {
  return screen
    .queryAllByTestId(/^listening-edit-segment-seg-/)
    .map((element) => element.getAttribute('data-testid') ?? '');
}

describe('QuickEditView segments', () => {
  it('adds a segment with the next seg-N id and blank defaults', () => {
    const { last, frozen } = renderStateful(listeningBlock);
    fireEvent.click(screen.getByTestId('listening-edit-add-segment'));
    const next = last();
    expect(next.segments).toHaveLength(3);
    const added = segmentAt(next, 2);
    expect(added).toEqual({
      id: 'seg-3',
      label: 'Text 3',
      calibrated: false,
      transcriptEn: '',
      questions: [],
    });
    expect('transcriptZh' in added).toBe(false);
    expect('startSec' in added).toBe(false);
    expect('endSec' in added).toBe(false);
    expect(next.segments[0]).toBe(frozen.segments[0]);
    expect(next.segments[1]).toBe(frozen.segments[1]);
    expect(screen.getByTestId('listening-edit-segment-seg-3')).toBeInTheDocument();
    expect(screen.queryByTestId('listening-edit-empty')).not.toBeInTheDocument();
  });

  it('continues the numeric segment sequence from hand-written ids', () => {
    const gap = blockWith({
      segments: [
        { ...segmentAt(listeningBlock, 0), id: 'seg-1' },
        { ...segmentAt(listeningBlock, 1), id: 'seg-5' },
      ],
    });
    const { last } = renderStateful(gap);
    fireEvent.click(screen.getByTestId('listening-edit-add-segment'));
    expect(last().segments.map((segment) => segment.id)).toEqual(['seg-1', 'seg-5', 'seg-6']);
    expect(segmentAt(last(), 2).label).toBe('Text 6');
  });

  it('adds the first segment to an empty block and hides the empty state', () => {
    const { last } = renderStateful(blockWithoutSegments());
    expect(screen.getByTestId('listening-edit-empty')).toBeInTheDocument();
    expect(segmentOrder()).toEqual([]);
    fireEvent.click(screen.getByTestId('listening-edit-add-segment'));
    expect(last().segments.map((segment) => segment.id)).toEqual(['seg-1']);
    expect(segmentAt(last(), 0)).toMatchObject({ label: 'Text 1', transcriptEn: '', questions: [] });
    expect(screen.queryByTestId('listening-edit-empty')).not.toBeInTheDocument();
    expect(screen.getByTestId('listening-edit-segment-seg-1')).toBeInTheDocument();
  });

  it('removes a segment together with its questions', () => {
    const { last } = renderStateful(listeningBlock);
    fireEvent.click(screen.getByTestId('listening-edit-remove-segment-seg-2'));
    const next = last();
    expect(next.segments.map((segment) => segment.id)).toEqual(['seg-1']);
    expect(() => findSegment(next, 'seg-2')).toThrow();
    expect(screen.queryByTestId('listening-edit-segment-seg-2')).not.toBeInTheDocument();
    expect(screen.queryByTestId('listening-edit-question-q-3')).not.toBeInTheDocument();
    expect(screen.queryByTestId('listening-edit-question-q-4')).not.toBeInTheDocument();
    expect(screen.getByTestId('listening-edit-question-q-1')).toBeInTheDocument();
  });

  it('shows the empty state once every segment is removed', () => {
    const { last } = renderStateful(listeningBlock);
    fireEvent.click(screen.getByTestId('listening-edit-remove-segment-seg-2'));
    fireEvent.click(screen.getByTestId('listening-edit-remove-segment-seg-1'));
    expect(last().segments).toEqual([]);
    expect(screen.getByTestId('listening-edit-empty')).toBeInTheDocument();
    expect(segmentOrder()).toEqual([]);
  });

  it('reorders segments with the up/down controls and disables edge buttons', () => {
    const { last } = renderStateful(listeningBlock);
    expect(screen.getByTestId('listening-edit-segment-up-seg-1')).toBeDisabled();
    expect(screen.getByTestId('listening-edit-segment-down-seg-1')).toBeEnabled();
    expect(screen.getByTestId('listening-edit-segment-up-seg-2')).toBeEnabled();
    expect(screen.getByTestId('listening-edit-segment-down-seg-2')).toBeDisabled();

    fireEvent.click(screen.getByTestId('listening-edit-segment-down-seg-1'));
    expect(last().segments.map((segment) => segment.id)).toEqual(['seg-2', 'seg-1']);
    expect(segmentOrder()).toEqual(['listening-edit-segment-seg-2', 'listening-edit-segment-seg-1']);
    expect(screen.getByTestId('listening-edit-segment-up-seg-2')).toBeDisabled();
    expect(screen.getByTestId('listening-edit-segment-down-seg-1')).toBeDisabled();

    fireEvent.click(screen.getByTestId('listening-edit-segment-up-seg-1'));
    expect(last().segments.map((segment) => segment.id)).toEqual(['seg-1', 'seg-2']);
    expect(segmentOrder()).toEqual(['listening-edit-segment-seg-1', 'listening-edit-segment-seg-2']);
  });

  it('edits a segment label without touching other segments or the original block', () => {
    const { last, frozen } = renderStateful(listeningBlock);
    const label = screen.getByTestId('listening-edit-segment-label-seg-1');
    fireEvent.change(label, { target: { value: 'Text 1 修订' } });
    const next = last();
    expect(findSegment(next, 'seg-1').label).toBe('Text 1 修订');
    expect(next.segments[1]).toBe(frozen.segments[1]);
    expect(next.segments[0]).not.toBe(frozen.segments[0]);
    expect(findSegment(frozen, 'seg-1').label).toBe('Text 1');
    expect(label).toHaveValue('Text 1 修订');
    expect(screen.getByTestId('listening-edit-segment-label-seg-2')).toHaveValue('Text 2');
  });

  it('edits transcripts and removes an emptied Chinese transcript', () => {
    const { last, frozen } = renderStateful(listeningBlock);
    fireEvent.change(screen.getByTestId('listening-edit-segment-en-seg-2'), {
      target: { value: 'New English transcript.' },
    });
    expect(findSegment(last(), 'seg-2').transcriptEn).toBe('New English transcript.');
    expect(findSegment(last(), 'seg-1')).toBe(frozen.segments[0]);

    fireEvent.change(screen.getByTestId('listening-edit-segment-zh-seg-1'), {
      target: { value: '新的中文对照' },
    });
    expect(findSegment(last(), 'seg-1').transcriptZh).toBe('新的中文对照');
    expect(findSegment(last(), 'seg-2').transcriptZh).toBe(segmentAt(frozen, 1).transcriptZh);

    fireEvent.change(screen.getByTestId('listening-edit-segment-zh-seg-1'), { target: { value: '' } });
    expect('transcriptZh' in findSegment(last(), 'seg-1')).toBe(false);
    expect(screen.getByTestId('listening-edit-segment-zh-seg-1')).toHaveValue('');

    fireEvent.change(screen.getByTestId('listening-edit-segment-zh-seg-2'), {
      target: { value: '   ' },
    });
    expect('transcriptZh' in findSegment(last(), 'seg-2')).toBe(false);
    expect(screen.getByTestId('listening-edit-segment-zh-seg-2')).toHaveValue('');
  });

  it('parses decimal seconds, trims input and keeps the other bound intact', () => {
    const { last, frozen } = renderStateful(listeningBlock);
    fireEvent.change(screen.getByTestId('listening-edit-segment-start-seg-2'), {
      target: { value: '45.5' },
    });
    expect(findSegment(last(), 'seg-2').startSec).toBe(45.5);
    expect('endSec' in findSegment(last(), 'seg-2')).toBe(false);
    expect(findSegment(last(), 'seg-1')).toBe(frozen.segments[0]);

    fireEvent.change(screen.getByTestId('listening-edit-segment-end-seg-2'), { target: { value: '60' } });
    expect(findSegment(last(), 'seg-2').endSec).toBe(60);
    expect(findSegment(last(), 'seg-2').startSec).toBe(45.5);
    expect(findSegment(last(), 'seg-2').calibrated).toBe(false);
    expect(findSegment(last(), 'seg-1').startSec).toBe(0);
    expect(findSegment(last(), 'seg-1').endSec).toBe(75);

    fireEvent.change(screen.getByTestId('listening-edit-segment-start-seg-2'), {
      target: { value: ' 30 ' },
    });
    expect(findSegment(last(), 'seg-2').startSec).toBe(30);
    expect(findSegment(last(), 'seg-2').endSec).toBe(60);
  });

  it('clears a bound and never commits invalid or negative seconds', () => {
    const { last, calls } = renderStateful(listeningBlock);
    const start1 = screen.getByTestId('listening-edit-segment-start-seg-1');
    fireEvent.change(start1, { target: { value: 'abc' } });
    const cleared = findSegment(last(), 'seg-1');
    expect('startSec' in cleared).toBe(false);
    expect(cleared.endSec).toBe(75);
    expect(start1).toHaveValue('abc');

    fireEvent.change(start1, { target: { value: '2' } });
    expect(findSegment(last(), 'seg-1').startSec).toBe(2);
    expect(start1).toHaveValue('2');

    const before = calls.length;
    const start2 = screen.getByTestId('listening-edit-segment-start-seg-2');
    fireEvent.change(start2, { target: { value: '-3' } });
    expect(calls).toHaveLength(before);
    expect('startSec' in findSegment(last(), 'seg-2')).toBe(false);
    expect(start2).toHaveValue('-3');

    fireEvent.change(start2, { target: { value: '0' } });
    expect(calls.length).toBe(before + 1);
    expect(findSegment(last(), 'seg-2').startSec).toBe(0);
    expect('startSec' in findSegment(last(), 'seg-2')).toBe(true);
    expect(start2).toHaveValue('0');
  });
});
