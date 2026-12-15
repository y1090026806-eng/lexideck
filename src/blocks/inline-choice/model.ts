import type {
  QuestionResultsMap,
} from '../../core/registry/step-types';
import { isQuestionVisible, parseGapParagraph } from '../shared';
import type {
  ChoiceBlank,
  ChoiceOption,
  ChoiceResultState,
  ChoiceSelections,
  InlineChoiceBlock,
} from './types';

export const EMPTY_TEACH_COPY =
  '当前筛选下没有需要讲评的题目。关闭「仅看错题」可查看全部题目；只有 🔴 重灾 / 🟡 易错 的题目会出现在讲评中。';

export const EMPTY_PRINT_COPY = '当前筛选下没有可打印的题目。';

/** Visible blanks follow the shared `onlyDifficult` rule used by `getStepTargets`. */
export function getVisibleBlanks(
  block: InlineChoiceBlock,
  onlyDifficult: boolean,
  questionResults: QuestionResultsMap,
): ChoiceBlank[] {
  return block.blanks.filter((blank) =>
    isQuestionVisible(blank.id, onlyDifficult, questionResults),
  );
}

/** Lookup table from blank number to blank; the paragraph token references the number. */
export function indexBlanksByNumber(block: InlineChoiceBlock): Map<string, ChoiceBlank> {
  const map = new Map<string, ChoiceBlank>();
  for (const blank of block.blanks) {
    if (!map.has(blank.number)) map.set(blank.number, blank);
  }
  return map;
}

/** Paragraph that contains the `{{blankNumber}}` token for the given blank. */
export function findBlankParagraph(
  block: InlineChoiceBlock,
  blankNumber: string,
): InlineChoiceBlock['paragraphs'][number] | undefined {
  return block.paragraphs.find((paragraph) =>
    parseGapParagraph(paragraph.en).gapNumbers.includes(blankNumber),
  );
}

export function findOptionByLabel(
  blank: ChoiceBlank,
  label: string,
): ChoiceOption | undefined {
  return blank.options.find((option) => option.label === label);
}

/** Option text as shown in the inline select: English + optional Chinese gloss. */
export function formatChoiceOption(option: ChoiceOption): string {
  const head = `${option.label}. ${option.text}`;
  return option.zh !== undefined && option.zh !== '' ? `${head}（${option.zh}）` : head;
}

/** Grading state derived from the current selection + graded flag (unanswered = wrong). */
export function resultForSelection(
  blank: ChoiceBlank,
  selections: ChoiceSelections,
  graded: boolean,
): ChoiceResultState {
  if (!graded) return 'ungraded';
  return selections[blank.id] === blank.answer ? 'correct' : 'wrong';
}

export function countCorrect(
  visibleBlanks: readonly ChoiceBlank[],
  selections: ChoiceSelections,
): number {
  return visibleBlanks.reduce(
    (count, blank) => count + (selections[blank.id] === blank.answer ? 1 : 0),
    0,
  );
}

export function formatChoiceScore(correct: number, total: number): string {
  return `答对 ${correct}/${total}`;
}
