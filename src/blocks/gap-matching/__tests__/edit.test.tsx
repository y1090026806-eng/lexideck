import { useState } from 'react';
import type { ReactNode } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { KnowledgeTagSchema } from '../../../core/schema';
import { GapMatchingQuickEditView } from '../QuickEditView';
import type { GapMatchingBlock } from '../types';
import { P1_EN, gapBlockFixture, makeGapBlock } from './fixtures';

afterEach(cleanup);

function renderEdit(initial: GapMatchingBlock = makeGapBlock()) {
  const changes: GapMatchingBlock[] = [];
  function Harness(): ReactNode {
    const [block, setBlock] = useState(initial);
    return (
      <GapMatchingQuickEditView
        block={block}
        onChange={(next) => {
          changes.push(next);
          setBlock(next);
        }}
      />
    );
  }
  render(<Harness />);
  const latest = (): GapMatchingBlock => {
    const last = changes.at(-1);
    if (last === undefined) throw new Error('onChange was not called');
    return last;
  };
  return { changes, latest, initial };
}

function change(testId: string, value: string): void {
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
}

function valueOf(testId: string): string {
  return (screen.getByTestId(testId) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement)
    .value;
}

describe('GapMatchingQuickEditView fields', () => {
  it('renders current values for title, paragraphs, options and gaps', () => {
    renderEdit();

    expect(screen.getByTestId('gap-edit')).toBeInTheDocument();
    expect(valueOf('gap-edit-title')).toBe(gapBlockFixture.title);
    expect(valueOf('gap-edit-paragraph-en-p1')).toBe(P1_EN);
    expect(valueOf('gap-edit-paragraph-zh-p2')).toBe(gapBlockFixture.paragraphs[1]?.zh);
    expect(valueOf('gap-edit-option-text-B')).toBe(gapBlockFixture.options[1]?.text);
    expect(valueOf('gap-edit-option-zh-B')).toBe(gapBlockFixture.options[1]?.zh);
    expect(valueOf('gap-edit-answer-gap-1')).toBe('C');
    expect(valueOf('gap-edit-signals-gap-1')).toBe('however, moreover');
    expect(valueOf('gap-edit-analysis-gap-2')).toBe(gapBlockFixture.gaps[1]?.analysis);

    const tag = screen.getByTestId('gap-edit-tag-gap-1') as HTMLSelectElement;
    expect(tag.value).toBe('discourse_cohesion');
    expect(Array.from(tag.options).map((option) => option.value)).toEqual([
      ...KnowledgeTagSchema.options,
    ]);

    expect(screen.getAllByTestId(/^gap-edit-paragraph-[^-]+$/)).toHaveLength(2);
    expect(screen.getAllByTestId(/^gap-edit-option-[A-G]$/)).toHaveLength(7);
    expect(screen.getAllByTestId(/^gap-edit-gap-gap-/)).toHaveLength(2);
  });

  it('updates title and paragraph en/zh through immutable changes', () => {
    const { latest, initial } = renderEdit();

    change('gap-edit-title', '新标题');
    const titled = latest();
    expect(titled.title).toBe('新标题');
    expect(titled).not.toBe(initial);
    expect(titled.id).toBe(initial.id);
    expect(titled.gaps).toEqual(initial.gaps);
    expect(valueOf('gap-edit-title')).toBe('新标题');

    change('gap-edit-paragraph-en-p1', 'Changed {{36}} sentence.');
    const enChanged = latest();
    expect(enChanged.paragraphs[0]?.en).toBe('Changed {{36}} sentence.');
    expect(enChanged.paragraphs[0]?.id).toBe('p1');
    expect(enChanged.paragraphs[0]?.zh).toBe(initial.paragraphs[0]?.zh);
    expect(enChanged.paragraphs[1]).toEqual(initial.paragraphs[1]);
    expect(initial.paragraphs[0]?.en).toBe(P1_EN);
    expect(initial.title).toBe(gapBlockFixture.title);

    change('gap-edit-paragraph-zh-p2', '新的译文');
    const zhChanged = latest();
    expect(zhChanged.paragraphs[1]?.zh).toBe('新的译文');
    expect(zhChanged.paragraphs[1]?.id).toBe('p2');
    expect(zhChanged.paragraphs[1]?.en).toBe(initial.paragraphs[1]?.en);
    expect(zhChanged.paragraphs[0]?.en).toBe('Changed {{36}} sentence.');
    expect(zhChanged.paragraphs.map((paragraph) => paragraph.id)).toEqual(['p1', 'p2']);
    expect(valueOf('gap-edit-paragraph-zh-p2')).toBe('新的译文');
  });

  it('updates option text/zh while keeping labels and other options intact', () => {
    const { latest, initial } = renderEdit();

    change('gap-edit-option-text-C', 'Reading aloud builds confidence.');
    const textChanged = latest();
    expect(textChanged.options[2]?.text).toBe('Reading aloud builds confidence.');
    expect(textChanged.options[2]?.label).toBe('C');
    expect(textChanged.options[2]?.zh).toBe(initial.options[2]?.zh);
    expect(textChanged.options.map((option) => option.label)).toEqual(
      initial.options.map((option) => option.label),
    );
    expect(textChanged.options[1]).toEqual(initial.options[1]);
    expect(textChanged.gaps).toEqual(initial.gaps);
    expect(textChanged.paragraphs).toEqual(initial.paragraphs);

    change('gap-edit-option-zh-B', '然而，部分学生难以专注。');
    const zhChanged = latest();
    expect(zhChanged.options[1]?.zh).toBe('然而，部分学生难以专注。');
    expect(zhChanged.options[1]?.label).toBe('B');
    expect(zhChanged.options[1]?.text).toBe(initial.options[1]?.text);
    expect(zhChanged.options[2]?.text).toBe('Reading aloud builds confidence.');
    expect(zhChanged.options).toHaveLength(7);
    expect(initial.options[2]?.text).toBe(gapBlockFixture.options[2]?.text);
  });

  it('updates gap answer, knowledgeTag, signals and analysis without touching ids or numbers', () => {
    const { latest, initial } = renderEdit();

    change('gap-edit-answer-gap-1', 'F');
    const answerChanged = latest();
    expect(answerChanged.gaps[0]?.answer).toBe('F');
    expect(answerChanged.gaps[0]?.id).toBe('gap-1');
    expect(answerChanged.gaps[0]?.number).toBe('36');
    expect(answerChanged.gaps[1]).toEqual(initial.gaps[1]);
    expect(answerChanged.options).toEqual(initial.options);
    expect(initial.gaps[0]?.answer).toBe('C');

    change('gap-edit-tag-gap-1', 'vocab_context');
    const tagChanged = latest();
    expect(tagChanged.gaps[0]?.knowledgeTag).toBe('vocab_context');
    expect(tagChanged.gaps[0]?.answer).toBe('F');
    expect(tagChanged.gaps[0]?.id).toBe('gap-1');
    expect(tagChanged.gaps[0]?.number).toBe('36');
    expect(tagChanged.gaps[1]).toEqual(initial.gaps[1]);

    change('gap-edit-signals-gap-1', 'however， therefore； however; moreover');
    const signalsChanged = latest();
    expect(signalsChanged.gaps[0]?.cohesionSignals).toEqual([
      'however',
      'therefore',
      'moreover',
    ]);
    expect(signalsChanged.gaps[0]?.id).toBe('gap-1');
    expect(signalsChanged.gaps[0]?.number).toBe('36');
    expect(signalsChanged.gaps[1]).toEqual(initial.gaps[1]);
    // The raw draft is preserved while the parsed value round-trips.
    expect(valueOf('gap-edit-signals-gap-1')).toBe('however， therefore； however; moreover');

    change('gap-edit-signals-gap-1', '');
    expect(latest().gaps[0]?.cohesionSignals).toEqual([]);
    expect(valueOf('gap-edit-signals-gap-1')).toBe('');

    change('gap-edit-signals-gap-1', 'in addition, therefore');
    expect(latest().gaps[0]?.cohesionSignals).toEqual(['in addition', 'therefore']);

    change('gap-edit-analysis-gap-2', '新的衔接分析。');
    const analysisChanged = latest();
    expect(analysisChanged.gaps[1]?.analysis).toBe('新的衔接分析。');
    expect(analysisChanged.gaps[1]?.id).toBe('gap-2');
    expect(analysisChanged.gaps[1]?.number).toBe('37');
    expect(analysisChanged.gaps[0]?.cohesionSignals).toEqual(['in addition', 'therefore']);
    expect(valueOf('gap-edit-analysis-gap-2')).toBe('新的衔接分析。');
  });

  it('preserves block id, paragraph ids, option labels and gap ids/numbers across a full edit sweep', () => {
    const { latest } = renderEdit();

    change('gap-edit-title', 'Sweep');
    change('gap-edit-paragraph-en-p2', 'Rewritten {{37}} paragraph.');
    change('gap-edit-option-text-E', 'New E text.');
    change('gap-edit-option-zh-E', '新的 E 译文');
    change('gap-edit-answer-gap-2', 'G');
    change('gap-edit-tag-gap-2', 'writing_structure');
    change('gap-edit-signals-gap-2', 'therefore, as a result');
    change('gap-edit-analysis-gap-1', 'New analysis.');

    const next = latest();
    expect(next.id).toBe('gap-block-1');
    expect(next.title).toBe('Sweep');
    expect(next.paragraphs.map((paragraph) => paragraph.id)).toEqual(['p1', 'p2']);
    expect(next.paragraphs[1]?.en).toBe('Rewritten {{37}} paragraph.');
    expect(next.paragraphs[1]?.zh).toBe(gapBlockFixture.paragraphs[1]?.zh);
    expect(next.options.map((option) => option.label)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
    expect(next.options[4]?.text).toBe('New E text.');
    expect(next.options[4]?.zh).toBe('新的 E 译文');
    expect(next.gaps.map((gap) => gap.id)).toEqual(['gap-1', 'gap-2']);
    expect(next.gaps.map((gap) => gap.number)).toEqual(['36', '37']);
    expect(next.gaps[0]?.answer).toBe('C');
    expect(next.gaps[0]?.analysis).toBe('New analysis.');
    expect(next.gaps[1]?.answer).toBe('G');
    expect(next.gaps[1]?.knowledgeTag).toBe('writing_structure');
    expect(next.gaps[1]?.cohesionSignals).toEqual(['therefore', 'as a result']);
  });
});
