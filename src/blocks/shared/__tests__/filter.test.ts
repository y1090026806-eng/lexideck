import { describe, expect, it } from 'vitest';
import type { QuestionResultsMap } from '../../../core/registry/step-types';
import { isQuestionVisible } from '../filter';

/** Mixed fixture: every rating state, plus missing / explicitly-undefined entries. */
const RESULTS: QuestionResultsMap = {
  'q-critical': { difficulty: 'critical', accuracyRate: 20 },
  'q-warning': { difficulty: 'warning', accuracyRate: 60 },
  'q-mastered': { difficulty: 'mastered', accuracyRate: 90 },
  'q-unrated': undefined,
  'q-critical-high-rate': { difficulty: 'critical', accuracyRate: 95 },
  'q-mastered-low-rate': { difficulty: 'mastered', accuracyRate: 10 },
};

const ALL_IDS = [
  'q-critical',
  'q-warning',
  'q-mastered',
  'q-unrated',
  'q-missing',
  'q-critical-high-rate',
  'q-mastered-low-rate',
] as const;

describe('isQuestionVisible', () => {
  it('shows every question when onlyDifficult is false, regardless of rating', () => {
    for (const id of ALL_IDS) {
      expect(isQuestionVisible(id, false, RESULTS)).toBe(true);
    }
    // Even an empty results map never hides anything in the full view.
    for (const id of ALL_IDS) {
      expect(isQuestionVisible(id, false, {})).toBe(true);
    }
  });

  it('keeps only critical and warning questions when onlyDifficult is true', () => {
    expect(isQuestionVisible('q-critical', true, RESULTS)).toBe(true);
    expect(isQuestionVisible('q-warning', true, RESULTS)).toBe(true);
    expect(isQuestionVisible('q-mastered', true, RESULTS)).toBe(false);
  });

  it('hides unrated, missing and explicitly undefined results when onlyDifficult is true', () => {
    expect(isQuestionVisible('q-unrated', true, RESULTS)).toBe(false);
    expect(isQuestionVisible('q-missing', true, RESULTS)).toBe(false);
    expect(isQuestionVisible('q-missing', true, {})).toBe(false);
    expect(isQuestionVisible('q-unrated', true, { 'q-unrated': undefined })).toBe(false);
  });

  it('decides by difficulty alone, never by accuracyRate', () => {
    // A "critical" question with a high score rate stays visible; a "mastered"
    // question with a low score rate stays hidden. The rating is the contract.
    expect(isQuestionVisible('q-critical-high-rate', true, RESULTS)).toBe(true);
    expect(isQuestionVisible('q-mastered-low-rate', true, RESULTS)).toBe(false);
  });

  it('returns strict booleans and does not mutate the results map', () => {
    const snapshot = JSON.stringify(RESULTS);
    for (const id of ALL_IDS) {
      expect(isQuestionVisible(id, false, RESULTS)).toBe(true);
      const visible = isQuestionVisible(id, true, RESULTS);
      expect(typeof visible).toBe('boolean');
    }
    expect(JSON.stringify(RESULTS)).toBe(snapshot);
  });
});
