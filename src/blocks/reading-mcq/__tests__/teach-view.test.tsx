import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getKnowledgeTagLabel } from '../../shared/labels';
import type { RateQuestionHandler, StepPhase } from '../../../core/registry/step-types';
import { ReadingTeachView } from '../TeachView';
import {
  allMasteredResults,
  blockWith,
  questionResults,
  readingBlock,
  teachProps,
} from './fixtures';

afterEach(cleanup);

function card(questionId: string): HTMLElement {
  return screen.getByTestId(`reading-question-${questionId}`);
}

function clickableTexts(root: HTMLElement): string[] {
  return within(root)
    .getAllByTestId('clickable-text')
    .map((node) => node.textContent ?? '');
}

describe('ReadingTeachView · layout and ClickableText', () => {
  it('renders title, passage and every question card with intact text and Chinese tag badges', () => {
    render(<ReadingTeachView {...teachProps({ mode: 'prep' })} />);
    const root = screen.getByTestId('reading-teach');
    expect(root).toHaveAttribute('data-mode', 'prep');
    expect(root).toHaveAttribute('data-view', 'both');
    expect(root).toHaveTextContent(readingBlock.title);
    expect(root).toHaveTextContent(readingBlock.subtitle ?? '');
    expect(root).toHaveTextContent('共 4 / 4 题');

    const passage = screen.getByTestId('reading-passage');
    expect(within(passage).getAllByTestId('spotlight-paragraph')).toHaveLength(3);
    expect(clickableTexts(passage)).toEqual(readingBlock.paragraphs.map((paragraph) => paragraph.en));

    for (const question of readingBlock.questions) {
      const node = card(question.id);
      expect(within(node).getByTestId(`stem-${question.id}`).textContent).toBe(question.stem);
      for (const option of question.options) {
        const optionNode = within(node).getByTestId(`reading-option-${question.id}-${option.label}`);
        expect(within(optionNode).getByTestId('clickable-text').textContent).toBe(option.text);
      }
      expect(within(node).getByTestId(`knowledge-tag-${question.id}`)).toHaveTextContent(
        getKnowledgeTagLabel(question.knowledgeTag),
      );
      expect(within(node).getByTestId(`answer-toggle-${question.id}`)).toHaveTextContent('查看解析');
    }
    // Stems and options all go through ClickableText: 3 paragraphs + 4 stems + 16 options.
    expect(clickableTexts(root)).toHaveLength(23);
    expect(screen.queryByTestId('answer-q-1')).not.toBeInTheDocument();
  });

  it('switches between 双栏 / 只看原文 / 只看题目 with accessible pressed state', () => {
    render(<ReadingTeachView {...teachProps()} />);
    const both = screen.getByTestId('view-both');
    const passageOnly = screen.getByTestId('view-passage');
    const questionsOnly = screen.getByTestId('view-questions');
    expect(both).toHaveTextContent('双栏');
    expect(passageOnly).toHaveTextContent('只看原文');
    expect(questionsOnly).toHaveTextContent('只看题目');
    expect(both).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(passageOnly);
    expect(screen.getByTestId('reading-passage')).toBeInTheDocument();
    expect(screen.queryByTestId('reading-questions')).not.toBeInTheDocument();
    expect(passageOnly).toHaveAttribute('aria-pressed', 'true');
    expect(both).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(questionsOnly);
    expect(screen.queryByTestId('reading-passage')).not.toBeInTheDocument();
    expect(screen.getByTestId('reading-questions')).toBeInTheDocument();
    expect(card('q-1')).toBeInTheDocument();

    fireEvent.click(both);
    expect(screen.getByTestId('reading-passage')).toBeInTheDocument();
    expect(screen.getByTestId('reading-questions')).toBeInTheDocument();
    expect(screen.getByTestId('reading-teach')).toHaveAttribute('data-view', 'both');
  });

  it('uses sm:grid-cols-2 in dual-column mode, guards columns with min-w-0, and jumps to questions on narrow hint click', () => {
    render(<ReadingTeachView {...teachProps()} />);
    const grid = screen.getByTestId('reading-grid');
    expect(grid.classList.contains('sm:grid-cols-2')).toBe(true);
    expect(grid.classList.contains('lg:grid-cols-2')).toBe(false);
    expect(screen.getByTestId('reading-passage').classList.contains('min-w-0')).toBe(true);
    const questions = screen.getByTestId('reading-questions');
    expect(questions.classList.contains('min-w-0')).toBe(true);

    const hint = screen.getByTestId('reading-narrow-hint');
    expect(hint.classList.contains('sm:hidden')).toBe(true);
    const scrollIntoView = vi.fn();
    Object.defineProperty(questions, 'scrollIntoView', { value: scrollIntoView, configurable: true });
    fireEvent.click(screen.getByTestId('jump-to-questions'));
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
  });

  it('drops sm:grid-cols-2 and hides narrow hint in passage-only and questions-only modes', () => {
    render(<ReadingTeachView {...teachProps()} />);
    fireEvent.click(screen.getByTestId('view-passage'));
    expect(screen.getByTestId('reading-grid').classList.contains('sm:grid-cols-2')).toBe(false);
    expect(screen.queryByTestId('reading-narrow-hint')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('view-questions'));
    expect(screen.getByTestId('reading-grid').classList.contains('sm:grid-cols-2')).toBe(false);
    expect(screen.queryByTestId('reading-narrow-hint')).not.toBeInTheDocument();
  });

  it('shows paragraph translations only when showTranslation is on', () => {
    const { rerender } = render(<ReadingTeachView {...teachProps({ showTranslation: false })} />);
    expect(screen.queryByTestId('paragraph-translation')).not.toBeInTheDocument();
    rerender(<ReadingTeachView {...teachProps({ showTranslation: true })} />);
    const translations = screen.getAllByTestId('paragraph-translation');
    expect(translations).toHaveLength(3);
    expect(translations[0]).toHaveTextContent(readingBlock.paragraphs[0]?.zh ?? '');
  });

  it('renders the shared BlockExtrasBar for structure nodes and key expressions', () => {
    render(<ReadingTeachView {...teachProps()} />);
    expect(screen.getByTestId('block-extras')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('extras-toggle-structure'));
    expect(screen.getByTestId('structure-nodes')).toHaveTextContent('引入');
    fireEvent.click(screen.getByTestId('extras-toggle-expressions'));
    expect(screen.getByTestId('key-expressions')).toHaveTextContent('take care of');
    expect(screen.getByTestId('key-expressions')).toHaveTextContent('照顾；照料');
  });
});

