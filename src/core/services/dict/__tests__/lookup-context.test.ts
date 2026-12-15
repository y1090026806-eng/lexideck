import { describe, expect, it } from 'vitest';
import type { ContextVocabItem } from '../../../schema/common';
import { lookupWord } from '../lookup';
import type { CoreDict, DictEntry } from '../types';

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

describe('lookupWord: contextVocab tier', () => {
  it('merges context fields with the matching dictionary entry', () => {
    const item = vocab('address', '处理；解决', {
      phonetic: '/əˈdres/',
      pos: 'v.',
      baseMeaning: '地址；演说',
      isFamiliarWordNewMeaning: true,
      note: 'address the problem',
    });
    const result = lookupWord({ word: 'Address!', contextVocab: [item] });

    expect(result.found).toBe(true);
    expect(result.source).toBe('contextVocab');
    expect(result.word).toBe('address');
    expect(result.surface).toBe('Address!');
    expect(result.lemma).toBe('address');
    expect(result.contextMeaning).toBe('处理；解决');
    expect(result.baseMeaning).toBe('地址；演说');
    expect(result.note).toBe('address the problem');
    expect(result.phonetic).toBe('/əˈdres/');
    expect(result.pos).toBe('v.');
    expect(result.isFamiliarWordNewMeaning).toBe(true);
    expect(result.contextItem).toBe(item);
    expect(result.dictionaryEntry?.word).toBe('address');
    expect(result.dictionaryMeaning).toBe(result.dictionaryEntry?.meaning);
    expect(result.collocations.length).toBeGreaterThan(0);
  });

  it('matches a context item by lemma for an inflected surface form', () => {
    const item = vocab('appreciate', '感激');
    const result = lookupWord({ word: 'appreciated', contextVocab: [item] });

    expect(result.source).toBe('contextVocab');
    expect(result.word).toBe('appreciated');
    expect(result.lemma).toBe('appreciate');
    expect(result.contextMeaning).toBe('感激');
    expect(result.contextItem).toBe(item);
    expect(result.dictionaryEntry?.word).toBe('appreciate');
    expect(result.collocations.length).toBeGreaterThan(0);
  });

  it('promotes the context-matched candidate for dictionary matching', () => {
    const item = vocab('address', '处理');
    const result = lookupWord({ word: 'addresses', contextVocab: [item] });

    expect(result.source).toBe('contextVocab');
    expect(result.word).toBe('addresses');
    expect(result.lemma).toBe('address');
    expect(result.contextMeaning).toBe('处理');
    expect(result.dictionaryEntry?.word).toBe('address');
    expect(result.dictionaryMeaning).toBeDefined();
    expect(result.collocations.length).toBeGreaterThan(0);
  });

  it('prefers the exact-form context item over a lemma context item', () => {
    const items = [vocab('study', 'study-context'), vocab('studies', 'studies-context')];
    expect(lookupWord({ word: 'studies', contextVocab: items }).contextMeaning).toBe(
      'studies-context',
    );
  });

  it('uses the first matching context item when duplicates exist', () => {
    const items = [vocab('address', 'first'), vocab('address', 'second')];
    expect(lookupWord({ word: 'address', contextVocab: items }).contextMeaning).toBe('first');
  });

  it('returns only context fields when no dictionary entry matches', () => {
    const item = vocab('blorpt', '虚构词上下文义');
    const result = lookupWord({ word: 'blorpt', contextVocab: [item], dict: {} });

    expect(result).toEqual({
      found: true,
      source: 'contextVocab',
      word: 'blorpt',
      surface: 'blorpt',
      lemma: 'blorpt',
      isFamiliarWordNewMeaning: false,
      collocations: [],
      contextMeaning: '虚构词上下文义',
      contextItem: item,
    });
  });

  it('keeps item-only baseMeaning, phonetic, pos and note without dictionary fields', () => {
    const item = vocab('address', '处理', {
      phonetic: '/ctx/',
      pos: 'v.',
      baseMeaning: '地址',
      isFamiliarWordNewMeaning: true,
      note: 'ctx note',
    });
    const result = lookupWord({ word: 'address', contextVocab: [item], dict: {} });

    expect(result.found).toBe(true);
    expect(result.source).toBe('contextVocab');
    expect(result.baseMeaning).toBe('地址');
    expect(result.phonetic).toBe('/ctx/');
    expect(result.pos).toBe('v.');
    expect(result.note).toBe('ctx note');
    expect(result.isFamiliarWordNewMeaning).toBe(true);
    expect(result.dictionaryMeaning).toBeUndefined();
    expect(result.dictionaryEntry).toBeUndefined();
    expect(result.collocations).toEqual([]);
  });

  it('lets a false context flag override a marked dictionary entry', () => {
    const item = vocab('address', '处理');
    const result = lookupWord({ word: 'address', contextVocab: [item] });

    expect(result.dictionaryEntry?.isFamiliarWordNewMeaning).toBe(true);
    expect(result.isFamiliarWordNewMeaning).toBe(false);
  });

  it('falls back to a marked dictionary entry when the context item omits the flag', () => {
    const rawItem = { word: 'address', lemma: 'address', contextMeaning: '处理' };
    const result = lookupWord({
      word: 'address',
      contextVocab: [rawItem as ContextVocabItem],
    });

    expect(result.source).toBe('contextVocab');
    expect(result.contextMeaning).toBe('处理');
    expect(result.dictionaryEntry?.word).toBe('address');
    expect(result.dictionaryEntry?.isFamiliarWordNewMeaning).toBe(true);
    expect(result.isFamiliarWordNewMeaning).toBe(true);
  });

  it('takes a true context flag even when the dictionary entry is unmarked', () => {
    const item = vocab('felt', '感觉', { lemma: 'feel', isFamiliarWordNewMeaning: true });
    const result = lookupWord({ word: 'felt', contextVocab: [item] });

    expect(result.source).toBe('contextVocab');
    expect(result.dictionaryEntry?.word).toBe('feel');
    expect(result.dictionaryEntry?.isFamiliarWordNewMeaning).toBe(false);
    expect(result.isFamiliarWordNewMeaning).toBe(true);
  });

  it('falls back to the dictionary meaning for baseMeaning when the item omits it', () => {
    const item = vocab('address', '处理');
    const dict = dictOf(entry('address', 'n. 地址'));
    const result = lookupWord({ word: 'address', contextVocab: [item], dict });

    expect(result.baseMeaning).toBe('n. 地址');
    expect(result.dictionaryMeaning).toBe('n. 地址');
    expect(result.dictionaryEntry?.word).toBe('address');
    expect(result.contextMeaning).toBe('处理');
  });

  it('prefers item phonetic/pos and falls back to the dictionary ones', () => {
    const dict = dictOf(entry('address', 'n. 地址', { phonetic: '/dict/', pos: 'n.' }));
    const withItemValues = lookupWord({
      word: 'address',
      contextVocab: [vocab('address', '处理', { phonetic: '/ctx/', pos: 'v.' })],
      dict,
    });
    expect(withItemValues.phonetic).toBe('/ctx/');
    expect(withItemValues.pos).toBe('v.');

    const fallback = lookupWord({ word: 'address', contextVocab: [vocab('address', '处理')], dict });
    expect(fallback.phonetic).toBe('/dict/');
    expect(fallback.pos).toBe('n.');
  });

  it('falls back to the surface word when a context item has an empty lemma', () => {
    const item = vocab('studies', '学习', { lemma: '' });
    const result = lookupWord({ word: 'studies', contextVocab: [item] });

    expect(result.source).toBe('contextVocab');
    expect(result.lemma).toBe('studies');
    expect(result.contextMeaning).toBe('学习');
    expect(result.dictionaryEntry?.word).toBe('study');
  });
});
