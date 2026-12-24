import { describe, expect, it } from 'vitest';
import curriculumDictJson from '../curriculum-dict.json';
import { DEFAULT_DICT } from '../default-dict';
import { lookupWord } from '../lookup';
import { NOT_FOUND_MESSAGE } from '../types';

describe('DEFAULT_DICT curriculum standard integration', () => {
  it('merges 3300+ entries covering all three curriculum tiers plus reference table', () => {
    const entries = Object.values(DEFAULT_DICT);
    expect(entries.length).toBeGreaterThanOrEqual(3300);
    const levels = new Set(entries.map((item) => item.curriculumLevel).filter(Boolean));
    expect(levels.has('basic')).toBe(true);
    expect(levels.has('compulsory')).toBe(true);
    expect(levels.has('selective')).toBe(true);
    expect(levels.has('reference')).toBe(true);
  });

  it('returns honest curriculum-only entries across basic, compulsory, and selective tiers', () => {
    const cases = [
      { word: 'anticipate', level: 'selective', meaning: '预料', pos: 'vt.' },
      { word: 'adorable', level: 'selective', meaning: '可爱的', pos: 'adj.' },
      { word: 'anniversary', level: 'compulsory', meaning: '周年纪念', pos: '' },
      { word: 'badminton', level: 'basic', meaning: '羽毛球', pos: 'n.' },
    ] as const;

    for (const tc of cases) {
      const result = lookupWord({ word: tc.word });
      expect(result.found).toBe(true);
      expect(result.source).toBe('core-dict');
      expect(result.curriculumLevel).toBe(tc.level);
      expect(result.dictionaryMeaning).toContain(tc.meaning);
      expect(result.pos).toBe(tc.pos);
      expect(result.phonetic).toBe('');
      expect(result.collocations).toEqual([]);
      expect(result.curriculumSource).toBeTruthy();
    }
  });

  it('keeps multi-POS ECDICT meanings intact without stripping a leading POS', () => {
    const result = lookupWord({ word: 'alert' });
    expect(result.found).toBe(true);
    expect(result.pos).toBe('');
    expect(result.dictionaryMeaning).toContain('警觉的');
    expect(result.dictionaryMeaning).toContain('警报');
  });

  it('splits slash pairs into separate headwords', () => {
    expect(lookupWord({ word: 'actor' }).dictionaryMeaning).toContain('演员');
    expect(lookupWord({ word: 'actress' }).dictionaryMeaning).toContain('女演员');
    expect(lookupWord({ word: 'bride' }).dictionaryMeaning).toContain('新娘');
    expect(lookupWord({ word: 'bridegroom' }).dictionaryMeaning).toContain('新郎');
    expect(lookupWord({ word: 'a' }).found).toBe(true);
    expect(lookupWord({ word: 'an' }).found).toBe(true);
  });

  it('resolves spelling variants, parenthetical aliases, and ASCII accent fallbacks', () => {
    const pairs: Array<[string, string]> = [
      ['analyse', 'analyze'],
      ['gym', 'gymnasium'],
      ['café', 'cafe'],
    ];
    for (const [a, b] of pairs) {
      const ra = lookupWord({ word: a });
      const rb = lookupWord({ word: b });
      expect(ra.found).toBe(true);
      expect(rb.found).toBe(true);
      expect(rb.dictionaryMeaning).toBe(ra.dictionaryMeaning);
    }
    const dad = lookupWord({ word: 'dad' });
    const father = lookupWord({ word: 'father' });
    expect(dad.found).toBe(true);
    expect(dad.dictionaryMeaning).toContain('父亲');
    expect(father.found).toBe(true);
    expect(father.curriculumLevel).toBe('basic');
    expect(father.dictionaryMeaning).toContain('父亲');

    const colour = lookupWord({ word: 'colour' });
    const color = lookupWord({ word: 'color' });
    expect(colour.found).toBe(true);
    expect(colour.dictionaryMeaning).toContain('颜色');
    expect(color.found).toBe(true);
    expect(color.curriculumLevel).toBe('basic');
    expect(color.dictionaryMeaning).toContain('颜色');

    expect(lookupWord({ word: 'percent' }).found).toBe(true);
    expect(lookupWord({ word: 'turkiye' }).dictionaryMeaning).toContain('土耳其');
  });

  it('prevents alias clobbering and merges case-duplicate / cross-section entries', () => {
    const app = lookupWord({ word: 'app' });
    const application = lookupWord({ word: 'application' });
    expect(app.dictionaryMeaning).toContain('应用程序');
    expect(application.dictionaryMeaning).toContain('申请');
    expect(application.dictionaryMeaning).not.toContain('应用程序');

    const china = lookupWord({ word: 'china' });
    expect(china.dictionaryMeaning).toContain('中国');
    expect(china.dictionaryMeaning).toContain('瓷');

    const rawMiss = (curriculumDictJson.entries as Record<string, (string | number)[]>).miss;
    expect(String(rawMiss?.[0] ?? '')).toContain('Miss');
    expect(String(rawMiss?.[0] ?? '')).toContain('错过');
    const miss = lookupWord({ word: 'miss' });
    expect(miss.curriculumLevel).toBe('basic');
    expect(miss.dictionaryMeaning).toContain('错过');
    expect(miss.dictionaryMeaning).toContain('小姐');

    const polish = lookupWord({ word: 'polish' });
    expect(polish.dictionaryMeaning).toContain('润色');
    expect(polish.dictionaryMeaning).toContain('波兰');

    const march = lookupWord({ word: 'march' });
    expect(march.dictionaryMeaning).toContain('三月');

    const rawMay = (curriculumDictJson.entries as Record<string, (string | number)[]>).may;
    expect(String(rawMay?.[0] ?? '')).toContain('五月');
    const may = lookupWord({ word: 'may' });
    expect(may.curriculumLevel).toBe('basic');
    expect(may.dictionaryMeaning).toContain('可能');
  });

  it('includes Section 4 countries/nationalities and Section 5 basic classified words', () => {
    expect(lookupWord({ word: 'australia' }).dictionaryMeaning).toContain('澳大利亚');
    expect(lookupWord({ word: 'australia' }).curriculumLevel).toBe('reference');
    expect(lookupWord({ word: 'japanese' }).dictionaryMeaning).toContain('日本');
    const korean = lookupWord({ word: 'korean' });
    expect(korean.dictionaryMeaning).toContain('朝鲜');
    expect(korean.dictionaryMeaning).toContain('韩国');
    expect(lookupWord({ word: 'uk' }).dictionaryMeaning).toContain('英国');
    expect(lookupWord({ word: 'usa' }).dictionaryMeaning).toContain('美国');

    expect(lookupWord({ word: 'january' }).dictionaryMeaning).toContain('一月');
    expect(lookupWord({ word: 'wednesday' }).dictionaryMeaning).toContain('星期三');
    expect(lookupWord({ word: 'forty' }).dictionaryMeaning).toContain('四十');
    expect(lookupWord({ word: 'twelfth' }).dictionaryMeaning).toContain('第十二');
  });

  it('preserves core-dict curated fields on overlapping words and omits curriculumSource', () => {
    const result = lookupWord({ word: 'address' });
    expect(result.found).toBe(true);
    expect(result.source).toBe('core-dict');
    expect(result.phonetic).toMatch(/^\/.+\/$/);
    expect(result.collocations.length).toBeGreaterThan(0);
    expect(result.isFamiliarWordNewMeaning).toBe(true);
    expect(result.curriculumLevel).toBe('basic');
    expect(result.curriculumSource).toBeUndefined();
    expect(result).not.toHaveProperty('curriculumSource');
  });

  it('resolves inflected forms of curriculum-only words via the lemmatizer', () => {
    const pairs: Array<[string, string]> = [
      ['accompanied', 'accompany'],
      ['anticipating', 'anticipate'],
      ['abandoned', 'abandon'],
      ['australians', 'australian'],
    ];
    for (const [surface, lemma] of pairs) {
      const result = lookupWord({ word: surface });
      expect(result.found).toBe(true);
      expect(result.lemma).toBe(lemma);
      expect(result.dictionaryEntry?.word).toBe(lemma);
    }
  });

  it('treats an explicit empty dict as a full replacement of DEFAULT_DICT', () => {
    const result = lookupWord({ word: 'anticipate', dict: {} });
    expect(result.found).toBe(false);
    expect(result.source).toBe('none');
    expect(result.message).toBe(NOT_FOUND_MESSAGE);
    expect(result).not.toHaveProperty('curriculumLevel');
    expect(result).not.toHaveProperty('curriculumSource');
  });
});
