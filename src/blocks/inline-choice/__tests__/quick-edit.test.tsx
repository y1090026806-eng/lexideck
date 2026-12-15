import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  QuickEditView,
  updateChoiceAnswer,
  updateChoiceClue,
  updateChoiceOption,
  updateChoiceParagraph,
  updateChoiceTitle,
} from '../index';
import type { InlineChoiceBlock } from '../types';
import {
  B1_CLUE,
  B2_CLUE,
  P1_EN,
  P1_ZH,
  P2_EN,
  P2_ZH,
  TITLE,
  makeChoiceBlock,
} from './fixtures';

afterEach(cleanup);

type ChangeSpy = ReturnType<typeof vi.fn<(next: InlineChoiceBlock) => void>>;

function emitted(onChange: ChangeSpy): InlineChoiceBlock {
  const call = onChange.mock.calls.at(-1);
  if (call === undefined) throw new Error('onChange was not called');
  return call[0];
}

function setup(block: InlineChoiceBlock = makeChoiceBlock()): ChangeSpy {
  const onChange = vi.fn<(next: InlineChoiceBlock) => void>();
  render(<QuickEditView block={block} onChange={onChange} />);
  return onChange;
}

function type(testId: string, value: string): void {
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
}

function blankScope(blockId: string): HTMLElement {
  return screen.getByTestId(`choice-edit-blank-${blockId}`);
}

