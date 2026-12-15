import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ListeningSyncBlock } from '../types';
import { QuickEditView } from '../QuickEditView';
import {
  blockWith,
  deepFreeze,
  findSegment,
  listeningBlock,
  segmentAt,
} from './edit-fixtures';

/**
 * Behavioural tests for the listening QuickEdit form's shell: title, initial
 * rendering, external prop sync and the honest no-provider audio fallback.
 * Segment editing lives in `quick-edit-segments.test.tsx`, question fields in
 * `quick-edit-questions.test.tsx` and real uploads in `quick-edit-media.test.tsx`.
 */

afterEach(cleanup);

interface Calls {
  calls: ListeningSyncBlock[];
  onChange: (next: ListeningSyncBlock) => void;
  last: () => ListeningSyncBlock;
}

function makeCalls(): Calls {
  const calls: ListeningSyncBlock[] = [];
  const onChange = (next: ListeningSyncBlock): void => {
    calls.push(next);
  };
  const last = (): ListeningSyncBlock => {
    const value = calls[calls.length - 1];
    if (value === undefined) throw new Error('onChange was not called');
    return value;
  };
  return { calls, onChange, last };
}

/** Stateful host: keeps the latest block so controlled inputs re-render. */
function renderStateful(initial: ListeningSyncBlock): Calls & { frozen: ListeningSyncBlock } {
  const frozen = deepFreeze(initial);
  const { calls, onChange, last } = makeCalls();
  function Harness() {
    const [block, setBlock] = useState<ListeningSyncBlock>(frozen);
    return (
      <QuickEditView
        block={block}
        onChange={(next) => {
          onChange(next);
          setBlock(next);
        }}
      />
    );
  }
  render(<Harness />);
  return { calls, onChange, last, frozen };
}

/** Controlled host: the block only changes when the test rerenders it. */
function renderControlled(
  initial: ListeningSyncBlock,
  onChange: (next: ListeningSyncBlock) => void,
): { frozen: ListeningSyncBlock; rerenderWith: (next: ListeningSyncBlock) => void } {
  const frozen = deepFreeze(initial);
  const utils = render(<QuickEditView block={frozen} onChange={onChange} />);
  return {
    frozen,
    rerenderWith: (next: ListeningSyncBlock) => {
      utils.rerender(<QuickEditView block={deepFreeze(next)} onChange={onChange} />);
    },
  };
}

describe('QuickEditView rendering and title', () => {
  it('renders the title, audio strip and every segment and question control', () => {
    renderStateful(listeningBlock);
    expect(screen.getByTestId('listening-edit')).toBeInTheDocument();
    const toolbar = screen.getByTestId('listening-edit-toolbar');
    expect(toolbar).toContainElement(screen.getByTestId('listening-edit-title'));
    expect(toolbar).toContainElement(screen.getByTestId('listening-edit-audio'));
    expect(screen.getByTestId('listening-edit-title')).toHaveValue('听力精讲：校园广播');
    expect(screen.getByTestId('listening-edit-audio')).toBeInTheDocument();
    expect(screen.getByTestId('listening-edit-segment-seg-1')).toBeInTheDocument();
    expect(screen.getByTestId('listening-edit-segment-seg-2')).toBeInTheDocument();
    expect(screen.getByTestId('listening-edit-segment-seg-1')).toHaveAttribute('data-calibrated', 'true');
    expect(screen.getByTestId('listening-edit-segment-seg-2')).toHaveAttribute('data-calibrated', 'false');
    for (const questionId of ['q-1', 'q-2', 'q-3', 'q-4']) {
      expect(screen.getByTestId(`listening-edit-question-${questionId}`)).toBeInTheDocument();
    }
    expect(screen.getByTestId('listening-edit-question-option-q-1-0')).toHaveValue('Next Monday.');
    expect(screen.getByTestId('listening-edit-question-stem-q-4')).toHaveValue("What is the speaker's purpose?");
    expect(screen.getByTestId('listening-edit-add-segment')).toBeEnabled();
  });

  it('edits the title immutably and accepts an empty title', () => {
    const { last, frozen } = renderStateful(listeningBlock);
    const title = screen.getByTestId('listening-edit-title');
    fireEvent.change(title, { target: { value: '新标题：听力精讲' } });
    const next = last();
    expect(next.title).toBe('新标题：听力精讲');
    expect(next).not.toBe(frozen);
    expect(next.segments).toBe(frozen.segments);
    expect(frozen.title).toBe('听力精讲：校园广播');
    expect(title).toHaveValue('新标题：听力精讲');

    fireEvent.change(title, { target: { value: '' } });
    expect(last().title).toBe('');
    expect(title).toHaveValue('');
  });
});

describe('QuickEditView external updates', () => {
  it('keeps the form in sync when the block prop changes externally', () => {
    const { calls, onChange } = makeCalls();
    const { rerenderWith, frozen } = renderControlled(listeningBlock, onChange);
    expect(calls).toHaveLength(0);
    rerenderWith({
      ...listeningBlock,
      title: '外部标题',
      segments: [
        {
          ...segmentAt(listeningBlock, 0),
          label: '外部段落',
          startSec: 12,
          endSec: 34,
          transcriptEn: '外部英文原文',
        },
        segmentAt(listeningBlock, 1),
      ],
    });
    expect(calls).toHaveLength(0);
    expect(screen.getByTestId('listening-edit-title')).toHaveValue('外部标题');
    expect(screen.getByTestId('listening-edit-segment-label-seg-1')).toHaveValue('外部段落');
    expect(screen.getByTestId('listening-edit-segment-start-seg-1')).toHaveValue('12');
    expect(screen.getByTestId('listening-edit-segment-end-seg-1')).toHaveValue('34');
    expect(screen.getByTestId('listening-edit-segment-en-seg-1')).toHaveValue('外部英文原文');
    expect(findSegment(frozen, 'seg-1').label).toBe('Text 1');
  });
});

describe('QuickEditView audio strip without a provider', () => {
  it('degrades honestly for an unbound block and ignores file picks', () => {
    const { calls } = renderStateful(listeningBlock);
    expect(screen.getByTestId('listening-edit-audio-hint')).toHaveTextContent('当前页面未接入音频库');
    expect(screen.getByTestId('listening-edit-audio-name')).toHaveTextContent('未绑定音频');
    expect(screen.getByTestId('listening-edit-upload-button')).toBeDisabled();
    expect(screen.queryByTestId('listening-edit-audio-error')).not.toBeInTheDocument();
    const input = screen.getByTestId('listening-edit-upload-input');
    expect(input.getAttribute('accept')).toContain('audio/*');
    expect(input.getAttribute('accept')).toContain('.mp3');
    fireEvent.change(input, { target: { files: [new File(['x'], 'listen.mp3', { type: 'audio/mpeg' })] } });
    expect(calls).toHaveLength(0);
  });

  it('shows a bound asset honestly when no provider is available', () => {
    const { onChange } = makeCalls();
    renderControlled(blockWith({ audioAssetId: 'audio-existing' }), onChange);
    expect(screen.getByTestId('listening-edit-audio-name')).toHaveTextContent(
      '已绑定音频（当前页面未接入音频库）',
    );
    expect(screen.getByTestId('listening-edit-audio-hint')).toBeInTheDocument();
    expect(screen.getByTestId('listening-edit-upload-button')).toBeDisabled();
    expect(screen.getByTestId('listening-edit-upload-button')).toHaveTextContent('替换音频');
  });
});
