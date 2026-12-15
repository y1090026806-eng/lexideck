import type { QuestionResultsMap } from '../../core/registry/step-types';

/**
 * The single visibility rule shared by every block's `getStepTargets`,
 * `TeachView` and `PrintView`.
 *
 * With `onlyDifficult` enabled, only `critical` (🔴 重灾) and `warning`
 * (🟡 易错) questions stay visible; unrated or `mastered` questions are hidden.
 * Every consumer must call this function so the clicker targets, on-screen
 * cards and printed handout always agree.
 */
export function isQuestionVisible(
  questionId: string,
  onlyDifficult: boolean,
  questionResults: QuestionResultsMap,
): boolean {
  if (!onlyDifficult) {
    return true;
  }
  const result = questionResults[questionId];
  return result?.difficulty === 'critical' || result?.difficulty === 'warning';
}
