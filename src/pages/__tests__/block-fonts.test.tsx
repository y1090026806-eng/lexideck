/**
 * Dual-track font sizing contract for the four core TeachViews.
 *
 * The reader exposes `--lexi-passage-fs` (passage prose + translations) and
 * `--lexi-question-fs` (stems, options, blanks/inputs, analysis prose) as CSS
 * variables on its root. Block TeachViews consume them through the arbitrary
 * `text-[length:var(--lexi-*)]` utilities while auxiliary meta text (counts,
 * tags, numbers, tabs, small labels) keeps a fixed `text-xs` / `text-sm` /
 * `text-[11px]` size so large type never inflates chrome.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Block } from '../../core/schema';
import {
  choiceBlock,
  fillBlock,
  gapBlock,
  makeSpotlight,
  readingBlock,
} from '../../blocks/__tests__/fixtures';
import { registry } from '../../blocks/__tests__/helpers';
import { TeachReader } from '../teach/TeachReader';

const PASSAGE_FS = 'text-[length:var(--lexi-passage-fs,20px)]';
const QUESTION_FS = 'text-[length:var(--lexi-question-fs,18px)]';
const VAR_PATTERN = /--lexi-(?:passage|question)-fs/;
const PASSAGE_PX = 22;
const QUESTION_PX = 19;

afterEach(cleanup);

function renderReader(block: Block): HTMLElement {
  const plugin = registry.get(block.type);
  if (plugin === undefined) {
    throw new Error(`Block plugin "${block.type}" is not registered.`);
  }
  render(
    <TeachReader
      block={block}
      plugin={plugin}
      passageFontSize={PASSAGE_PX}
      questionFontSize={QUESTION_PX}
      stageMode="teach"
      showTranslation
      onlyDifficult={false}
      questionResults={{}}
      onRateQuestion={vi.fn()}
      spotlight={makeSpotlight()}
      onSpotlightJump={vi.fn()}
    />,
  );
  return screen.getByTestId('teach-reader');
}

/** True when `el` or one of its ancestors carries the variable class token. */
function scopedBy(el: Element, token: string): boolean {
  let current: Element | null = el;
  while (current !== null) {
    if (current.classList.contains(token)) return true;
    current = current.parentElement;
  }
  return false;
}

function expectVarSize(el: Element, token: string): void {
  expect(el).toHaveClass(token);
}

/** Meta inside a variable scope must explicitly override with a fixed size class. */
function expectFixedMeta(el: Element, sizeClass: string): void {
  expect(el).toHaveClass(sizeClass);
  expect(el.className).not.toMatch(VAR_PATTERN);
}

/** Meta outside every variable scope keeps a fixed size and never inherits one. */
function expectUnscaledMeta(el: Element, sizeClass: string): void {
  expectFixedMeta(el, sizeClass);
  expect(scopedBy(el, PASSAGE_FS)).toBe(false);
  expect(scopedBy(el, QUESTION_FS)).toBe(false);
}

