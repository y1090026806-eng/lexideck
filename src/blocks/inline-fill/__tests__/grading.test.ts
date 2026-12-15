import { describe, expect, it } from 'vitest';
import {
  formatFillScore,
  gradeFillAnswers,
  isFillAnswerCorrect,
  normalizeFillAnswer,
} from '../grading';
import type { FillBlankLike } from '../grading';

function blank(id: string, acceptedAnswers: readonly string[]): FillBlankLike {
  return { id, acceptedAnswers };
}

const BLANKS: readonly FillBlankLike[] = [
  blank('b1', ['walked']),
  blank('b2', ['was', 'felt']),
  blank('b3', ['to hand in', 'to hand']),
];

describe('normalizeFillAnswer', () => {
  it('trims surrounding whitespace', () => {
    expect(normalizeFillAnswer('  walked  ')).toBe('walked');
    expect(normalizeFillAnswer('\twas\n')).toBe('was');
  });

  it('collapses internal whitespace runs (spaces, tabs, newlines) to one space', () => {
    expect(normalizeFillAnswer('to   hand in')).toBe('to hand in');
    expect(normalizeFillAnswer('to\thand\tin')).toBe('to hand in');
    expect(normalizeFillAnswer('to\nhand\r\nin')).toBe('to hand in');
    expect(normalizeFillAnswer('  To   HAND   IN  ')).toBe('to hand in');
  });

  it('lowercases letters but keeps punctuation and spelling intact', () => {
    expect(normalizeFillAnswer('Walked')).toBe('walked');
    expect(normalizeFillAnswer("Didn't")).toBe("didn't");
    expect(normalizeFillAnswer('walked.')).toBe('walked.');
    expect(normalizeFillAnswer('TWO')).toBe('two');
  });

  it('normalizes empty and whitespace-only input to the empty string', () => {
    expect(normalizeFillAnswer('')).toBe('');
    expect(normalizeFillAnswer('   ')).toBe('');
    expect(normalizeFillAnswer('\t\n ')).toBe('');
  });
});

describe('isFillAnswerCorrect', () => {
  it('accepts an exact match', () => {
    expect(isFillAnswerCorrect('walked', ['walked'])).toBe(true);
  });

  it('is case-insensitive', () => {
    expect(isFillAnswerCorrect('Walked', ['walked'])).toBe(true);
    expect(isFillAnswerCorrect('walked', ['WALKED'])).toBe(true);
    expect(isFillAnswerCorrect('WaLkEd', ['wAlKeD'])).toBe(true);
  });

  it('ignores surrounding whitespace and repeated internal whitespace', () => {
    expect(isFillAnswerCorrect('  walked ', ['walked'])).toBe(true);
    expect(isFillAnswerCorrect('To   hand\tin', ['to hand in'])).toBe(true);
    expect(isFillAnswerCorrect('to hand in', ['  To   HAND   IN  '])).toBe(true);
  });

  it('accepts any one of several accepted answers', () => {
    expect(isFillAnswerCorrect('was', ['was', 'felt'])).toBe(true);
    expect(isFillAnswerCorrect('felt', ['was', 'felt'])).toBe(true);
    expect(isFillAnswerCorrect('  FELT  ', ['was', 'felt'])).toBe(true);
  });

  it('rejects a wrong answer', () => {
    expect(isFillAnswerCorrect('walk', ['walked'])).toBe(false);
    expect(isFillAnswerCorrect('is', ['was', 'felt'])).toBe(false);
    expect(isFillAnswerCorrect('walked away', ['walked'])).toBe(false);
  });

  it('never accepts empty or whitespace-only input, even when accepted answers are empty', () => {
    expect(isFillAnswerCorrect('', ['walked'])).toBe(false);
    expect(isFillAnswerCorrect('   ', ['walked'])).toBe(false);
    expect(isFillAnswerCorrect('', [''])).toBe(false);
    expect(isFillAnswerCorrect('   ', ['  '])).toBe(false);
    expect(isFillAnswerCorrect('', [])).toBe(false);
  });

  it('ignores blank/whitespace accepted answers for non-empty input', () => {
    expect(isFillAnswerCorrect('walked', ['', '   ', 'Walked'])).toBe(true);
    expect(isFillAnswerCorrect('anything', ['', '  '])).toBe(false);
    expect(isFillAnswerCorrect('walked', [])).toBe(false);
  });

  it('treats punctuation as significant and does not accept partial words', () => {
    expect(isFillAnswerCorrect('walked', ['walked.'])).toBe(false);
    expect(isFillAnswerCorrect("didn't", ["didn't"])).toBe(true);
    expect(isFillAnswerCorrect('hand', ['to hand in'])).toBe(false);
  });

  it('compares multi-word answers after normalization', () => {
    expect(isFillAnswerCorrect(' to hand in ', ['to hand in'])).toBe(true);
    expect(isFillAnswerCorrect('TO HAND IN', ['to hand in'])).toBe(true);
    expect(isFillAnswerCorrect('to handin', ['to hand in'])).toBe(false);
  });
});

describe('gradeFillAnswers', () => {
  it('grades every supplied blank and counts correct answers', () => {
    const summary = gradeFillAnswers({ b1: ' Walked ', b2: 'felt', b3: 'to hand' }, BLANKS);
    expect(summary).toEqual({
      results: { b1: true, b2: true, b3: true },
      correctCount: 3,
      total: 3,
    });
  });

  it('marks unanswered blanks wrong and still counts them in the total', () => {
    const summary = gradeFillAnswers({ b1: 'walked' }, BLANKS);
    expect(summary).toEqual({
      results: { b1: true, b2: false, b3: false },
      correctCount: 1,
      total: 3,
    });
  });

  it('treats undefined, empty and whitespace-only entries as wrong', () => {
    const summary = gradeFillAnswers(
      { b1: undefined, b2: '', b3: '   ' },
      BLANKS,
    );
    expect(summary.results).toEqual({ b1: false, b2: false, b3: false });
    expect(summary.correctCount).toBe(0);
    expect(summary.total).toBe(3);
  });

  it('returns a result for every blank even when all answers are wrong', () => {
    const summary = gradeFillAnswers({ b1: 'walk', b2: 'is', b3: 'hand in' }, BLANKS);
    expect(summary.results).toEqual({ b1: false, b2: false, b3: false });
    expect(summary.correctCount).toBe(0);
  });

  it('ignores extra keys that are not part of the graded visible blanks', () => {
    const summary = gradeFillAnswers(
      { b1: 'walked', b2: 'was', b3: 'to hand in', hidden: 'whatever' },
      BLANKS.slice(0, 2),
    );
    expect(summary).toEqual({
      results: { b1: true, b2: true },
      correctCount: 2,
      total: 2,
    });
    expect('hidden' in summary.results).toBe(false);
  });

  it('handles an empty blank list', () => {
    expect(gradeFillAnswers({}, [])).toEqual({ results: {}, correctCount: 0, total: 0 });
    expect(gradeFillAnswers({ b1: 'walked' }, [])).toEqual({
      results: {},
      correctCount: 0,
      total: 0,
    });
  });
});

describe('formatFillScore', () => {
  it('builds the canonical score label', () => {
    expect(formatFillScore({ correctCount: 0, total: 3 })).toBe('答对 0/3');
    expect(formatFillScore({ correctCount: 2, total: 3 })).toBe('答对 2/3');
    expect(formatFillScore({ correctCount: 3, total: 3 })).toBe('答对 3/3');
    expect(formatFillScore({ correctCount: 0, total: 0 })).toBe('答对 0/0');
  });
});
