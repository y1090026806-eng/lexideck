import { describe, expect, it } from 'vitest';
import type { ContextVocabItem } from '../../../schema/common';
import { lookupWord } from '../lookup';
import { NOT_FOUND_MESSAGE, type CoreDict, type DictEntry, type LookupInput } from '../types';

function entry(word: string, meaning: string, overrides: Partial<DictEntry> = {}): DictEntry {
  return {
    word,
    phonetic: `/${word}/`,
    pos: 'n.',
    meaning,
    collocations: [`${word} collocation`],
    ...overrides,
  };
}

function dictOf(...entries: DictEntry[]): CoreDict {
  const dict: CoreDict = {};
  for (const item of entries) dict[item.word] = item;
  return dict;
}

function vocab(
  word: string,
  contextMeaning: string,
  overrides: Partial<ContextVocabItem> = {},
): ContextVocabItem {
  return { word, lemma: word, contextMeaning, isFamiliarWordNewMeaning: false, ...overrides };
}

describe('lookupWord: core-dict tier', () => {
  it('looks up a bundled 00-required word and reports only dictionary fields', () => {
    const result = lookupWord({ word: 'address' });

    expect(result.found).toBe(true);
    expect(result.source).toBe('core-dict');
    expect(result.word).toBe('address');
    expect(result.surface).toBe('address');
    expect(result.lemma).toBe('address');
    expect(result.dictionaryEntry?.word).toBe('address');
    expect(result.dictionaryMeaning).toBe(result.dictionaryEntry?.meaning);
    expect(result.baseMeaning).toBe(result.dictionaryMeaning);
    expect(result.phonetic).toBe(result.dictionaryEntry?.phonetic);
    expect(result.collocations.length).toBeGreaterThan(0);
    expect(result.isFamiliarWordNewMeaning).toBe(result.dictionaryEntry?.isFamiliarWordNewMeaning);
    expect(result).not.toHaveProperty('contextMeaning');
    expect(result).not.toHaveProperty('contextItem');
    expect(result).not.toHaveProperty('note');
  });

  it.each([
    ['felt', 'feel', false],
    ['studies', 'study', true],
    ['running', 'run', true],
  ] as [string, string, boolean][])(
    'resolves %s to the bundled lemma %s',
    (form, lemma, marked) => {
      const result = lookupWord({ word: form });
      expect(result.found).toBe(true);
      expect(result.source).toBe('core-dict');
      expect(result.word).toBe(form);
      expect(result.lemma).toBe(lemma);
      expect(result.dictionaryEntry?.word).toBe(lemma);
      expect(result.dictionaryMeaning).toBe(result.dictionaryEntry?.meaning);
      expect(result.collocations.length).toBeGreaterThan(0);
      expect(result.isFamiliarWordNewMeaning).toBe(marked);
    },
  );

  it.each([
    ['leaves', 'leaf', false],
    ['found', 'found', true],
    ['founded', 'found', true],
    ['well-known', 'well-known', false],
  ] as [string, string, boolean][])(
    'resolves %s to the bundled lemma %s after the I2 dictionary fix',
    (form, lemma, marked) => {
      const result = lookupWord({ word: form });
      expect(result.found).toBe(true);
      expect(result.source).toBe('core-dict');
      expect(result.lemma).toBe(lemma);
      expect(result.isFamiliarWordNewMeaning).toBe(marked);
      expect(result.dictionaryEntry?.word).toBe(lemma);
    },
  );

  it('reaches the bundled happy entry through the happiness derivation', () => {
    const result = lookupWord({ word: 'happiness' });
    expect(result.found).toBe(true);
    expect(result.source).toBe('core-dict');
    expect(result.lemma).toBe('happy');
    expect(result.dictionaryEntry?.word).toBe('happy');
  });

  it('prefers the exact word over its lemma candidates in an injected dictionary', () => {
    const dict = dictOf(entry('teacher', 'n. 教师'), entry('teach', 'v. 教'));
    const exact = lookupWord({ word: 'teacher', dict });
    expect(exact.found).toBe(true);
    expect(exact.source).toBe('core-dict');
    expect(exact.lemma).toBe('teacher');
    expect(exact.dictionaryEntry?.word).toBe('teacher');
    expect(exact.dictionaryMeaning).toBe('n. 教师');

    const verb = lookupWord({ word: 'teach', dict });
    expect(verb.lemma).toBe('teach');

    const plural = lookupWord({ word: 'teachers', dict });
    expect(plural.lemma).toBe('teacher');
    expect(plural.dictionaryEntry?.word).toBe('teacher');
  });

  it('treats a supplied dict as a full replacement for the bundled one', () => {
    const empty = lookupWord({ word: 'address', dict: {} });
    expect(empty.found).toBe(false);
    expect(empty.source).toBe('none');
    expect(empty.message).toBe(NOT_FOUND_MESSAGE);

    const custom = lookupWord({ word: 'blorpt', dict: dictOf(entry('blorpt', 'n. 虚构词')) });
    expect(custom.found).toBe(true);
    expect(custom.source).toBe('core-dict');
    expect(custom.lemma).toBe('blorpt');
    expect(custom.dictionaryEntry?.word).toBe('blorpt');
  });

  it('skips malformed dictionary entries and reports a miss', () => {
    const malformed: DictEntry = {
      word: 'address',
      phonetic: '/x/',
      pos: 'n.',
      meaning: '   ',
      collocations: [],
    };
    const result = lookupWord({ word: 'address', dict: { address: malformed } });
    expect(result.found).toBe(false);
    expect(result.source).toBe('none');
    expect(result.message).toBe(NOT_FOUND_MESSAGE);
  });

  it('falls through a malformed entry to the next candidate', () => {
    const malformed: DictEntry = {
      word: 'studies',
      phonetic: '/studies/',
      pos: 'n.',
      meaning: '   ',
      collocations: [],
    };
    const dict: CoreDict = { studies: malformed, study: entry('study', 'v. 学习') };
    const result = lookupWord({ word: 'studies', dict });
    expect(result.found).toBe(true);
    expect(result.source).toBe('core-dict');
    expect(result.lemma).toBe('study');
    expect(result.dictionaryEntry?.word).toBe('study');
    expect(result.dictionaryMeaning).toBe('v. 学习');
  });

  it('normalizes the clicked surface for a dictionary match', () => {
    const result = lookupWord({ word: '  Address!  ' });
    expect(result.found).toBe(true);
    expect(result.source).toBe('core-dict');
    expect(result.word).toBe('address');
    expect(result.surface).toBe('Address!');
    expect(result.lemma).toBe('address');
  });

  it('ignores context items with empty word and lemma', () => {
    const result = lookupWord({
      word: 'address',
      contextVocab: [vocab('', '无效条目', { lemma: '' })],
    });
    expect(result.found).toBe(true);
    expect(result.source).toBe('core-dict');
    expect(result.contextMeaning).toBeUndefined();
  });

  it('never mutates its input and returns a copied collocations array', () => {
    const dictEntry = entry('blorpt', 'n. 虚构词', {
      collocations: ['blorpt phrase 1', 'blorpt phrase 2'],
    });
    const dict = dictOf(dictEntry);
    const item = vocab('blorpt', '上下文义');
    const input: LookupInput = { word: '  Blorpt!  ', contextVocab: [item], dict };
    const snapshot = JSON.stringify(input);

    const result = lookupWord(input);
    expect(JSON.stringify(input)).toBe(snapshot);
    expect(result.dictionaryEntry).toBe(dictEntry);
    expect(result.collocations).toEqual(['blorpt phrase 1', 'blorpt phrase 2']);
    expect(result.collocations).not.toBe(dictEntry.collocations);

    result.collocations.push('mutated');
    expect(dictEntry.collocations).toEqual(['blorpt phrase 1', 'blorpt phrase 2']);
    expect(dict['blorpt']).toBe(dictEntry);
  });

  it('never throws on empty, punctuation or oversized input', () => {
    const words = ['', '   ', '...', '123', '\u0000', 'a'.repeat(2000)];
    for (const word of words) {
      expect(() => lookupWord({ word })).not.toThrow();
      expect(() => lookupWord({ word, contextVocab: [], dict: {} })).not.toThrow();
    }
  });
});