describe('reading_mcq TeachView fonts', () => {
  it('sizes passage/translation/stem/options/analysis with the two variables', () => {
    const reader = renderReader(readingBlock);
    expect(reader.style.getPropertyValue('--lexi-passage-fs')).toBe(`${PASSAGE_PX}px`);
    expect(reader.style.getPropertyValue('--lexi-question-fs')).toBe(`${QUESTION_PX}px`);
    expect(reader).toHaveAttribute('data-passage-font-size', String(PASSAGE_PX));
    expect(reader).toHaveAttribute('data-question-font-size', String(QUESTION_PX));

    const passage = screen.getByTestId('reading-passage');
    const paragraphs = within(passage).getAllByTestId('spotlight-paragraph');
    expect(paragraphs).toHaveLength(3);
    for (const paragraph of paragraphs) expectVarSize(paragraph, PASSAGE_FS);
    const translations = within(passage).getAllByTestId('paragraph-translation');
    expect(translations).toHaveLength(1);
    const translation = translations[0];
    if (translation === undefined) throw new Error('missing reading translation');
    expectVarSize(translation, PASSAGE_FS);
    expect(translation).toHaveClass('text-slate-500');

    expectVarSize(screen.getByTestId('stem-q-1'), QUESTION_FS);
    expectVarSize(screen.getByTestId('reading-option-q-1-A'), QUESTION_FS);

    fireEvent.click(screen.getByTestId('answer-toggle-q-1'));
    const answer = screen.getByTestId('answer-q-1');
    const answerParagraph = answer.querySelector('p');
    if (answerParagraph === null) throw new Error('missing answer paragraph');
    expectVarSize(answerParagraph, QUESTION_FS);
    const panel = screen.getByTestId('analysis-panel-q-1');
    expectVarSize(panel, QUESTION_FS);
    const answerLabel = screen.getByTestId('answer-label-q-1');
    expect(answerLabel).toHaveClass('font-semibold');
    expect(scopedBy(answerLabel, QUESTION_FS)).toBe(true);
    const answerPrefix = within(answer).getByText('正确答案：');
    expectFixedMeta(answerPrefix, 'text-xs');

    fireEvent.click(screen.getByTestId('analysis-tab-distractors'));
    const distractors = screen.getByTestId('distractors-q-1');
    expectVarSize(panel, QUESTION_FS);
    expectFixedMeta(within(distractors).getByText('B'), 'text-[11px]');
  });

  it('keeps count, title, tags, buttons, tabs and placeholders at fixed sizes', () => {
    renderReader(readingBlock);
    expectUnscaledMeta(screen.getByText('共 4 / 4 题'), 'text-xs');
    expectUnscaledMeta(screen.getByTestId('knowledge-tag-q-1'), 'text-xs');
    expectUnscaledMeta(screen.getByTestId('locate-q-1'), 'text-xs');
    expectUnscaledMeta(screen.getByTestId('answer-toggle-q-1'), 'text-xs');
    expectUnscaledMeta(
      screen.getByRole('heading', { name: '阅读理解 A 篇：The School Garden' }),
      'text-lg',
    );
    expectUnscaledMeta(screen.getByText('校园菜园里的劳动课'), 'text-sm');
    expectUnscaledMeta(within(screen.getByTestId('reading-passage')).getByRole('heading', { name: '原文' }), 'text-sm');

    fireEvent.click(screen.getByTestId('answer-toggle-q-2'));
    for (const tabId of ['analysis-tab-whyCorrect', 'analysis-tab-distractors', 'analysis-tab-takeaway']) {
      expectUnscaledMeta(screen.getByTestId(tabId), 'text-xs');
    }
    fireEvent.click(screen.getByTestId('analysis-tab-takeaway'));
    const placeholder = screen.getByTestId('analysis-panel-q-2').querySelector('p');
    if (placeholder === null) throw new Error('missing analysis placeholder');
    expectFixedMeta(placeholder, 'text-xs');
  });
});

describe('gap_matching TeachView fonts', () => {
  it('sizes passage/blanks/options/expanded analysis and keeps its meta fixed', () => {
    renderReader(gapBlock);
    const passage = screen.getByTestId('gap-passage');
    expectVarSize(within(passage).getByTestId('gap-paragraph-p1'), PASSAGE_FS);
    expectVarSize(within(passage).getByTestId('gap-paragraph-p2'), PASSAGE_FS);
    const translations = within(passage).getAllByTestId('paragraph-translation');
    expect(translations).toHaveLength(2);
    for (const translation of translations) expectVarSize(translation, PASSAGE_FS);

    const select = screen.getByTestId('gap-select-gap-1');
    expectVarSize(select, QUESTION_FS);
    fireEvent.change(select, { target: { value: 'C' } });
    const preview = screen.getByTestId('gap-preview-gap-1');
    expectVarSize(preview, QUESTION_FS);

    const optionA = screen.getByTestId('gap-option-A');
    expectVarSize(optionA, QUESTION_FS);
    expectFixedMeta(within(optionA).getByText('A'), 'text-[11px]');
    expectUnscaledMeta(screen.getByTestId('gap-title'), 'text-lg');
    expectUnscaledMeta(screen.getByText('Reading habits'), 'text-sm');
    expectUnscaledMeta(
      within(screen.getByTestId('gap-options')).getByRole('heading', { name: '选项' }),
      'text-xs',
    );
    expectFixedMeta(screen.getByTestId('gap-number-gap-1'), 'text-[11px]');

    fireEvent.click(screen.getByTestId('gap-card-toggle-gap-1'));
    const body = screen.getByTestId('gap-card-body-gap-1');
    expectVarSize(body, QUESTION_FS);
    const correct = screen.getByTestId('gap-correct-option-gap-1');
    expect(scopedBy(correct, QUESTION_FS)).toBe(true);
    expectFixedMeta(within(correct).getByText('正确选项：'), 'text-xs');
    const signals = screen.getByTestId('gap-signals-gap-1');
    expectFixedMeta(within(signals).getByText('衔接信号：'), 'text-xs');
    const chips = Array.from(signals.querySelectorAll('span.text-xs'));
    expect(chips.length).toBeGreaterThan(1);
    for (const chip of chips) expectFixedMeta(chip, 'text-xs');
    const analysis = screen.getByTestId('gap-analysis-gap-1');
    expect(scopedBy(analysis, QUESTION_FS)).toBe(true);
    expectFixedMeta(within(analysis).getByText('衔接分析：'), 'text-xs');

    expectUnscaledMeta(screen.getByTestId('gap-answer-gap-1'), 'text-[11px]');
    expectUnscaledMeta(screen.getByTestId('gap-tag-gap-1'), 'text-[11px]');
    expectUnscaledMeta(screen.getByTestId('gap-card-toggle-gap-1'), 'text-[11px]');
  });
});

