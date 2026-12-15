import { useState } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { KNOWLEDGE_TAG_LABELS } from '../../shared/labels';
import { KNOWLEDGE_TAG_OPTIONS } from '../edit-helpers';
import type { ListeningSyncBlock } from '../types';
import { QuickEditView } from '../QuickEditView';
import {
  blockWith,
  blockWithoutQuestions,
  deepFreeze,
  findQuestion,
  findSegment,
  listeningBlock,
  segmentAt,
} from './edit-fixtures';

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

describe('QuickEditView question fields', () => {
  it('renders current question values and every knowledge tag option', () => {
    renderStateful(listeningBlock);
    expect(screen.getByTestId('listening-edit-question-q-1')).toBeInTheDocument();
    expect(screen.getByTestId('listening-edit-question-number-q-1')).toHaveValue('1');
    expect(screen.getByTestId('listening-edit-question-stem-q-1')).toHaveValue(
      'When will the reading corner open?',
    );
    expect(screen.getByTestId('listening-edit-question-option-q-1-0')).toHaveValue('Next Monday.');
    expect(screen.getByTestId('listening-edit-question-option-q-1-1')).toHaveValue('Next Friday.');
    expect(screen.getByTestId('listening-edit-question-option-q-1-2')).toHaveValue('This Monday.');
    expect(screen.getByTestId('listening-edit-question-option-q-1-3')).toHaveValue('Next month.');
    expect(screen.getByTestId('listening-edit-question-answer-q-1')).toHaveValue('A');
    expect(screen.getByTestId('listening-edit-question-evidence-q-1')).toHaveValue(
      'The school library will open a new reading corner next Monday.',
    );
    expect(screen.getByTestId('listening-edit-question-analysis-q-1')).toHaveValue(
      'ANALYSIS_SENTINEL_Q1：原文明确提到 next Monday。',
    );
    const tagSelect = screen.getByTestId('listening-edit-question-tag-q-1');
    expect(tagSelect).toHaveValue('listening_detail');
    const tagOptions = within(tagSelect).getAllByRole('option');
    expect(tagOptions.map((option) => option.getAttribute('value'))).toEqual([...KNOWLEDGE_TAG_OPTIONS]);
    expect(tagOptions.map((option) => option.textContent)).toEqual(
      KNOWLEDGE_TAG_OPTIONS.map((tag) => KNOWLEDGE_TAG_LABELS[tag]),
    );
    expect(screen.getByTestId('listening-edit-question-evidence-q-4')).toHaveValue('');
    expect(screen.getByTestId('listening-edit-question-tag-q-4')).toHaveValue('listening_inference');
  });

  it('edits the question number and stem immutably', () => {
    const { last, frozen } = renderStateful(listeningBlock);
    fireEvent.change(screen.getByTestId('listening-edit-question-number-q-1'), {
      target: { value: '7' },
    });
    let next = last();
    expect(findQuestion(next, 'q-1').number).toBe('7');
    expect(findQuestion(next, 'q-2')).toBe(findQuestion(frozen, 'q-2'));
    expect(findQuestion(frozen, 'q-1').number).toBe('1');
    expect(screen.getByTestId('listening-edit-question-number-q-1')).toHaveValue('7');
    const afterNumber = next;

    fireEvent.change(screen.getByTestId('listening-edit-question-stem-q-3'), {
      target: { value: 'What must students bring?' },
    });
    next = last();
    expect(findQuestion(next, 'q-3').stem).toBe('What must students bring?');
    // The already-edited q-1 and q-2 keep their identity; untouched q-4 stays shared.
    expect(findQuestion(next, 'q-1')).toBe(findQuestion(afterNumber, 'q-1'));
    expect(findQuestion(next, 'q-2')).toBe(findQuestion(afterNumber, 'q-2'));
    expect(findQuestion(next, 'q-4')).toBe(findQuestion(frozen, 'q-4'));
    expect(findQuestion(frozen, 'q-3').stem).toBe('What should students bring to the reading corner?');
    expect(screen.getByTestId('listening-edit-question-stem-q-3')).toHaveValue('What must students bring?');
  });

  it('edits one option text without touching the other options or questions', () => {
    const { last, frozen } = renderStateful(listeningBlock);
    const answerSelect = screen.getByTestId('listening-edit-question-answer-q-1');
    const analysis = screen.getByTestId('listening-edit-question-analysis-q-1');
    fireEvent.change(screen.getByTestId('listening-edit-question-option-q-1-0'), {
      target: { value: 'Next Tuesday.' },
    });
    fireEvent.change(screen.getByTestId('listening-edit-question-option-q-1-2'), {
      target: { value: 'This Friday.' },
    });
    const next = last();
    const edited = findQuestion(next, 'q-1');
    expect(edited.options).toEqual([
      { label: 'A', text: 'Next Tuesday.' },
      { label: 'B', text: 'Next Friday.' },
      { label: 'C', text: 'This Friday.' },
      { label: 'D', text: 'Next month.' },
    ]);
    expect(findQuestion(next, 'q-2')).toBe(findQuestion(frozen, 'q-2'));
    expect(edited.answer).toBe('A');
    expect(edited.analysis).toBe(findQuestion(frozen, 'q-1').analysis);
    expect(edited.evidenceQuote).toBe(findQuestion(frozen, 'q-1').evidenceQuote);
    expect(findQuestion(frozen, 'q-1').options[0]?.text).toBe('Next Monday.');
    expect(screen.getByTestId('listening-edit-question-option-q-1-2')).toHaveValue('This Friday.');
    expect(answerSelect).toHaveValue('A');
    expect(analysis).toHaveValue('ANALYSIS_SENTINEL_Q1：原文明确提到 next Monday。');
  });

  it('changes the answer through the select and offers an empty choice for blank answers', () => {
    const { last, frozen } = renderStateful(listeningBlock);
    const select = screen.getByTestId('listening-edit-question-answer-q-1');
    fireEvent.change(select, { target: { value: 'C' } });
    expect(findQuestion(last(), 'q-1').answer).toBe('C');
    expect(findQuestion(last(), 'q-1').options).toBe(findQuestion(frozen, 'q-1').options);
    expect(findQuestion(last(), 'q-2')).toBe(findQuestion(frozen, 'q-2'));
    expect(select).toHaveValue('C');

    cleanup();
    const blankQuestion = { ...findQuestion(listeningBlock, 'q-1'), answer: '' };
    const blank = blockWith({
      segments: [
        { ...segmentAt(listeningBlock, 0), questions: [blankQuestion, findQuestion(listeningBlock, 'q-2')] },
        segmentAt(listeningBlock, 1),
      ],
    });
    const blankHarness = renderStateful(blank);
    const blankSelect = screen.getByTestId('listening-edit-question-answer-q-1');
    expect(blankSelect).toHaveValue('');
    expect(within(blankSelect).getAllByRole('option').map((option) => option.getAttribute('value'))).toEqual([
      'A',
      'B',
      'C',
      'D',
      '',
    ]);
    expect(within(blankSelect).getByRole('option', { name: '（未选择）' })).toBeInTheDocument();
    fireEvent.change(blankSelect, { target: { value: 'B' } });
    expect(findQuestion(blankHarness.last(), 'q-1').answer).toBe('B');
    expect(blankSelect).toHaveValue('B');
  });

  it('updates the knowledge tag for every allowed tag', () => {
    const { last, frozen } = renderStateful(listeningBlock);
    const select = screen.getByTestId('listening-edit-question-tag-q-1');
    for (const tag of KNOWLEDGE_TAG_OPTIONS) {
      fireEvent.change(select, { target: { value: tag } });
      const edited = findQuestion(last(), 'q-1');
      expect(edited.knowledgeTag).toBe(tag);
      expect(edited.stem).toBe(findQuestion(frozen, 'q-1').stem);
      expect(edited.answer).toBe('A');
      expect(edited.analysis).toBe(findQuestion(frozen, 'q-1').analysis);
      expect(findQuestion(last(), 'q-2')).toBe(findQuestion(frozen, 'q-2'));
      expect(select).toHaveValue(tag);
    }
  });

  it('edits and clears the optional evidence quote', () => {
    const { last, frozen } = renderStateful(listeningBlock);
    const evidence = screen.getByTestId('listening-edit-question-evidence-q-1');
    fireEvent.change(evidence, { target: { value: 'Updated evidence sentence.' } });
    expect(findQuestion(last(), 'q-1').evidenceQuote).toBe('Updated evidence sentence.');
    expect(findQuestion(last(), 'q-1').stem).toBe(findQuestion(frozen, 'q-1').stem);
    expect(findQuestion(last(), 'q-1').analysis).toBe(findQuestion(frozen, 'q-1').analysis);
    expect(evidence).toHaveValue('Updated evidence sentence.');

    fireEvent.change(evidence, { target: { value: '   ' } });
    expect('evidenceQuote' in findQuestion(last(), 'q-1')).toBe(false);
    expect(evidence).toHaveValue('');

    const evidence4 = screen.getByTestId('listening-edit-question-evidence-q-4');
    fireEvent.change(evidence4, { target: { value: 'A new quote for q4.' } });
    expect(findQuestion(last(), 'q-4').evidenceQuote).toBe('A new quote for q4.');
    fireEvent.change(evidence4, { target: { value: '' } });
    expect('evidenceQuote' in findQuestion(last(), 'q-4')).toBe(false);
    expect(evidence4).toHaveValue('');
    expect(findQuestion(frozen, 'q-4').evidenceQuote).toBeUndefined();
  });

  it('edits the analysis text without touching the other fields', () => {
    const { last, frozen } = renderStateful(listeningBlock);
    const analysis = screen.getByTestId('listening-edit-question-analysis-q-2');
    fireEvent.change(analysis, { target: { value: '新解析：注意 two books。' } });
    const edited = findQuestion(last(), 'q-2');
    expect(edited.analysis).toBe('新解析：注意 two books。');
    expect(edited.stem).toBe(findQuestion(frozen, 'q-2').stem);
    expect(edited.evidenceQuote).toBe(findQuestion(frozen, 'q-2').evidenceQuote);
    expect(findQuestion(last(), 'q-1')).toBe(findQuestion(frozen, 'q-1'));
    expect(analysis).toHaveValue('新解析：注意 two books。');
    expect(findQuestion(frozen, 'q-2').analysis).toBe('ANALYSIS_SENTINEL_Q2：原文明确提到 two books。');
  });
});

