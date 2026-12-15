import { describe, expect, it } from 'vitest';
import { getLemmaCandidates, normalizeWord } from '../lemmatizer';

/** [form, required lemma] for regular inflection pairs. */
const REGULAR_FORMS: [string, string][] = [
  ['studies', 'study'],
  ['tries', 'try'],
  ['cities', 'city'],
  ['boxes', 'box'],
  ['goes', 'go'],
  ['watches', 'watch'],
  ['stopped', 'stop'],
  ['planned', 'plan'],
  ['running', 'run'],
  ['played', 'play'],
  ['wanted', 'want'],
  ['opened', 'open'],
  ['moved', 'move'],
  ['closed', 'close'],
  ['used', 'use'],
  ['liked', 'like'],
  ['hoped', 'hope'],
  ['bigger', 'big'],
  ['biggest', 'big'],
  ['happier', 'happy'],
  ['happiest', 'happy'],
  ['easily', 'easy'],
  ['carefully', 'careful'],
  ['happily', 'happy'],
  ['simply', 'simple'],
  ['quickly', 'quick'],
  ['gently', 'gentle'],
  ['really', 'real'],
  ['finally', 'final'],
  ['sadly', 'sad'],
];

/** [word, required lemma] for prefix and suffix derivation pairs. */
const DERIVED_WORDS: [string, string][] = [
  ['unhappy', 'happy'],
  ['impossible', 'possible'],
  ['rewrite', 'write'],
  ['disappear', 'appear'],
  ['supermarket', 'market'],
  ['underground', 'ground'],
  ['international', 'national'],
  ['redo', 'do'],
  ['happiness', 'happy'],
  ['movement', 'move'],
  ['action', 'act'],
  ['national', 'nation'],
  ['famous', 'fame'],
  ['ability', 'able'],
  ['creative', 'create'],
  ['careful', 'care'],
  ['helpful', 'help'],
  ['wonderful', 'wonder'],
  ['dangerous', 'danger'],
  ['natural', 'nature'],
  ['activity', 'active'],
  ['possibility', 'possible'],
  ['responsibility', 'responsible'],
  ['development', 'develop'],
  ['government', 'govern'],
  ['agreement', 'agree'],
  ['kindness', 'kind'],
  ['illness', 'ill'],
  ['organization', 'organize'],
  ['celebration', 'celebrate'],
  ['pollution', 'pollute'],
  ['arrival', 'arrive'],
];

function expectContains(form: string, base: string): void {
  const result = getLemmaCandidates(form);
  expect(result).toContain(base);
  expect(result[0]).not.toBe(form);
  expect(result[result.length - 1]).toBe(form);
  expect(new Set(result).size).toBe(result.length);
}

describe('getLemmaCandidates: regular inflections', () => {
  it.each(REGULAR_FORMS)('%s keeps lemma %s before the original', (form, base) => {
    expectContains(form, base);
  });

  it('places the inflection base first for clean stems', () => {
    const clean: [string, string][] = [
      ['studies', 'study'],
      ['stopped', 'stop'],
      ['running', 'run'],
      ['boxes', 'box'],
      ['bigger', 'big'],
      ['easily', 'easy'],
      ['simply', 'simple'],
      ['quickly', 'quick'],
      ['gently', 'gentle'],
      ['really', 'real'],
    ];
    for (const [form, base] of clean) {
      expect(getLemmaCandidates(form)[0]).toBe(base);
    }
  });
});

describe('getLemmaCandidates: prefix and suffix derivation', () => {
  it.each(DERIVED_WORDS)('%s keeps derived lemma %s before the original', (word, base) => {
    expectContains(word, base);
  });

  it('orders the derived base before the original for common families', () => {
    expect(getLemmaCandidates('happiness')[0]).toBe('happy');
    expect(getLemmaCandidates('movement')[0]).toBe('move');
    expect(getLemmaCandidates('action')[0]).toBe('act');
    expect(getLemmaCandidates('unhappy')[0]).toBe('happy');
    expect(getLemmaCandidates('impossible')[0]).toBe('possible');
    expect(getLemmaCandidates('rewrite')[0]).toBe('write');
  });
});

describe('getLemmaCandidates: normalization and case folding', () => {
  it.each([
    ['APPLE', ['apple']],
    ['  Apple!  ', ['apple']],
    ['Address', ['address']],
  ] as [string, string[]][])('normalizes %s to %j', (raw, expected) => {
    expect(getLemmaCandidates(raw)).toEqual(expected);
  });

  it.each([
    ['Running', ['run', 'running']],
    ['STUDIES', ['study', 'studies']],
    ['Children', ['child', 'children']],
  ] as [string, string[]][])('folds the case of %s before matching', (raw, expected) => {
    expect(getLemmaCandidates(raw)).toEqual(expected);
  });

  it('normalizes a curly apostrophe to an ASCII one', () => {
    expect(getLemmaCandidates('don’t')).toEqual(['do', "don't"]);
    expect(getLemmaCandidates('don’t')[1]).toBe("don't");
  });
});

describe('normalizeWord', () => {
  it.each([
    ['  Apple!  ', 'apple'],
    ['don’t', "don't"],
    ['', ''],
    ['...', ''],
    ["O'Brien", "o'brien"],
  ] as [string, string][])('normalizes %j to %j', (raw, expected) => {
    expect(normalizeWord(raw)).toBe(expected);
  });
});

describe('getLemmaCandidates: empty, punctuation and non-letter input', () => {
  it.each(['', '   ', '...', '123', '---', '😀'])('returns no candidates for %j', (raw) => {
    expect(getLemmaCandidates(raw)).toEqual([]);
  });

  it('never emits empty-string candidates', () => {
    for (const raw of ['', '...', 'teacher', "children's", 'quickly', 'unhappy']) {
      expect(getLemmaCandidates(raw).every((candidate) => candidate.length > 0)).toBe(true);
    }
  });

  it('does not throw on hostile or oversized input', () => {
    const hostile = ['', ' ', '...', '123', "''", '-ing', '...ing', 'a'.repeat(300), '----', '😀'];
    for (const raw of hostile) {
      expect(() => getLemmaCandidates(raw)).not.toThrow();
      expect(Array.isArray(getLemmaCandidates(raw))).toBe(true);
    }
  });
});

describe('getLemmaCandidates: teacher must not be over-reduced', () => {
  it('keeps teacher as the last fallback while offering teach', () => {
    const result = getLemmaCandidates('teacher');
    expect(result).toContain('teach');
    expect(result[result.length - 1]).toBe('teacher');
    expect(result).not.toEqual(['teach']);
  });

  it('reduces plural teachers to teacher before the original', () => {
    expect(getLemmaCandidates('teachers')).toEqual(['teacher', 'teachers']);
  });

  it('returns unique candidates for every probed word', () => {
    const words = [
      'address',
      'news',
      'species',
      'physics',
      'studies',
      'stopped',
      'running',
      'children',
      'better',
      'unhappy',
      'really',
      'something',
      'quickly',
      'teachers',
    ];
    for (const word of words) {
      const result = getLemmaCandidates(word);
      expect(result.length).toBeGreaterThan(0);
      expect(new Set(result).size).toBe(result.length);
    }
  });
});