describe('lookupWord: honest fallback tier', () => {
  it('returns the exact not-found shape for an unknown word', () => {
    const result = lookupWord({ word: 'xyzzy', contextVocab: [vocab('address', '处理')] });
    expect(result).toEqual({
      found: false,
      source: 'none',
      word: 'xyzzy',
      surface: 'xyzzy',
      lemma: 'xyzzy',
      isFamiliarWordNewMeaning: false,
      collocations: [],
      message: NOT_FOUND_MESSAGE,
    });
    expect(NOT_FOUND_MESSAGE).toBe('暂未收录，可结合上下文理解');
  });

  it('returns the not-found shape for punctuation-only input', () => {
    const result = lookupWord({ word: '...', dict: {} });
    expect(result).toEqual({
      found: false,
      source: 'none',
      word: '',
      surface: '...',
      lemma: '',
      isFamiliarWordNewMeaning: false,
      collocations: [],
      message: NOT_FOUND_MESSAGE,
    });
  });

  it('returns the not-found shape for whitespace-only input', () => {
    const result = lookupWord({ word: '   ' });
    expect(result).toEqual({
      found: false,
      source: 'none',
      word: '',
      surface: '',
      lemma: '',
      isFamiliarWordNewMeaning: false,
      collocations: [],
      message: NOT_FOUND_MESSAGE,
    });
  });
});
