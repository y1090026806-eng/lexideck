import { describe, expect, it } from 'vitest';
import {
  addQuestion,
  addSegment,
  patchAnswer,
  patchEvidenceQuote,
  patchOptionText,
  patchQuestionAnalysis,
  patchQuestionNumber,
  patchQuestionStem,
  patchQuestionTag,
  removeQuestion,
} from '../edit-helpers';
import type { ListeningQuestion, ListeningSegment, ListeningSyncBlock } from '../types';
import { blockWith, listeningBlock } from './edit-fixtures';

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

describe('question helpers', () => {
  it('adds a question with A-D options and defaults, continuing the numbering', () => {
    const next = addQuestion(listeningBlock, 'seg-2');
    expect(next.segments).toHaveLength(2);
    expect(seg(next, 'seg-1').questions).toHaveLength(2);
    const addedSeg = seg(next, 'seg-2');
    expect(addedSeg.questions).toHaveLength(3);
    const added = addedSeg.questions[2];
    expect(added).toMatchObject({
      id: 'q-5',
      number: '5',
      stem: '',
      answer: 'A',
      knowledgeTag: 'listening_detail',
      analysis: '',
      options: [
        { label: 'A', text: '' },
        { label: 'B', text: '' },
        { label: 'C', text: '' },
        { label: 'D', text: '' },
      ],
    });
    expect(added !== undefined && 'evidenceQuote' in added).toBe(false);
    expect(listeningBlock.segments[1]?.questions).toHaveLength(2);
  });

  it('numbers the first question of an empty block 1 and skips occupied numbers', () => {
    const empty: ListeningSyncBlock = blockWith({ segments: [] });
    const withSeg = addSegment(empty);
    const added = addQuestion(withSeg, 'seg-1');
    expect(q(added, 'q-1').number).toBe('1');

    const custom = blockWith({
      segments: [
        {
          ...seg(listeningBlock, 'seg-1'),
          questions: [{ ...q(listeningBlock, 'q-1'), id: 'q-9', number: '7' }],
        },
      ],
    });
    const addedCustom = addQuestion(custom, 'seg-1');
    expect(addedCustom.segments[0]?.questions[1]?.id).toBe('q-10');
    expect(addedCustom.segments[0]?.questions[1]?.number).toBe('8');
  });

  it('ignores non-numeric section labels when choosing the next number', () => {
    const sectioned = blockWith({
      segments: [
        {
          ...seg(listeningBlock, 'seg-1'),
          questions: [{ ...q(listeningBlock, 'q-1'), number: '2-1' }],
        },
      ],
    });
    const added = addQuestion(sectioned, 'seg-1').segments[0]?.questions[1];
    expect(added?.number).toBe('2');
  });

  it('removes a question from any segment; unknown ids are a no-op', () => {
    const withoutQ2 = removeQuestion(listeningBlock, 'q-2');
    expect(seg(withoutQ2, 'seg-1').questions.map((item) => item.id)).toEqual(['q-1']);
    expect(seg(withoutQ2, 'seg-2').questions.map((item) => item.id)).toEqual(['q-3', 'q-4']);
    expect(removeQuestion(listeningBlock, 'q-404')).toBe(listeningBlock);
  });

  it('patches number, stem, tag and analysis', () => {
    const numbered = patchQuestionNumber(listeningBlock, 'q-4', '4-1');
    expect(q(numbered, 'q-4').number).toBe('4-1');
    expect(patchQuestionNumber(numbered, 'q-4', '4-1')).toBe(numbered);

    const stemmed = patchQuestionStem(listeningBlock, 'q-2', 'How many books may students borrow?');
    expect(q(stemmed, 'q-2').stem).toBe('How many books may students borrow?');
    expect(patchQuestionStem(stemmed, 'q-2', 'How many books may students borrow?')).toBe(stemmed);

    const tagged = patchQuestionTag(listeningBlock, 'q-1', 'listening_inference');
    expect(q(tagged, 'q-1').knowledgeTag).toBe('listening_inference');
    expect(q(tagged, 'q-2').knowledgeTag).toBe('listening_detail');
    expect(patchQuestionTag(tagged, 'q-1', 'listening_inference')).toBe(tagged);

    const analysed = patchQuestionAnalysis(listeningBlock, 'q-3', '新解析');
    expect(q(analysed, 'q-3').analysis).toBe('新解析');
    expect(patchQuestionAnalysis(analysed, 'q-3', '新解析')).toBe(analysed);
    expect(patchQuestionAnalysis(listeningBlock, 'q-404', 'X')).toBe(listeningBlock);
  });

  it('patches one option text by 0-based index and ignores out-of-range indexes', () => {
    const patched = patchOptionText(listeningBlock, 'q-1', 1, 'Next Tuesday.');
    expect(q(patched, 'q-1').options.map((option) => option.text)).toEqual([
      'Next Monday.',
      'Next Tuesday.',
      'This Monday.',
      'Next month.',
    ]);
    expect(q(patched, 'q-2').options.map((option) => option.text)).toEqual([
      'One.',
      'Two.',
      'Three.',
      'Four.',
    ]);
    expect(patchOptionText(patched, 'q-1', 1, 'Next Tuesday.')).toBe(patched);
    expect(patchOptionText(listeningBlock, 'q-1', 9, 'X')).toBe(listeningBlock);
    expect(patchOptionText(listeningBlock, 'q-1', -1, 'X')).toBe(listeningBlock);
  });

  it('patches the answer label', () => {
    const next = patchAnswer(listeningBlock, 'q-4', 'B');
    expect(q(next, 'q-4').answer).toBe('B');
    expect(patchAnswer(next, 'q-4', 'B')).toBe(next);
    expect(patchAnswer(listeningBlock, 'q-404', 'A')).toBe(listeningBlock);
  });

  it('sets the evidence quote and deletes the optional key when cleared', () => {
    const set = patchEvidenceQuote(listeningBlock, 'q-4', 'The corner opens at eight.');
    expect(q(set, 'q-4').evidenceQuote).toBe('The corner opens at eight.');
    expect(patchEvidenceQuote(set, 'q-4', 'The corner opens at eight.')).toBe(set);

    const cleared = patchEvidenceQuote(listeningBlock, 'q-1', '');
    expect(q(cleared, 'q-1').evidenceQuote).toBeUndefined();
    expect('evidenceQuote' in q(cleared, 'q-1')).toBe(false);

    expect(patchEvidenceQuote(listeningBlock, 'q-4', '   ')).toBe(listeningBlock);
    expect(patchEvidenceQuote(listeningBlock, 'q-404', 'X')).toBe(listeningBlock);
  });
});