describe('inline_choice TeachView fonts', () => {
  it('sizes passage/blanks/option gloss/expanded analysis and keeps its meta fixed', () => {
    renderReader(choiceBlock);
    const passage = screen.getByTestId('choice-passage');
    expectVarSize(within(passage).getByTestId('choice-paragraph-p1'), PASSAGE_FS);
    const translations = within(passage).getAllByTestId('paragraph-translation');
    expect(translations).toHaveLength(3);
    for (const translation of translations) expectVarSize(translation, PASSAGE_FS);

    const select = screen.getByTestId('choice-select-choice-b1');
    expectVarSize(select, QUESTION_FS);
    fireEvent.change(select, { target: { value: 'B' } });

    expectUnscaledMeta(screen.getByTestId('choice-title'), 'text-lg');
    expectUnscaledMeta(screen.getByTestId('choice-subtitle'), 'text-sm');
    expectFixedMeta(screen.getByTestId('choice-number-choice-b1'), 'text-[11px]');

    fireEvent.click(screen.getByTestId('choice-card-toggle-choice-b1'));
    const body = screen.getByTestId('choice-card-body-choice-b1');
    expectVarSize(body, QUESTION_FS);
    const optionB = screen.getByTestId('choice-card-option-choice-b1-B');
    expect(scopedBy(optionB, QUESTION_FS)).toBe(true);
    const gloss = within(optionB).getByText('（紧张的）');
    expect(scopedBy(gloss, QUESTION_FS)).toBe(true);
    expect(gloss.className).not.toMatch(VAR_PATTERN);
    expectFixedMeta(within(body).getByText('选项词义'), 'text-xs');
    expectFixedMeta(screen.getByTestId('choice-card-option-answer-choice-b1-B'), 'text-xs');
    const clue = screen.getByTestId('choice-clue-choice-b1');
    expect(scopedBy(clue, QUESTION_FS)).toBe(true);
    expectFixedMeta(within(clue).getByText('线索：'), 'text-xs');

    expectUnscaledMeta(screen.getByTestId('choice-answer-choice-b1'), 'text-xs');
    expectUnscaledMeta(screen.getByTestId('choice-tag-choice-b1'), 'text-xs');
    expectUnscaledMeta(screen.getByTestId('choice-card-number-choice-b1'), 'text-xs');
    expectUnscaledMeta(screen.getByTestId('choice-card-toggle-choice-b1'), 'text-xs');
  });
});

describe('inline_fill TeachView fonts', () => {
  it('sizes passage/translation/inputs/expanded analysis and keeps its meta fixed', () => {
    renderReader(fillBlock);
    for (const id of ['fill-paragraph-p1', 'fill-paragraph-p2', 'fill-paragraph-p3']) {
      expectVarSize(screen.getByTestId(id), PASSAGE_FS);
    }
    for (const id of ['fill-translation-p1', 'fill-translation-p2', 'fill-translation-p3']) {
      expectVarSize(screen.getByTestId(id), PASSAGE_FS);
    }
    expectVarSize(screen.getByTestId('fill-input-fill-b1'), QUESTION_FS);
    expectFixedMeta(screen.getByTestId('fill-blank-number-fill-b1'), 'text-[11px]');
    expectFixedMeta(screen.getByTestId('fill-hint-fill-b1'), 'text-xs');

    expectUnscaledMeta(screen.getByTestId('fill-title'), 'text-base');
    expectUnscaledMeta(screen.getByTestId('fill-subtitle'), 'text-xs');
    expectUnscaledMeta(screen.getByTestId('fill-card-number-fill-b1'), 'text-[11px]');
    expectUnscaledMeta(screen.getByTestId('fill-card-tag-fill-b1'), 'text-xs');

    fireEvent.click(screen.getByTestId('fill-card-toggle-fill-b1'));
    const body = screen.getByTestId('fill-card-body-fill-b1');
    expectVarSize(body, QUESTION_FS);
    expect(scopedBy(screen.getByTestId('fill-card-answers-fill-b1'), QUESTION_FS)).toBe(true);
    expect(scopedBy(screen.getByTestId('fill-card-answer-fill-b1-0'), QUESTION_FS)).toBe(true);
    expect(scopedBy(screen.getByTestId('fill-card-analysis-fill-b1'), QUESTION_FS)).toBe(true);
    expectFixedMeta(within(body).getByText('可接受答案：'), 'text-sm');
    expectFixedMeta(within(body).getByText('解析：'), 'text-sm');
  });
});
