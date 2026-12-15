import { describe, expect, it } from 'vitest';
import {
  addDistractor,
  nextDistractorLabel,
  patchAnalysis,
  patchAnswer,
  patchDistractorReason,
  patchOptionText,
  patchParagraph,
  patchQuestion,
  removeDistractor,
} from '../edit-helpers';
import type { ReadingMcqBlock, ReadingQuestion } from '../types';
import { readingBlock } from './fixtures';

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreeze(child);
    }
  }
  return value;
}

function question(block: ReadingMcqBlock, id: string): ReadingQuestion {
  const found = block.questions.find((item) => item.id === id);
  if (found === undefined) {
    throw new Error(`missing question ${id}`);
  }
  return found;
}

function frozenBlock(): ReadingMcqBlock {
  return deepFreeze(structuredClone(readingBlock));
}

const ALL_LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

describe('nextDistractorLabel', () => {
  it('picks the first free option label, then the first free A–Z letter, then null', () => {
    const q4 = question(readingBlock, 'q-4');
    expect(nextDistractorLabel(q4)).toBe('A');

    const allOptionsUsed: ReadingQuestion = {
      ...q4,
      analysis: {
        ...q4.analysis,
        distractors: q4.options.map((option) => ({ label: option.label, reason: '' })),
      },
    };
    expect(nextDistractorLabel(allOptionsUsed)).toBe('E');

    const crowded: ReadingQuestion = {
      ...q4,
      analysis: {
        ...q4.analysis,
        distractors: ALL_LETTERS.map((label) => ({ label, reason: '' })),
      },
    };
    expect(nextDistractorLabel(crowded)).toBeNull();
  });
});

describe('distractor helpers', () => {
  it('adds a distractor with the next label without mutating the original block', () => {
    const original = frozenBlock();
    const next = addDistractor(original, 'q-4');

    expect(next).not.toBe(original);
    expect(question(next, 'q-4').analysis.distractors).toEqual([
      { label: 'B', reason: 'They record their growth carefully, so they are not careless.' },
      { label: 'A', reason: '' },
    ]);
    expect(question(original, 'q-4').analysis.distractors).toHaveLength(1);
    expect(next.questions[0]).toBe(original.questions[0]);
    expect(question(next, 'q-4').answer).toBe('C');
    expect(question(next, 'q-4').knowledgeTag).toBe('reading_inference');
  });

  it('treats addDistractor as a no-op when no label is free or the question is unknown', () => {
    const q4 = question(readingBlock, 'q-4');
    const crowded: ReadingQuestion = {
      ...q4,
      analysis: {
        ...q4.analysis,
        distractors: ALL_LETTERS.map((label) => ({ label, reason: '' })),
      },
    };
    const block = deepFreeze({ ...readingBlock, questions: [crowded] });

    expect(addDistractor(block, 'q-4')).toBe(block);
    expect(addDistractor(block, 'missing')).toBe(block);
  });

  it('removes only the matching distractor and leaves everything else intact', () => {
    const original = frozenBlock();
    const next = removeDistractor(original, 'q-1', 'B');

    expect(next).not.toBe(original);
    expect(question(next, 'q-1').analysis.distractors).toEqual([
      { label: 'C', reason: 'No farm outside the city is mentioned in the passage.' },
    ]);
    expect(question(original, 'q-1').analysis.distractors).toHaveLength(2);
    expect(question(next, 'q-1').analysis.whyCorrect).toBe(
      question(original, 'q-1').analysis.whyCorrect,
    );
    expect(question(next, 'q-1').evidenceAnchorId).toBe('anchor-q1');

    // A missing label leaves content unchanged and still returns a new block.
    const unchanged = removeDistractor(original, 'q-1', 'Z');
    expect(unchanged).not.toBe(original);
    expect(unchanged.questions).toEqual(original.questions);
  });
});

describe('field patch helpers', () => {
  it('patches a paragraph while preserving its id and anchors', () => {
    const original = frozenBlock();
    const next = patchParagraph(original, 'p-2', { en: 'New sentence.', zh: '新翻译' });

    expect(next.paragraphs[1]).toMatchObject({ id: 'p-2', en: 'New sentence.', zh: '新翻译' });
    expect(next.paragraphs[1]?.anchors).toEqual(original.paragraphs[1]?.anchors);
    expect(next.paragraphs[0]).toBe(original.paragraphs[0]);
    expect(original.paragraphs[1]?.en).toContain('twice a week');
    expect(next.questions).toBe(original.questions);
  });

  it('patches an option text, the answer and the analysis without touching labels or tags', () => {
    const original = frozenBlock();

    const option = patchOptionText(original, 'q-2', 'B', 'Every two weeks.');
    expect(question(option, 'q-2').options.map((item) => item.label)).toEqual(['A', 'B', 'C', 'D']);
    expect(question(option, 'q-2').options[1]?.text).toBe('Every two weeks.');
    expect(question(option, 'q-2').answer).toBe('B');
    expect(question(option, 'q-2').evidenceAnchorId).toBe('anchor-q2');
    expect(question(option, 'q-1')).toBe(original.questions[0]);

    const answered = patchAnswer(original, 'q-1', 'C');
    expect(question(answered, 'q-1').answer).toBe('C');
    expect(question(answered, 'q-1').options).toBe(question(original, 'q-1').options);

    const analysed = patchAnalysis(original, 'q-1', {
      whyCorrect: 'New reason.',
      takeaway: 'New rule.',
    });
    expect(question(analysed, 'q-1').analysis).toEqual({
      whyCorrect: 'New reason.',
      distractors: question(original, 'q-1').analysis.distractors,
      takeaway: 'New rule.',
    });

    const distractor = patchDistractorReason(original, 'q-1', 'C', 'Updated reason.');
    expect(question(distractor, 'q-1').analysis.distractors).toEqual([
      { label: 'B', reason: 'The passage never mentions selling vegetables at the market.' },
      { label: 'C', reason: 'Updated reason.' },
    ]);
    expect(question(distractor, 'q-1').analysis.whyCorrect).toBe(
      question(original, 'q-1').analysis.whyCorrect,
    );
    expect(question(distractor, 'q-1')).not.toBe(question(original, 'q-1'));
  });

  it('applies patchQuestion only to the target question and keeps a frozen input valid', () => {
    const original = frozenBlock();
    const next = patchQuestion(original, 'q-3', (current) => ({ ...current, stem: 'New stem?' }));

    expect(question(next, 'q-3').stem).toBe('New stem?');
    expect(question(next, 'q-3').options).toBe(question(original, 'q-3').options);
    expect(question(next, 'q-3').analysis).toBe(question(original, 'q-3').analysis);
    expect(next.questions[0]).toBe(original.questions[0]);
    expect(original.questions[2]?.stem).toBe(readingBlock.questions[2]?.stem);

    // The frozen original is byte-for-byte unchanged after every helper ran.
    expect(JSON.parse(JSON.stringify(original))).toEqual(readingBlock);
  });
});
