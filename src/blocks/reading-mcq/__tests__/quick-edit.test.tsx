import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReadingQuickEditView } from '../QuickEditView';
import type { ReadingMcqBlock } from '../types';
import { blockWith, readingBlock } from './fixtures';

afterEach(cleanup);

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreeze(child);
    }
  }
  return value;
}

function question(block: ReadingMcqBlock, id: string) {
  const found = block.questions.find((item) => item.id === id);
  if (found === undefined) {
    throw new Error(`missing question ${id}`);
  }
  return found;
}

interface EditHarness {
  frozen: ReadingMcqBlock;
  lastChange: () => ReadingMcqBlock;
  changeCount: () => number;
}

function setup(): EditHarness {
  const frozen = deepFreeze(structuredClone(readingBlock));
  const onChange = vi.fn<(next: ReadingMcqBlock) => void>();
  render(<ReadingQuickEditView block={frozen} onChange={onChange} />);
  const lastChange = (): ReadingMcqBlock => {
    const calls = onChange.mock.calls;
    const last = calls[calls.length - 1];
    if (last === undefined) {
      throw new Error('expected at least one onChange call');
    }
    return last[0];
  };
  return { frozen, lastChange, changeCount: () => onChange.mock.calls.length };
}

function expectFrozenIntact(frozen: ReadingMcqBlock): void {
  expect(JSON.parse(JSON.stringify(frozen))).toEqual(readingBlock);
}

describe('ReadingQuickEditView · controlled fields', () => {
  it('renders every editable field with the block values', () => {
    setup();
    expect(screen.getByTestId('reading-edit')).toHaveTextContent('快速校对 · 阅读理解');
    expect(screen.getByTestId('edit-title')).toHaveValue(readingBlock.title);
    expect(screen.getByTestId('reading-edit')).toHaveTextContent('题目（4）');
    expect(screen.getByTestId('reading-edit')).toHaveTextContent('题号、标签与原文依据由导入数据决定');

    for (const paragraph of readingBlock.paragraphs) {
      expect(screen.getByTestId(`edit-paragraph-en-${paragraph.id}`)).toHaveValue(paragraph.en);
      expect(screen.getByTestId(`edit-paragraph-zh-${paragraph.id}`)).toHaveValue(paragraph.zh ?? '');
    }

    for (const item of readingBlock.questions) {
      expect(screen.getByTestId(`edit-stem-${item.id}`)).toHaveValue(item.stem);
      for (const option of item.options) {
        expect(screen.getByTestId(`edit-option-${item.id}-${option.label}`)).toHaveValue(option.text);
      }
      expect(screen.getByTestId(`edit-answer-${item.id}`)).toHaveValue(item.answer);
      expect(screen.getByTestId(`edit-whyCorrect-${item.id}`)).toHaveValue(item.analysis.whyCorrect);
      expect(screen.getByTestId(`edit-takeaway-${item.id}`)).toHaveValue(item.analysis.takeaway ?? '');
      for (const distractor of item.analysis.distractors) {
        expect(screen.getByTestId(`edit-distractor-${item.id}-${distractor.label}`)).toHaveValue(
          distractor.reason,
        );
      }
    }
    expect(screen.getByTestId('edit-takeaway-q-4')).toHaveValue('');
  });
});