describe('ReadingTeachView · navigation callbacks', () => {
  it('jumps to the question on card-body clicks and to evidence on 定位原文 only', () => {
    const onSpotlightJump = vi.fn<(questionId: string, phase?: StepPhase) => void>();
    render(<ReadingTeachView {...teachProps({ onSpotlightJump })} />);

    fireEvent.click(card('q-2'));
    expect(onSpotlightJump).toHaveBeenLastCalledWith('q-2', 'question');

    fireEvent.click(within(card('q-3')).getByTestId('knowledge-tag-q-3'));
    expect(onSpotlightJump).toHaveBeenLastCalledWith('q-3', 'question');

    fireEvent.click(screen.getByTestId('stem-q-4'));
    expect(onSpotlightJump).toHaveBeenLastCalledWith('q-4', 'question');

    const callsBeforeLocate = onSpotlightJump.mock.calls.length;
    fireEvent.click(screen.getByTestId('locate-q-2'));
    expect(onSpotlightJump).toHaveBeenCalledTimes(callsBeforeLocate + 1);
    expect(onSpotlightJump).toHaveBeenLastCalledWith('q-2', 'evidence');
    expect(screen.getAllByRole('button', { name: '定位原文' })).toHaveLength(4);
  });

  it('does not trigger the card jump when clicking a word token in the stem or an option', () => {
    const onSpotlightJump = vi.fn<(questionId: string, phase?: StepPhase) => void>();
    render(<ReadingTeachView {...teachProps({ onSpotlightJump })} />);

    fireEvent.click(within(screen.getByTestId('stem-q-1')).getByRole('button', { name: 'spring' }));
    fireEvent.click(
      within(screen.getByTestId('reading-option-q-1-B')).getByRole('button', { name: 'market' }),
    );
    fireEvent.click(
      within(screen.getByTestId('reading-passage')).getByRole('button', { name: 'notebook' }),
    );
    expect(onSpotlightJump).not.toHaveBeenCalled();
  });
});

