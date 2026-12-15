import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { QuestionResultsMap } from '../../../core/registry/step-types';
import { GapMatchingTeachView } from '../TeachView';
import { getGapMatchingStepTargets } from '../step-targets';
import type { GapMatchingBlock } from '../types';
import { P1_EN, P2_EN, makeGapBlock, teachProps } from './fixtures';

afterEach(cleanup);

function renderTeach(
  block: GapMatchingBlock,
  options: { onlyDifficult?: boolean; questionResults?: QuestionResultsMap } = {},
) {
  const onlyDifficult = options.onlyDifficult ?? false;
  const questionResults = options.questionResults ?? {};
  render(
    <GapMatchingTeachView
      {...teachProps({ block, onlyDifficult, questionResults })}
    />,
  );
  return getGapMatchingStepTargets(block, { onlyDifficult, questionResults });
}

function selectIds(): string[] {
  return screen
    .queryAllByTestId(/^gap-select-/)
    .map((element) => element.getAttribute('data-testid') ?? '')
    .sort();
}

describe('Teach view interactive controls match getGapMatchingStepTargets', () => {
  it('renders exactly one select per target, inside the target paragraph, with its question number', () => {
    const targets = renderTeach(makeGapBlock());

    expect(targets).toHaveLength(2);
    expect(selectIds()).toEqual(['gap-select-gap-1', 'gap-select-gap-2']);
    for (const target of targets) {
      expect(target.paragraphId).toBeDefined();
      const paragraph = screen.getByTestId(`gap-paragraph-${target.paragraphId}`);
      const select = within(paragraph).getByTestId(`gap-select-${target.questionId}`);
      expect(select).toBeInTheDocument();
      expect(within(paragraph).getByTestId(`gap-number-${target.questionId}`).textContent).toBe(
        target.questionNumber,
      );
    }
    expect(screen.queryAllByTestId(/^gap-placeholder-/)).toHaveLength(0);
    expect(screen.getAllByTestId(/^gap-card-gap-/)).toHaveLength(targets.length);
  });

  it('matches targets when onlyDifficult keeps a single critical gap', () => {
    const targets = renderTeach(makeGapBlock(), {
      onlyDifficult: true,
      questionResults: {
        'gap-1': { difficulty: 'critical' },
        'gap-2': { difficulty: 'mastered' },
      },
    });

    expect(targets).toEqual([{ questionId: 'gap-1', questionNumber: '36', paragraphId: 'p1' }]);
    expect(selectIds()).toEqual(['gap-select-gap-1']);
    expect(screen.getByTestId('gap-placeholder-37').textContent).toContain('37');
    expect(screen.getByTestId('gap-placeholder-37').textContent).toContain('____');
    expect(screen.queryByTestId('gap-blank-gap-2')).not.toBeInTheDocument();
    expect(screen.getAllByTestId(/^gap-card-gap-/)).toHaveLength(1);
    expect(screen.queryByTestId('gap-card-gap-2')).not.toBeInTheDocument();
  });

  it('matches targets when onlyDifficult keeps a single warning gap', () => {
    const targets = renderTeach(makeGapBlock(), {
      onlyDifficult: true,
      questionResults: {
        'gap-1': { difficulty: 'mastered' },
        'gap-2': { difficulty: 'warning', accuracyRate: 42 },
      },
    });

    expect(targets).toEqual([{ questionId: 'gap-2', questionNumber: '37', paragraphId: 'p2' }]);
    expect(selectIds()).toEqual(['gap-select-gap-2']);
    expect(screen.getByTestId('gap-placeholder-36').textContent).toContain('36');
    expect(screen.queryByTestId('gap-blank-gap-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('gap-select-gap-2')).toBeInTheDocument();
    expect(screen.queryByTestId('gap-select-gap-1')).not.toBeInTheDocument();
    expect(screen.getAllByTestId(/^gap-card-gap-/)).toHaveLength(1);
    expect(screen.queryByTestId('gap-card-gap-1')).not.toBeInTheDocument();
  });

  it('has no selects, blanks or cards when onlyDifficult yields no targets', () => {
    const targets = renderTeach(makeGapBlock(), { onlyDifficult: true, questionResults: {} });

    expect(targets).toEqual([]);
    expect(selectIds()).toEqual([]);
    expect(screen.queryAllByTestId(/^gap-blank-/)).toHaveLength(0);
    expect(screen.queryAllByTestId(/^gap-card-gap-/)).toHaveLength(0);
    expect(screen.getByTestId('gap-placeholder-36')).toBeInTheDocument();
    expect(screen.getByTestId('gap-placeholder-37')).toBeInTheDocument();
    expect(screen.getByTestId('gap-empty')).toBeInTheDocument();
  });

  it('binds each gap to the paragraph that parses its number, not to its position', () => {
    // Paragraph order is p2 then p1 while gap order stays gap-1 (36) then gap-2 (37).
    const block = makeGapBlock({
      paragraphs: [
        { id: 'p2', en: P2_EN, zh: '第二段', anchors: [] },
        { id: 'p1', en: P1_EN, zh: '第一段', anchors: [] },
      ],
    });
    const targets = renderTeach(block);

    expect(targets).toEqual([
      { questionId: 'gap-1', questionNumber: '36', paragraphId: 'p1' },
      { questionId: 'gap-2', questionNumber: '37', paragraphId: 'p2' },
    ]);
    expect(within(screen.getByTestId('gap-paragraph-p1')).getByTestId('gap-select-gap-1'))
      .toBeInTheDocument();
    expect(within(screen.getByTestId('gap-paragraph-p2')).getByTestId('gap-select-gap-2'))
      .toBeInTheDocument();
    expect(within(screen.getByTestId('gap-paragraph-p1')).queryByTestId('gap-select-gap-2'))
      .not.toBeInTheDocument();
    expect(within(screen.getByTestId('gap-paragraph-p2')).queryByTestId('gap-select-gap-1'))
      .not.toBeInTheDocument();
  });

  it('renders no select, blank or placeholder for a gap whose number has no placeholder anywhere', () => {
    const block = makeGapBlock({
      paragraphs: [{ id: 'p1', en: 'Only {{36}} is placed here.', anchors: [] }],
    });
    const targets = renderTeach(block);

    expect(targets).toEqual([
      { questionId: 'gap-1', questionNumber: '36', paragraphId: 'p1' },
      { questionId: 'gap-2', questionNumber: '37' },
    ]);
    // The orphan gap is still a step target (it has a questionId and an
    // analysis card), but it has no paragraph control to select or jump from.
    expect(selectIds()).toEqual(['gap-select-gap-1']);
    expect(screen.queryByTestId('gap-select-gap-2')).not.toBeInTheDocument();
    expect(screen.queryByTestId('gap-blank-gap-2')).not.toBeInTheDocument();
    expect(screen.queryByTestId('gap-placeholder-37')).not.toBeInTheDocument();
    expect(screen.getAllByTestId(/^gap-card-gap-/)).toHaveLength(targets.length);
    expect(screen.getByTestId('gap-card-gap-2')).toBeInTheDocument();
  });

  it('keeps select ids in the same order as target ids for a fully rated block', () => {
    const block = makeGapBlock();
    const questionResults: QuestionResultsMap = {
      'gap-1': { difficulty: 'warning' },
      'gap-2': { difficulty: 'critical' },
    };
    const targets = renderTeach(block, { onlyDifficult: true, questionResults });

    expect(targets.map((target) => target.questionId)).toEqual(['gap-1', 'gap-2']);
    expect(selectIds()).toEqual(targets.map((target) => `gap-select-${target.questionId}`).sort());
    expect(screen.getAllByTestId(/^gap-card-gap-/)).toHaveLength(2);
  });
});