describe('ReadingQuickEditView · immutable onChange round-trips', () => {
  it('edits the title without touching nested data or the frozen input', () => {
    const { frozen, lastChange, changeCount } = setup();
    fireEvent.change(screen.getByTestId('edit-title'), { target: { value: '新标题' } });

    expect(changeCount()).toBe(1);
    const next = lastChange();
    expect(next).not.toBe(frozen);
    expect(next.title).toBe('新标题');
    expect(next.id).toBe(frozen.id);
    expect(next.questions).toBe(frozen.questions);
    expect(next.paragraphs).toBe(frozen.paragraphs);
    expect(frozen.title).toBe(readingBlock.title);
    expectFrozenIntact(frozen);
  });

  it('edits paragraph en/zh while preserving ids, anchors and untouched paragraphs', () => {
    const { frozen, lastChange } = setup();

    fireEvent.change(screen.getByTestId('edit-paragraph-en-p-2'), {
      target: { value: 'They water the plants every day.' },
    });
    const afterEn = lastChange();
    expect(afterEn.paragraphs[1]).toMatchObject({ id: 'p-2', en: 'They water the plants every day.' });
    expect(afterEn.paragraphs[1]?.anchors).toEqual(frozen.paragraphs[1]?.anchors);
    expect(afterEn.paragraphs[0]).toBe(frozen.paragraphs[0]);
    expect(afterEn.questions).toBe(frozen.questions);
    expect(frozen.paragraphs[1]?.en).toContain('twice a week');

    fireEvent.change(screen.getByTestId('edit-paragraph-zh-p-2'), {
      target: { value: '他们每周浇两次水。' },
    });
    const afterZh = lastChange();
    expect(afterZh.paragraphs[1]).toMatchObject({ id: 'p-2', zh: '他们每周浇两次水。' });
    expect(afterZh.paragraphs[1]?.en).toContain('twice a week');
    expect(afterZh.paragraphs[2]).toBe(frozen.paragraphs[2]);
    expectFrozenIntact(frozen);
  });

  it('edits stem, option text and answer while preserving labels, anchors and tags', () => {
    const { frozen, lastChange } = setup();

    fireEvent.change(screen.getByTestId('edit-stem-q-1'), {
      target: { value: 'What do students do in spring?' },
    });
    const stem = lastChange();
    expect(question(stem, 'q-1').stem).toBe('What do students do in spring?');
    expect(question(stem, 'q-1').options).toBe(question(frozen, 'q-1').options);
    expect(question(stem, 'q-1').evidenceAnchorId).toBe('anchor-q1');
    expect(question(stem, 'q-1').knowledgeTag).toBe('reading_detail');

    fireEvent.change(screen.getByTestId('edit-option-q-1-B'), {
      target: { value: 'They give vegetables to friends.' },
    });
    const option = lastChange();
    expect(question(option, 'q-1').options.map((item) => item.label)).toEqual(['A', 'B', 'C', 'D']);
    expect(question(option, 'q-1').options.map((item) => item.text)).toEqual([
      'They plant vegetables in the school garden.',
      'They give vegetables to friends.',
      'They visit a farm outside the city.',
      'They clean the school library.',
    ]);
    expect(question(option, 'q-1').answer).toBe('A');
    expect(question(option, 'q-1').stem).toBe(readingBlock.questions[0]?.stem);
    expect(question(option, 'q-1').evidenceAnchorId).toBe('anchor-q1');

    fireEvent.change(screen.getByTestId('edit-answer-q-1'), { target: { value: 'C' } });
    const answered = lastChange();
    expect(question(answered, 'q-1').answer).toBe('C');
    expect(question(answered, 'q-1').options).toBe(question(frozen, 'q-1').options);
    expect(question(answered, 'q-1').evidenceAnchorId).toBe('anchor-q1');
    expect(question(answered, 'q-2')).toBe(question(frozen, 'q-2'));
    expectFrozenIntact(frozen);
  });

  it('edits whyCorrect, distractor reasons and takeaway', () => {
    const { frozen, lastChange } = setup();

    fireEvent.change(screen.getByTestId('edit-whyCorrect-q-1'), {
      target: { value: 'Because the first paragraph says so.' },
    });
    const why = lastChange();
    expect(question(why, 'q-1').analysis.whyCorrect).toBe('Because the first paragraph says so.');
    expect(question(why, 'q-1').analysis.distractors).toBe(
      question(frozen, 'q-1').analysis.distractors,
    );

    fireEvent.change(screen.getByTestId('edit-distractor-q-1-C'), {
      target: { value: 'No farm is mentioned.' },
    });
    const distractor = lastChange();
    expect(question(distractor, 'q-1').analysis.distractors).toEqual([
      { label: 'B', reason: 'The passage never mentions selling vegetables at the market.' },
      { label: 'C', reason: 'No farm is mentioned.' },
    ]);
    expect(question(distractor, 'q-1').analysis.whyCorrect).toBe(
      question(frozen, 'q-1').analysis.whyCorrect,
    );

    fireEvent.change(screen.getByTestId('edit-takeaway-q-1'), {
      target: { value: '先读题干再回原文。' },
    });
    const takeaway = lastChange();
    expect(question(takeaway, 'q-1').analysis.takeaway).toBe('先读题干再回原文。');
    expect(question(takeaway, 'q-1').analysis.distractors).toBe(
      question(frozen, 'q-1').analysis.distractors,
    );

    fireEvent.change(screen.getByTestId('edit-takeaway-q-4'), {
      target: { value: '推断题关注人物行为。' },
    });
    const added = lastChange();
    expect(question(added, 'q-4').analysis.takeaway).toBe('推断题关注人物行为。');
    expect(question(added, 'q-4').analysis.whyCorrect).toBe(
      readingBlock.questions[3]?.analysis.whyCorrect,
    );
    expect(question(frozen, 'q-4').analysis.takeaway).toBeUndefined();
    expectFrozenIntact(frozen);
  });

  it('adds and removes distractors while keeping labels and other questions intact', () => {
    const { frozen, lastChange } = setup();

    fireEvent.click(screen.getByTestId('add-distractor-q-4'));
    const added = lastChange();
    expect(question(added, 'q-4').analysis.distractors).toEqual([
      { label: 'B', reason: 'They record their growth carefully, so they are not careless.' },
      { label: 'A', reason: '' },
    ]);
    expect(question(added, 'q-1')).toBe(question(frozen, 'q-1'));
    expect(question(frozen, 'q-4').analysis.distractors).toHaveLength(1);

    fireEvent.click(screen.getByTestId('remove-distractor-q-1-B'));
    const removed = lastChange();
    expect(question(removed, 'q-1').analysis.distractors).toEqual([
      { label: 'C', reason: 'No farm outside the city is mentioned in the passage.' },
    ]);
    expect(question(removed, 'q-1').analysis.whyCorrect).toBe(
      question(frozen, 'q-1').analysis.whyCorrect,
    );
    expect(question(removed, 'q-2')).toBe(question(frozen, 'q-2'));
    expectFrozenIntact(frozen);
  });
});

describe('ReadingQuickEditView · empty states', () => {
  it('shows the empty distractor hint and disables adding when no label is free', () => {
    const q4 = readingBlock.questions[3]!;
    const crowded = {
      ...q4,
      analysis: {
        ...q4.analysis,
        distractors: [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((label) => ({
          label,
          reason: `reason ${label}`,
        })),
      },
    };
    const onChange = vi.fn<(next: ReadingMcqBlock) => void>();
    const view = render(
      <ReadingQuickEditView block={{ ...readingBlock, questions: [crowded] }} onChange={onChange} />,
    );
    expect(screen.getByTestId('add-distractor-q-4')).toBeDisabled();
    view.unmount();

    render(<ReadingQuickEditView block={deepFreeze(structuredClone(readingBlock))} onChange={onChange} />);
    const q3Card = screen.getByTestId('edit-question-q-3');
    expect(within(q3Card).getByText('暂无干扰项拆解，点击右上角添加。')).toBeInTheDocument();
    expect(screen.getByTestId('add-distractor-q-3')).toBeEnabled();

    cleanup();
    render(<ReadingQuickEditView block={blockWith({ questions: [] })} onChange={onChange} />);
    expect(screen.getByText('暂无题目。')).toBeInTheDocument();
  });
});
