/**
 * Pure grading logic for inline-fill (语法填空).
 *
 * Answers are compared after a forgiving normalization: surrounding whitespace
 * is trimmed, internal whitespace runs collapse to one space, and comparison is
 * case-insensitive. An empty (or whitespace-only) input is never correct, even
 * when the accepted list happens to contain an empty string.
 */

/** Maximum number of accepted answers is not enforced here; the editor owns UX. */
export interface FillBlankLike {
  id: string;
  acceptedAnswers: readonly string[];
}

export interface FillGradeSummary {
  /** Per-blank correctness keyed by blank id (visible blanks only). */
  results: Record<string, boolean>;
  correctCount: number;
  total: number;
}

/**
 * Normalize one answer for comparison: trim, collapse internal whitespace runs
 * to a single space, lowercase. Punctuation and spelling are left untouched.
 */
export function normalizeFillAnswer(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * True when `input` matches any accepted answer after normalization.
 * Empty input never matches; empty accepted answers are ignored.
 */
export function isFillAnswerCorrect(
  input: string,
  acceptedAnswers: readonly string[],
): boolean {
  const normalizedInput = normalizeFillAnswer(input);
  if (normalizedInput === '') return false;
  return acceptedAnswers.some((accepted) => {
    const normalizedAccepted = normalizeFillAnswer(accepted);
    return normalizedAccepted !== '' && normalizedAccepted === normalizedInput;
  });
}

/**
 * Grade a batch of inputs against the given blanks.
 *
 * The result contains an entry for every supplied blank (unanswered blanks are
 * wrong), so callers can render feedback for the exact same visible set that
 * `getStepTargets` exposes. Extra keys in `inputs` (hidden blanks) are ignored.
 */
export function gradeFillAnswers(
  inputs: Readonly<Record<string, string | undefined>>,
  blanks: readonly FillBlankLike[],
): FillGradeSummary {
  const results: Record<string, boolean> = {};
  let correctCount = 0;
  for (const blank of blanks) {
    const correct = isFillAnswerCorrect(inputs[blank.id] ?? '', blank.acceptedAnswers);
    results[blank.id] = correct;
    if (correct) correctCount += 1;
  }
  return { results, correctCount, total: blanks.length };
}

/** Build the canonical score label, e.g. `答对 2/3`. */
export function formatFillScore(summary: Pick<FillGradeSummary, 'correctCount' | 'total'>): string {
  return `答对 ${summary.correctCount}/${summary.total}`;
}