describe('QuickEditView', () => {
  it('renders every editable field with the current block values', () => {
    render(<QuickEditView block={makeChoiceBlock()} onChange={vi.fn()} />);
    expect(screen.getByTestId('choice-edit')).toHaveAttribute('data-block-id', 'choice-1');

    const title = screen.getByTestId('choice-edit-title');
    expect(title).toHaveValue(TITLE);
    expect(screen.getByLabelText('标题')).toBe(title);

    expect(screen.getByLabelText('段落 p1 · 英文')).toHaveValue(P1_EN);
    expect(screen.getByLabelText('段落 p1 · 中文译文')).toHaveValue(P1_ZH);
    expect(screen.getByLabelText('段落 p2 · 英文')).toHaveValue(P2_EN);
    expect(screen.getByLabelText('段落 p2 · 中文译文')).toHaveValue(P2_ZH);

    for (const [id, number, answer, clue] of [
      ['b1', '21', 'B', B1_CLUE],
      ['b2', '22', 'C', B2_CLUE],
      ['b3', '23', 'A', ''],
    ] as const) {
      const scope = blankScope(id);
      expect(within(scope).getByTestId(`choice-edit-blank-number-${id}`)).toHaveTextContent(
        `第 ${number} 空（选项 A / B / C / D）`,
      );
      expect(within(scope).getByLabelText('答案（选项字母）')).toHaveValue(answer);
      expect(within(scope).getByLabelText('答案')).toBe(
        within(scope).getByTestId(`choice-edit-answer-${id}`),
      );
      expect(within(scope).getByLabelText('线索')).toHaveValue(clue);
      expect(scope).toHaveAttribute('data-blank-number', number);
    }

    // Option text + optional Chinese gloss, with label-driven inputs.
    const first = blankScope('b1');
    expect(within(first).getByLabelText('选项 A · 英文')).toHaveValue('tired');
    expect(within(first).getByLabelText('选项 A · 中文')).toHaveValue('疲惫的');
    expect(within(first).getByTestId('choice-edit-option-b1-A')).toHaveAttribute(
      'data-option-label',
      'A',
    );
    expect(within(blankScope('b2')).getByLabelText('选项 B · 英文')).toHaveValue('impossible');
    expect(within(blankScope('b2')).getByLabelText('选项 B · 中文')).toHaveValue('');
    expect(screen.getByDisplayValue(TITLE)).toBe(title);
    expect(screen.getByDisplayValue(B1_CLUE)).toBeInTheDocument();
  });

  it('emits an immutable next block when the title changes', () => {
    const block = makeChoiceBlock();
    const snapshot = JSON.stringify(block);
    const onChange = setup(block);
    type('choice-edit-title', '语境选词：A Calm Speech');

    expect(onChange).toHaveBeenCalledTimes(1);
    const next = emitted(onChange);
    expect(next).not.toBe(block);
    expect(next.title).toBe('语境选词：A Calm Speech');
    expect(next.id).toBe('choice-1');
    expect(next.type).toBe('inline_choice');
    expect(next.subtitle).toBe(block.subtitle);
    expect(next.paragraphs).toBe(block.paragraphs);
    expect(next.blanks).toBe(block.blanks);
    expect(JSON.stringify(block)).toBe(snapshot);
  });

  it('edits paragraph English and Chinese without touching ids or siblings', () => {
    const block = makeChoiceBlock();
    const snapshot = JSON.stringify(block);
    const onChange = vi.fn<(next: InlineChoiceBlock) => void>();
    const { rerender } = render(<QuickEditView block={block} onChange={onChange} />);

    type('choice-edit-paragraph-en-p1', 'I felt {{21}} before the talk, but I knew it was {{22}} to stay calm.');
    let next = emitted(onChange);
    expect(next.paragraphs[0]?.en).toBe(
      'I felt {{21}} before the talk, but I knew it was {{22}} to stay calm.',
    );
    expect(next.paragraphs[0]?.id).toBe('p1');
    expect(next.paragraphs[0]?.zh).toBe(P1_ZH);
    expect(next.paragraphs[0]?.anchors).toEqual([]);
    expect(next.paragraphs[1]).toBe(block.paragraphs[1]);
    expect(next.blanks).toBe(block.blanks);
    expect(JSON.stringify(block)).toBe(snapshot);

    // The parent feeds the edited block back in, as the real editor does.
    rerender(<QuickEditView block={next} onChange={onChange} />);
    type('choice-edit-paragraph-zh-p1', '演讲前我很紧张。');
    next = emitted(onChange);
    expect(next.paragraphs[0]?.zh).toBe('演讲前我很紧张。');
    expect(next.paragraphs[0]?.en).toBe(
      'I felt {{21}} before the talk, but I knew it was {{22}} to stay calm.',
    );
    expect(next.paragraphs[1]?.zh).toBe(P2_ZH);
    expect(next.paragraphs[0]?.id).toBe('p1');
    expect(JSON.stringify(block)).toBe(snapshot);
  });

  it('edits option text and Chinese gloss while preserving labels, ids and numbers', () => {
    const block = makeChoiceBlock();
    const snapshot = JSON.stringify(block);
    const onChange = setup(block);

    type('choice-edit-option-text-b1-A', 'exhausted');
    let next = emitted(onChange);
    expect(next.blanks[0]?.options[0]).toEqual({ label: 'A', text: 'exhausted', zh: '疲惫的' });
    expect(next.blanks[0]?.options.map((option) => option.label)).toEqual(['A', 'B', 'C', 'D']);
    expect(next.blanks[0]?.options[1]).toBe(block.blanks[0]?.options[1]);
    expect(next.blanks[0]?.id).toBe('b1');
    expect(next.blanks[0]?.number).toBe('21');
    expect(next.blanks[0]?.answer).toBe('B');
    expect(next.blanks[0]?.clue).toBe(B1_CLUE);
    expect(next.blanks[1]).toBe(block.blanks[1]);
    expect(next.blanks.map((blank) => blank.number)).toEqual(['21', '22', '23']);
    expect(next.paragraphs).toBe(block.paragraphs);
    expect(JSON.stringify(block)).toBe(snapshot);

    // Add a gloss to an option that had none.
    type('choice-edit-option-zh-b2-B', '不可能的');
    next = emitted(onChange);
    expect(next.blanks[1]?.options[1]).toEqual({
      label: 'B',
      text: 'impossible',
      zh: '不可能的',
    });
    expect(next.blanks[1]?.options[2]).toBe(block.blanks[1]?.options[2]);
    expect(next.blanks[1]?.id).toBe('b2');
    expect(next.blanks[1]?.answer).toBe('C');
    expect(JSON.stringify(block)).toBe(snapshot);
  });

  it('edits the answer letter and the clue per blank without disturbing other blanks', () => {
    const block = makeChoiceBlock();
    const snapshot = JSON.stringify(block);
    const onChange = vi.fn<(next: InlineChoiceBlock) => void>();
    const { rerender } = render(<QuickEditView block={block} onChange={onChange} />);

    type('choice-edit-answer-b1', 'D');
    let next = emitted(onChange);
    expect(next.blanks[0]?.answer).toBe('D');
    expect(next.blanks[0]?.id).toBe('b1');
    expect(next.blanks[0]?.number).toBe('21');
    expect(next.blanks[0]?.options).toBe(block.blanks[0]?.options);
    expect(next.blanks[0]?.clue).toBe(B1_CLUE);
    expect(next.blanks[1]).toBe(block.blanks[1]);
    expect(next.blanks[2]).toBe(block.blanks[2]);
    expect(JSON.stringify(block)).toBe(snapshot);

    rerender(<QuickEditView block={next} onChange={onChange} />);
    type('choice-edit-clue-b1', 'The shaking hands and short breath are the clue.');
    next = emitted(onChange);
    expect(next.blanks[0]?.clue).toBe('The shaking hands and short breath are the clue.');
    expect(next.blanks[0]?.answer).toBe('D');
    expect(next.blanks[1]?.clue).toBe(B2_CLUE);
    expect(JSON.stringify(block)).toBe(snapshot);

    // An empty clue is edited like any other text.
    rerender(<QuickEditView block={next} onChange={onChange} />);
    type('choice-edit-clue-b3', 'Although marks a contrast.');
    next = emitted(onChange);
    expect(next.blanks[2]?.clue).toBe('Although marks a contrast.');
    expect(next.blanks[2]?.knowledgeTag).toBe('grammar_function_word');
    expect(next.blanks[2]?.answer).toBe('A');
    expect(next.blanks[1]).toBe(block.blanks[1]);
    expect(JSON.stringify(block)).toBe(snapshot);
  });

  it('keeps the block structure stable across a full chain of immutable edits', () => {
    const original = makeChoiceBlock();
    const snapshot = JSON.stringify(original);
    const next = updateChoiceClue(
      updateChoiceAnswer(updateChoiceOption(
        updateChoiceParagraph(updateChoiceTitle(original, '新标题'), 'p2', { en: '{{23}} I was calm.' }),
        'b1',
        'B',
        { text: 'anxious' },
      ), 'b3', 'D'),
      'b1',
      'New clue',
    );

    expect(next.title).toBe('新标题');
    expect(next.paragraphs[1]?.id).toBe('p2');
    expect(next.paragraphs[1]?.en).toBe('{{23}} I was calm.');
    expect(next.blanks[0]?.options[1]).toEqual({ label: 'B', text: 'anxious', zh: '紧张的' });
    expect(next.blanks[2]?.answer).toBe('D');
    expect(next.blanks[0]?.clue).toBe('New clue');
    expect(next.id).toBe(original.id);
    expect(next.blanks.map((blank) => blank.id)).toEqual(['b1', 'b2', 'b3']);
    expect(next.blanks.map((blank) => blank.number)).toEqual(['21', '22', '23']);
    expect(next.blanks.map((blank) => blank.options.map((option) => option.label))).toEqual([
      ['A', 'B', 'C', 'D'],
      ['A', 'B', 'C', 'D'],
      ['A', 'B', 'C', 'D'],
    ]);
    // The original block must never be mutated by any helper.
    expect(JSON.stringify(original)).toBe(snapshot);
    // Helpers are pure: the same input yields the same output.
    expect(updateChoiceTitle(original, 'x')).toEqual(updateChoiceTitle(original, 'x'));
  });
});