describe('ReadingTeachView · difficulty rater and filter', () => {
  it('shows the current rating and accuracy, and reports new ratings without jumping', () => {
    const onRateQuestion = vi.fn<RateQuestionHandler>();
    const onSpotlightJump = vi.fn<(questionId: string, phase?: StepPhase) => void>();
    render(
      <ReadingTeachView
        {...teachProps({
          questionResults,
          onRateQuestion,
          onSpotlightJump,
          spotlight: {
            activeIndex: 0,
            activeQuestionId: 'q-1',
            activeAnchorId: null,
            activeParagraphId: null,
            phase: 'question',
            totalTargets: 4,
          },
        })}
      />,
    );

    const q1 = card('q-1');
    expect(within(q1).getByRole('group', { name: '第 1 题错题评级' })).toBeInTheDocument();
    expect(within(q1).getByTestId('difficulty-critical')).toHaveAttribute('data-active', 'true');
    expect(within(q1).getByTestId('difficulty-warning')).toHaveAttribute('data-active', 'false');
    expect(within(q1).getByTestId('accuracy-badge')).toHaveTextContent('正确率 42.5%');

    fireEvent.click(within(q1).getByTestId('difficulty-warning'));
    expect(onRateQuestion).toHaveBeenCalledTimes(1);
    expect(onRateQuestion).toHaveBeenCalledWith('q-1', '1', 'reading_detail', 'warning');

    // Clicking the accuracy badge / rater chrome is inside an interactive island.
    fireEvent.click(within(card('q-2')).getByTestId('accuracy-badge'));
    expect(onSpotlightJump).not.toHaveBeenCalled();

    // Unrated question: nothing active, no accuracy badge.
    const q4 = card('q-4');
    expect(within(q4).getByTestId('difficulty-critical')).toHaveAttribute('data-active', 'false');
    expect(within(q4).queryByTestId('accuracy-badge')).not.toBeInTheDocument();
  });

  it('keeps only critical/warning questions under onlyDifficult and shows a friendly empty state', () => {
    const { rerender } = render(
      <ReadingTeachView {...teachProps({ onlyDifficult: true, questionResults })} />,
    );
    expect(card('q-1')).toBeInTheDocument();
    expect(card('q-2')).toBeInTheDocument();
    expect(screen.queryByTestId('reading-question-q-3')).not.toBeInTheDocument();
    expect(screen.queryByTestId('reading-question-q-4')).not.toBeInTheDocument();
    expect(screen.getByTestId('reading-teach')).toHaveTextContent('共 2 / 4 题');
    expect(screen.getByTestId('reading-teach')).toHaveTextContent('仅看错题');
    expect(screen.getByTestId('reading-passage')).toBeInTheDocument();

    rerender(
      <ReadingTeachView
        {...teachProps({ onlyDifficult: true, questionResults: allMasteredResults })}
      />,
    );
    expect(document.querySelectorAll('[data-testid^="reading-question-"]')).toHaveLength(0);
    const empty = screen.getByTestId('reading-empty');
    expect(empty).toHaveAttribute('data-empty-reason', 'only-difficult');
    expect(empty).toHaveTextContent('本节暂无错题');
    expect(empty).toHaveTextContent('关闭筛选即可查看全部题目');
    expect(screen.getByTestId('reading-passage')).toBeInTheDocument();
  });

  it('shows the no-questions empty state for a block without questions', () => {
    render(
      <ReadingTeachView
        {...teachProps({ block: blockWith({ questions: [] }), onlyDifficult: true })}
      />,
    );
    const empty = screen.getByTestId('reading-empty');
    expect(empty).toHaveAttribute('data-empty-reason', 'no-questions');
    expect(empty).toHaveTextContent('本段暂无题目');
  });
});
