import { describe, expect, it } from 'vitest';
import { getLemmaCandidates } from '../lemmatizer';

/** [form, expected first candidate] for irregular forms. */
const IRREGULAR_FORMS: [string, string][] = [
  ['ran', 'run'],
  ['went', 'go'],
  ['was', 'be'],
  ['were', 'be'],
  ['had', 'have'],
  ['did', 'do'],
  ['done', 'do'],
  ['saw', 'see'],
  ['took', 'take'],
  ['gave', 'give'],
  ['found', 'find'],
  ['made', 'make'],
  ['told', 'tell'],
  ['brought', 'bring'],
  ['taught', 'teach'],
  ['felt', 'feel'],
  ['laid', 'lay'],
  ['lost', 'lose'],
  ['wrote', 'write'],
  ['chose', 'choose'],
  ['began', 'begin'],
  ['grew', 'grow'],
  ['broke', 'break'],
  ['children', 'child'],
  ['mice', 'mouse'],
  ['feet', 'foot'],
  ['teeth', 'tooth'],
  ['geese', 'goose'],
  ['women', 'woman'],
  ['people', 'person'],
  ['better', 'good'],
  ['worse', 'bad'],
  ['least', 'little'],
  ['further', 'far'],
];

/** [form, expected first candidate] for contractions and abbreviations. */
const CLITIC_FORMS: [string, string][] = [
  ["won't", 'will'],
  ["i'm", 'i'],
  ["they're", 'be'],
  ["it's", 'it'],
  ["i've", 'have'],
  ["we'll", 'will'],
  ['sb', 'somebody'],
  ['sth', 'something'],
];

function expectFirst(form: string, base: string): void {
  const result = getLemmaCandidates(form);
  expect(result[0]).toBe(base);
  expect(result).toContain(form);
  expect(result[result.length - 1]).toBe(form);
  expect(new Set(result).size).toBe(result.length);
}

describe('getLemmaCandidates: irregular forms', () => {
  it.each(IRREGULAR_FORMS)('%s resolves to %s first', (form, base) => {
    expectFirst(form, base);
  });
});

describe('getLemmaCandidates: contractions and abbreviations', () => {
  it.each(CLITIC_FORMS)('%s resolves to %s first', (form, base) => {
    expectFirst(form, base);
  });
});

describe('getLemmaCandidates: possessives', () => {
  it.each([
    ["teacher's", ['teacher', "teacher's"]],
    ["teachers'", ['teacher', 'teachers', "teachers'"]],
    ["children's", ['child', 'children', "children's"]],
  ] as [string, string[]][])('strips the possessive from %s', (raw, expected) => {
    expect(getLemmaCandidates(raw)).toEqual(expected);
  });
});

describe('getLemmaCandidates: exception and self-base words', () => {
  it.each([
    'address',
    'news',
    'species',
    'physics',
    'something',
    'morning',
    'during',
    'thing',
    'only',
  ])('keeps %s as its own only candidate', (word) => {
    expect(getLemmaCandidates(word)).toEqual([word]);
  });

  it.each([
    ['e.g.', 'e.g'],
    ['i.e.', 'i.e'],
  ] as [string, string][])('keeps the abbreviation %s as %s', (word, kept) => {
    expect(getLemmaCandidates(word)).toEqual([kept]);
  });

  it('does not invent someth/somethe candidates for something', () => {
    const result = getLemmaCandidates('something');
    expect(result).toEqual(['something']);
    expect(result).not.toContain('someth');
    expect(result).not.toContain('somethe');
  });

  it('reduces grandchildren to grandchild before the original', () => {
    expect(getLemmaCandidates('grandchildren')).toEqual(['grandchild', 'grandchildren']);
  });
});
