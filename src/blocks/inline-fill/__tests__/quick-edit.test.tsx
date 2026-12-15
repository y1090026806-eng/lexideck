import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { QuickEditView } from '../index';
import type { InlineFillBlock } from '../display';
import {
  B1_ANALYSIS,
  B2_ANALYSIS,
  B3_ANALYSIS,
  SUBTITLE,
  TITLE,
  blankAt,
  makeInlineFillBlock,
  paragraphAt,
} from './fixtures';

afterEach(cleanup);
type EditSpy = Mock<(next: InlineFillBlock) => void>;

function Editable({
  initial,
  onChange,
}: {
  initial: InlineFillBlock;
  onChange: EditSpy;
}) {
  const [block, setBlock] = useState(initial);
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

function lastBlock(onChange: EditSpy): InlineFillBlock {
  const call = onChange.mock.calls.at(-1);
  if (call === undefined) throw new Error('onChange was not called');
  return call[0];
}

function valueOf(testId: string): string {
  const element = screen.getByTestId(testId) as HTMLInputElement | HTMLTextAreaElement;
  return element.value;
}

function change(testId: string, value: string): void {
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
}
function setup(
  initial: InlineFillBlock = makeInlineFillBlock(),
): { initial: InlineFillBlock; onChange: EditSpy } {
  const onChange = vi.fn<(next: InlineFillBlock) => void>();
  render(<Editable initial={initial} onChange={onChange} />);
  return { initial, onChange };
}

describe('QuickEditView fields', () => {
  it('renders existing title, paragraphs, blanks, answers and analysis', () => {
    const { initial } = setup();
    expect(screen.getByTestId('fill-edit')).toHaveAttribute('data-block-id', 'fill-1');
    expect(valueOf('fill-edit-title')).toBe(TITLE);
    expect(valueOf('fill-edit-subtitle')).toBe(SUBTITLE);

    expect(valueOf('fill-edit-paragraph-en-p1')).toBe(paragraphAt(initial, 0).en);
    expect(valueOf('fill-edit-paragraph-zh-p1')).toBe(paragraphAt(initial, 0).zh);
    expect(valueOf('fill-edit-paragraph-en-p2')).toBe(paragraphAt(initial, 1).en);
    expect(screen.getByText('段落 id: p1')).toBeInTheDocument();
    expect(screen.getByText('段落 id: p2')).toBeInTheDocument();

    expect(screen.getAllByTestId(/^fill-edit-blank-/)).toHaveLength(3);
    expect(valueOf('fill-edit-hint-b1')).toBe('walk');
    expect(valueOf('fill-edit-hint-b3')).toBe('hand in');
    expect(valueOf('fill-edit-answer-b2-0')).toBe('was');
    expect(valueOf('fill-edit-answer-b2-1')).toBe('felt');
    expect(valueOf('fill-edit-analysis-b2')).toBe(B2_ANALYSIS);
    expect(screen.getByTestId('fill-edit-tag-b3')).toHaveTextContent('非谓语动词');
    expect(screen.getByTestId('fill-edit-blank-b1')).toHaveTextContent('第 36 题');
    expect(screen.getByTestId('fill-edit-blank-b1')).toHaveTextContent('id: b1');
    expect(screen.getByTestId('fill-edit-remove-answer-b1-0')).toBeDisabled();
    expect(screen.getByTestId('fill-edit-remove-answer-b1-0')).toHaveAttribute(
      'title',
      '至少保留一个主答案',
    );
    expect(screen.getByTestId('fill-edit-remove-answer-b2-1')).toBeEnabled();
  });

  it('edits title and subtitle immutably without touching paragraphs or blanks', () => {
    const { initial, onChange } = setup();
    change('fill-edit-title', '新标题');
    expect(valueOf('fill-edit-title')).toBe('新标题');
    const first = lastBlock(onChange);
    expect(first).not.toBe(initial);
    expect(first.id).toBe('fill-1');
    expect(first.title).toBe('新标题');
    expect(first.subtitle).toBe(SUBTITLE);
    expect(first.paragraphs).toBe(initial.paragraphs);
    expect(first.blanks).toBe(initial.blanks);

    change('fill-edit-subtitle', '');
    expect(valueOf('fill-edit-subtitle')).toBe('');
    const second = lastBlock(onChange);
    expect(second.title).toBe('新标题');
    expect(second.subtitle).toBe('');
    expect(second.id).toBe('fill-1');
    expect(second.paragraphs).toBe(initial.paragraphs);
    expect(initial.title).toBe(TITLE);
    expect(initial.subtitle).toBe(SUBTITLE);
  });

  it('edits paragraph English and Chinese while preserving ids and blanks', () => {
    const p2En = 'The teacher asked her {{38}} the homework on time, and she {{39}} it.';
    const { initial, onChange } = setup();
    change('fill-edit-paragraph-en-p2', p2En);
    expect(valueOf('fill-edit-paragraph-en-p2')).toBe(p2En);
    let next = lastBlock(onChange);
    expect(next.paragraphs.map((paragraph) => paragraph.id)).toEqual(['p1', 'p2']);
    expect(paragraphAt(next, 1).en).toBe(p2En);
    expect(paragraphAt(next, 1).zh).toBe(paragraphAt(initial, 1).zh);
    expect(paragraphAt(next, 0)).toEqual(paragraphAt(initial, 0));
    expect(next.blanks).toBe(initial.blanks);
    expect(next.title).toBe(TITLE);

    change('fill-edit-paragraph-zh-p1', '新翻译');
    expect(valueOf('fill-edit-paragraph-zh-p1')).toBe('新翻译');
    next = lastBlock(onChange);
    expect(paragraphAt(next, 0).zh).toBe('新翻译');
    expect(paragraphAt(next, 0).en).toBe(paragraphAt(initial, 0).en);
    expect(paragraphAt(next, 1).en).toBe(p2En);
    expect(paragraphAt(initial, 0).zh).toBe('她昨天步行去上学，而且她很高兴。');

    change('fill-edit-paragraph-zh-p1', '');
    expect(valueOf('fill-edit-paragraph-zh-p1')).toBe('');
    expect(paragraphAt(lastBlock(onChange), 0).zh).toBe('');
  });

  it('edits a hint and analysis while preserving tag, number, id and answers', () => {
    const { initial, onChange } = setup();
    change('fill-edit-hint-b1', 'walk / go');
    expect(valueOf('fill-edit-hint-b1')).toBe('walk / go');
    let next = lastBlock(onChange);
    expect(blankAt(next, 0).hint).toBe('walk / go');
    expect(blankAt(next, 0).acceptedAnswers).toEqual(['walked']);
    expect(blankAt(next, 0).analysis).toBe(B1_ANALYSIS);
    expect(blankAt(next, 0).number).toBe('36');
    expect(blankAt(next, 0).knowledgeTag).toBe('grammar_tense');
    expect(blankAt(next, 1)).toEqual(blankAt(initial, 1));
    expect(blankAt(initial, 0).hint).toBe('walk');

    change('fill-edit-hint-b1', '');
    next = lastBlock(onChange);
    expect(blankAt(next, 0).hint).toBe('');
    expect(valueOf('fill-edit-hint-b1')).toBe('');

    change('fill-edit-analysis-b3', '新的解析');
    expect(valueOf('fill-edit-analysis-b3')).toBe('新的解析');
    next = lastBlock(onChange);
    expect(blankAt(next, 2).analysis).toBe('新的解析');
    expect(blankAt(next, 2).hint).toBe('hand in');
    expect(blankAt(next, 2).acceptedAnswers).toEqual(['to hand in', 'to hand']);
    expect(blankAt(next, 2).knowledgeTag).toBe('grammar_non_finite');
    expect(blankAt(next, 2).number).toBe('38');
    expect(blankAt(next, 2).id).toBe('b3');
    expect(blankAt(next, 0).hint).toBe('');
    expect(blankAt(next, 1)).toEqual(blankAt(initial, 1));
    expect(blankAt(initial, 2).analysis).toBe(B3_ANALYSIS);
  });

  it('shows empty-state hints when the block has no paragraphs or blanks', () => {
    const initial = makeInlineFillBlock({ paragraphs: [], blanks: [] });
    const { onChange } = setup(initial);
    expect(screen.getByText('该积木没有段落。')).toBeInTheDocument();
    expect(screen.getByText('该积木没有空位。')).toBeInTheDocument();
    expect(screen.queryByTestId('fill-edit-paragraph-p1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fill-edit-blank-b1')).not.toBeInTheDocument();

    change('fill-edit-title', '无段落标题');
    expect(lastBlock(onChange).title).toBe('无段落标题');
    expect(lastBlock(onChange).paragraphs).toEqual([]);
    expect(lastBlock(onChange).blanks).toEqual([]);
  });
});

describe('QuickEditView accepted answers', () => {
  it('edits the primary answer, then adds, fills and removes alternates', () => {
    const { initial, onChange } = setup();
    change('fill-edit-answer-b1-0', 'walked / went');
    let next = lastBlock(onChange);
    expect(blankAt(next, 0).acceptedAnswers).toEqual(['walked / went']);
    expect(blankAt(next, 0).hint).toBe('walk');
    expect(blankAt(next, 0).analysis).toBe(B1_ANALYSIS);

    fireEvent.click(screen.getByTestId('fill-edit-add-answer-b1'));
    expect(valueOf('fill-edit-answer-b1-1')).toBe('');
    next = lastBlock(onChange);
    expect(blankAt(next, 0).acceptedAnswers).toEqual(['walked / went', '']);
    expect(screen.getByTestId('fill-edit-remove-answer-b1-0')).toBeEnabled();
    expect(screen.getByTestId('fill-edit-remove-answer-b1-1')).toBeEnabled();
    expect(screen.getByTestId('fill-edit-blank-b1')).toHaveTextContent('备选 1');

    change('fill-edit-answer-b1-1', 'went');
    next = lastBlock(onChange);
    expect(blankAt(next, 0).acceptedAnswers).toEqual(['walked / went', 'went']);
    expect(valueOf('fill-edit-answer-b1-1')).toBe('went');

    change('fill-edit-answer-b2-1', 'seemed');
    next = lastBlock(onChange);
    expect(blankAt(next, 1).acceptedAnswers).toEqual(['was', 'seemed']);
    expect(blankAt(next, 0).acceptedAnswers).toEqual(['walked / went', 'went']);

    fireEvent.click(screen.getByTestId('fill-edit-remove-answer-b1-1'));
    next = lastBlock(onChange);
    expect(blankAt(next, 0).acceptedAnswers).toEqual(['walked / went']);
    expect(screen.queryByTestId('fill-edit-answer-b1-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('fill-edit-remove-answer-b1-0')).toBeDisabled();
    expect(blankAt(next, 1).acceptedAnswers).toEqual(['was', 'seemed']);
    expect(blankAt(initial, 0).acceptedAnswers).toEqual(['walked']);
    expect(blankAt(initial, 1).acceptedAnswers).toEqual(['was', 'felt']);
  });

  it('never deletes the last answer, and removing a primary promotes the alternate', () => {
    const { onChange } = setup();
    fireEvent.click(screen.getByTestId('fill-edit-remove-answer-b1-0'));
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('fill-edit-remove-answer-b2-0'));
    const next = lastBlock(onChange);
    expect(blankAt(next, 1).acceptedAnswers).toEqual(['felt']);
    expect(valueOf('fill-edit-answer-b2-0')).toBe('felt');
    expect(screen.queryByTestId('fill-edit-answer-b2-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('fill-edit-remove-answer-b2-0')).toBeDisabled();

    const calls = onChange.mock.calls.length;
    fireEvent.click(screen.getByTestId('fill-edit-remove-answer-b2-0'));
    expect(onChange).toHaveBeenCalledTimes(calls);
    expect(blankAt(lastBlock(onChange), 1).acceptedAnswers).toEqual(['felt']);
  });

  it('offers one primary slot when acceptedAnswers is empty and materializes it on edit', () => {
    const base = makeInlineFillBlock();
    const initial: InlineFillBlock = {
      ...base,
      blanks: [{ ...blankAt(base, 0), acceptedAnswers: [] }, ...base.blanks.slice(1)],
    };
    const { onChange } = setup(initial);
    expect(valueOf('fill-edit-answer-b1-0')).toBe('');
    expect(screen.getByTestId('fill-edit-remove-answer-b1-0')).toBeDisabled();
    expect(screen.queryByTestId('fill-edit-answer-b1-1')).not.toBeInTheDocument();

    change('fill-edit-answer-b1-0', 'went');
    const next = lastBlock(onChange);
    expect(blankAt(next, 0).acceptedAnswers).toEqual(['went']);
    expect(blankAt(next, 0).hint).toBe('walk');
    expect(blankAt(next, 1)).toEqual(blankAt(initial, 1));
  });

  it('preserves ids, numbers, tags and schema version across a full edit sequence', () => {
    const { initial, onChange } = setup();
    change('fill-edit-title', '全流程标题');
    change('fill-edit-paragraph-en-p2', 'The teacher asked her {{38}} the homework on time!');
    change('fill-edit-hint-b3', 'hand in / submit');
    fireEvent.click(screen.getByTestId('fill-edit-add-answer-b1'));
    change('fill-edit-answer-b1-1', 'went');
    change('fill-edit-analysis-b3', '全流程解析');
    fireEvent.click(screen.getByTestId('fill-edit-remove-answer-b2-0'));

    expect(onChange.mock.calls.length).toBe(7);
    for (const [next] of onChange.mock.calls) {
      expect(next).not.toBe(initial);
      expect(next.id).toBe(initial.id);
      expect(next.type).toBe('inline_fill');
      expect(next.structureNodes).toBe(initial.structureNodes);
      expect(next.keyExpressions).toBe(initial.keyExpressions);
      expect(next.paragraphs.map((paragraph) => paragraph.id)).toEqual(['p1', 'p2']);
      expect(
        next.blanks.map((blank) => [blank.id, blank.number, blank.knowledgeTag]),
      ).toEqual(
        initial.blanks.map((blank) => [blank.id, blank.number, blank.knowledgeTag]),
      );
    }

    const final = lastBlock(onChange);
    expect(final.title).toBe('全流程标题');
    expect(paragraphAt(final, 1).en).toBe('The teacher asked her {{38}} the homework on time!');
    expect(paragraphAt(final, 0)).toEqual(paragraphAt(initial, 0));
    expect(blankAt(final, 0).acceptedAnswers).toEqual(['walked', 'went']);
    expect(blankAt(final, 1).acceptedAnswers).toEqual(['felt']);
    expect(blankAt(final, 2).hint).toBe('hand in / submit');
    expect(blankAt(final, 2).analysis).toBe('全流程解析');
    expect(blankAt(final, 2).acceptedAnswers).toEqual(['to hand in', 'to hand']);
    expect(initial.title).toBe(TITLE);
    expect(blankAt(initial, 0).acceptedAnswers).toEqual(['walked']);
    expect(blankAt(initial, 1).acceptedAnswers).toEqual(['was', 'felt']);
  });
});