describe('QuickEditView question add and remove', () => {
  it('appends a question with the next q-N id, number and schema defaults', () => {
    const { last, frozen } = renderStateful(listeningBlock);
    fireEvent.click(screen.getByTestId('listening-edit-add-question-seg-2'));
    const next = last();
    expect(segmentAt(next, 1).questions.map((question) => question.id)).toEqual(['q-3', 'q-4', 'q-5']);
    expect(findQuestion(next, 'q-5')).toEqual({
      id: 'q-5',
      number: '5',
      stem: '',
      options: [
        { label: 'A', text: '' },
        { label: 'B', text: '' },
        { label: 'C', text: '' },
        { label: 'D', text: '' },
      ],
      answer: 'A',
      knowledgeTag: 'listening_detail',
      analysis: '',
    });
    expect('evidenceQuote' in findQuestion(next, 'q-5')).toBe(false);
    expect(findSegment(next, 'seg-1')).toBe(findSegment(frozen, 'seg-1'));
    expect(screen.getByTestId('listening-edit-question-q-5')).toBeInTheDocument();
    expect(screen.getByTestId('listening-edit-question-number-q-5')).toHaveValue('5');

    fireEvent.click(screen.getByTestId('listening-edit-add-question-seg-2'));
    const second = last();
    expect(segmentAt(second, 1).questions.map((question) => question.id)).toEqual(['q-3', 'q-4', 'q-5', 'q-6']);
    expect(findQuestion(second, 'q-6').number).toBe('6');
  });

  it('continues ids and numbers after hand-written gaps', () => {
    const gap = blockWith({
      segments: [
        {
          ...segmentAt(listeningBlock, 0),
          questions: [
            findQuestion(listeningBlock, 'q-1'),
            { ...findQuestion(listeningBlock, 'q-2'), id: 'q-9', number: '9' },
          ],
        },
        segmentAt(listeningBlock, 1),
      ],
    });
    const { last } = renderStateful(gap);
    fireEvent.click(screen.getByTestId('listening-edit-add-question-seg-1'));
    expect(findQuestion(last(), 'q-10').number).toBe('10');
    expect(segmentAt(last(), 0).questions.map((question) => question.id)).toEqual(['q-1', 'q-9', 'q-10']);
    fireEvent.click(screen.getByTestId('listening-edit-add-question-seg-1'));
    expect(findQuestion(last(), 'q-11').number).toBe('11');
  });

  it('removes a question and shows the per-segment empty hint', () => {
    const { last, frozen } = renderStateful(listeningBlock);
    fireEvent.click(screen.getByTestId('listening-edit-remove-question-q-2'));
    let next = last();
    expect(segmentAt(next, 0).questions.map((question) => question.id)).toEqual(['q-1']);
    expect(findSegment(next, 'seg-2')).toBe(findSegment(frozen, 'seg-2'));
    expect(screen.queryByTestId('listening-edit-question-q-2')).not.toBeInTheDocument();
    expect(screen.getByTestId('listening-edit-question-q-1')).toBeInTheDocument();
    expect(screen.queryByTestId('listening-edit-segment-empty-seg-1')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('listening-edit-remove-question-q-1'));
    next = last();
    expect(segmentAt(next, 0).questions).toEqual([]);
    expect(screen.getByTestId('listening-edit-segment-empty-seg-1')).toBeInTheDocument();
    expect(screen.queryByTestId('listening-edit-question-q-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('listening-edit-question-q-3')).toBeInTheDocument();
  });

  it('starts a question sequence at q-1 with number 1 for an empty segment', () => {
    const { last } = renderStateful(blockWithoutQuestions());
    expect(screen.getByTestId('listening-edit-segment-empty-seg-1')).toBeInTheDocument();
    expect(screen.getByTestId('listening-edit-segment-empty-seg-2')).toBeInTheDocument();
    expect(screen.queryByTestId('listening-edit-question-q-1')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('listening-edit-add-question-seg-1'));
    const added = findQuestion(last(), 'q-1');
    expect(added.number).toBe('1');
    expect(added.id).toBe('q-1');
    expect('evidenceQuote' in added).toBe(false);
    expect(screen.queryByTestId('listening-edit-segment-empty-seg-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('listening-edit-segment-empty-seg-2')).toBeInTheDocument();
    expect(screen.getByTestId('listening-edit-question-q-1')).toBeInTheDocument();
  });
});
