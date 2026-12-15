/**
 * Pure unit tests for the prep-mode draft models and list helpers:
 * `vocab-draft.ts`, `extras-draft.ts` and `list-ops.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { ContextVocabItem } from '../../core/schema';
import {
  applyVocabWord,
  emptyVocabDraft,
  serializeVocabDrafts,
  toContextVocabItem,
  toVocabDrafts,
  validateVocabDrafts,
  withVocabField,
  type VocabDraft,
} from '../teach/prep/vocab-draft';
import {
  emptyExtrasDraft,
  emptyExprDraft,
  emptyStructureDraft,
  serializeExtrasDraft,
  toBlockExtras,
  toExtrasDraft,
  validateExtras,
  withExprField,
  withExtras,
  withStructureField,
  type BlockExtras,
  type ExtrasDraft,
} from '../teach/prep/extras-draft';
import { moveBy } from '../teach/prep/list-ops';
import { TEACH_MATERIAL_A } from '../teach/__tests__/teach-fixtures';

const VOCAB: ContextVocabItem[] = [
  {
    word: 'confident',
    lemma: 'confident',
    phonetic: '/ˈkɒnfɪdənt/',
    pos: 'adj.',
    contextMeaning: '自信的',
    note: '易与 confidence 混淆',
    isFamiliarWordNewMeaning: false,
    baseMeaning: '自信的',
  },
  { word: 'rely', lemma: 'rely', contextMeaning: '依赖', isFamiliarWordNewMeaning: true },
];

const EXTRAS: BlockExtras = {
  keyExpressions: [
    { en: 'be confident about', zh: '对……有信心', usage: 'be confident about sth.' },
    { en: 'rely on', zh: '依靠' },
  ],
  structureNodes: [
    { label: '引入', summary: '提出话题', quote: 'Many students feel nervous.' },
    { label: '例证', summary: '举例说明' },
  ],
};

describe('vocab-draft', () => {
  it('toVocabDrafts 回填所有字段，可选字段缺失时用空串，baseMeaning 仅原值存在时保留', () => {
    const drafts = toVocabDrafts(VOCAB);
    expect(drafts).toEqual([
      {
        word: 'confident',
        lemma: 'confident',
        phonetic: '/ˈkɒnfɪdənt/',
        pos: 'adj.',
        contextMeaning: '自信的',
        note: '易与 confidence 混淆',
        isFamiliarWordNewMeaning: false,
        baseMeaning: '自信的',
      },
      {
        word: 'rely',
        lemma: 'rely',
        phonetic: '',
        pos: '',
        contextMeaning: '依赖',
        note: '',
        isFamiliarWordNewMeaning: true,
      },
    ]);
    expect('baseMeaning' in drafts[1]!).toBe(false);
    expect(emptyVocabDraft()).toEqual({
      word: '',
      lemma: '',
      phonetic: '',
      pos: '',
      contextMeaning: '',
      note: '',
      isFamiliarWordNewMeaning: false,
    });
  });

  it('toContextVocabItem 裁剪空白、lemma 缺省取小写单词、空可选字段省略、保留 baseMeaning', () => {
    const item = toContextVocabItem({
      ...emptyVocabDraft(),
      word: '  Approach  ',
      lemma: '   ',
      phonetic: '  /əˈprəʊtʃ/  ',
      pos: '  n.  ',
      contextMeaning: '  方法；途径  ',
      note: '  ',
      isFamiliarWordNewMeaning: true,
      baseMeaning: '接近',
    });
    expect(item).toEqual({
      word: 'Approach',
      lemma: 'approach',
      phonetic: '/əˈprəʊtʃ/',
      pos: 'n.',
      contextMeaning: '方法；途径',
      isFamiliarWordNewMeaning: true,
      baseMeaning: '接近',
    });
    expect('note' in item).toBe(false);

    const explicit = toContextVocabItem({
      ...emptyVocabDraft(),
      word: 'felt',
      lemma: 'feel',
      contextMeaning: '感到',
    });
    expect(explicit.lemma).toBe('feel');
    expect(explicit).toEqual({
      word: 'felt',
      lemma: 'feel',
      contextMeaning: '感到',
      isFamiliarWordNewMeaning: false,
    });
  });

  it('validateVocabDrafts 仅要求 word 与 contextMeaning，纯空白视为空', () => {
    expect(validateVocabDrafts(toVocabDrafts(VOCAB))).toEqual([]);
    const issues = validateVocabDrafts([
      { ...emptyVocabDraft(), word: '   ', contextMeaning: '很努力' },
      { ...emptyVocabDraft(), word: 'focus', contextMeaning: '  ' },
      { ...emptyVocabDraft(), word: '  ', contextMeaning: '  ' },
    ]);
    expect(issues).toEqual([
      '第 1 个词条的单词不能为空',
      '第 2 个词条的语境义不能为空',
      '第 3 个词条的单词不能为空',
      '第 3 个词条的语境义不能为空',
    ]);
  });

  it('applyVocabWord 自动跟随小写 lemma，显式 lemma 不被覆盖', () => {
    const base: VocabDraft = { ...emptyVocabDraft(), word: 'Reliable', lemma: 'reliable' };
    expect(applyVocabWord(base, 'Approach').lemma).toBe('approach');
    expect(applyVocabWord({ ...base, lemma: '' }, 'Approach').lemma).toBe('approach');
    const explicit = applyVocabWord(
      { ...emptyVocabDraft(), word: 'felt', lemma: 'feel', contextMeaning: '感到' },
      'felt',
    );
    expect(explicit.lemma).toBe('feel');
    // 其余字段原样保留，且不修改入参。
    expect(applyVocabWord(base, 'x').word).toBe('x');
    expect(base.word).toBe('Reliable');
  });

  it('withVocabField 只改目标字段；serializeVocabDrafts 能感知任意字段变化', () => {
    const draft = toVocabDrafts(VOCAB)[0]!;
    const next = withVocabField(draft, 'note', '新备注');
    expect(next.note).toBe('新备注');
    expect(next.word).toBe('confident');
    expect(draft.note).toBe('易与 confidence 混淆');
    expect(serializeVocabDrafts([next])).not.toBe(serializeVocabDrafts([draft]));
    expect(serializeVocabDrafts([draft])).toBe(serializeVocabDrafts([{ ...draft }]));
  });
});

describe('extras-draft', () => {
  it('toExtrasDraft 默认空串；toBlockExtras 裁剪并省略空 optional 文本', () => {
    expect(emptyExtrasDraft()).toEqual({ keyExpressions: [], structureNodes: [] });
    expect(emptyExprDraft()).toEqual({ en: '', zh: '', usage: '' });
    expect(emptyStructureDraft()).toEqual({ label: '', summary: '', quote: '' });

    const draft = toExtrasDraft(EXTRAS);
    expect(draft.keyExpressions[1]).toEqual({ en: 'rely on', zh: '依靠', usage: '' });
    expect(draft.structureNodes[1]).toEqual({ label: '例证', summary: '举例说明', quote: '' });

    const payload = toBlockExtras({
      keyExpressions: [
        { en: '  be confident about  ', zh: ' 对……有信心 ', usage: '  be confident about sth.  ' },
        { en: ' rely on ', zh: ' 依靠 ', usage: '   ' },
      ],
      structureNodes: [
        { label: ' 引入 ', summary: ' 提出话题 ', quote: '  Many students feel nervous.  ' },
        { label: ' 例证 ', summary: ' 举例说明 ', quote: '  ' },
      ],
    });
    expect(payload).toEqual({
      keyExpressions: [
        { en: 'be confident about', zh: '对……有信心', usage: 'be confident about sth.' },
        { en: 'rely on', zh: '依靠' },
      ],
      structureNodes: [
        { label: '引入', summary: '提出话题', quote: 'Many students feel nervous.' },
        { label: '例证', summary: '举例说明' },
      ],
    });
    expect('usage' in payload.keyExpressions[1]!).toBe(false);
    expect('quote' in payload.structureNodes[1]!).toBe(false);
  });

  it('validateExtras 拦截空英文/中文/标签/概述', () => {
    expect(validateExtras(toExtrasDraft(EXTRAS))).toEqual([]);
    const issues = validateExtras({
      keyExpressions: [
        { en: ' ', zh: ' 有 ', usage: '' },
        { en: ' 有 ', zh: ' ', usage: '' },
      ],
      structureNodes: [
        { label: ' ', summary: ' 有 ', quote: '' },
        { label: ' 有 ', summary: '  ', quote: '' },
      ],
    });
    expect(issues).toEqual([
      '第 1 条重点短语的英文不能为空',
      '第 2 条重点短语的中文不能为空',
      '第 1 个语篇结构的标签不能为空',
      '第 2 个语篇结构的概述不能为空',
    ]);
  });

  it('withExtras 只覆盖两个列表，题块其余字段保持不变；with*Field 不修改入参', () => {
    const block = TEACH_MATERIAL_A.blocks[0];
    if (block === undefined) throw new Error('fixture block missing');
    const payload = toBlockExtras(toExtrasDraft(EXTRAS));
    const next = withExtras(block, payload);
    expect(next.keyExpressions).toEqual(EXTRAS.keyExpressions);
    expect(next.structureNodes).toEqual(EXTRAS.structureNodes);
    expect(next.id).toBe(block.id);
    expect(next.title).toBe(block.title);
    expect(next.type).toBe(block.type);
    expect(next).not.toBe(block);
    expect(block.keyExpressions).not.toEqual(EXTRAS.keyExpressions);

    const expr = toExtrasDraft(EXTRAS).keyExpressions[0]!;
    expect(withExprField(expr, 'en', 'x').en).toBe('x');
    expect(withExprField(expr, 'zh', 'y').zh).toBe('y');
    expect(withExprField(expr, 'usage', 'z').usage).toBe('z');
    expect(expr.en).toBe('be confident about');

    const node = toExtrasDraft(EXTRAS).structureNodes[0]!;
    expect(withStructureField(node, 'label', 'a').label).toBe('a');
    expect(withStructureField(node, 'summary', 'b').summary).toBe('b');
    expect(withStructureField(node, 'quote', 'c').quote).toBe('c');
    expect(node.label).toBe('引入');
  });

  it('serializeExtrasDraft 能感知任意字段变化', () => {
    const base: ExtrasDraft = toExtrasDraft(EXTRAS);
    const changed = withExprField(base.keyExpressions[0]!, 'usage', 'changed');
    expect(serializeExtrasDraft({ ...base, keyExpressions: [changed, base.keyExpressions[1]!] })).not.toBe(
      serializeExtrasDraft(base),
    );
    expect(serializeExtrasDraft(toExtrasDraft(EXTRAS))).toBe(serializeExtrasDraft(base));
  });
});

describe('list-ops', () => {
  it('moveBy 上移/下移交换相邻项，越界与非法索引返回副本且不修改原数组', () => {
    const items = ['a', 'b', 'c'];
    expect(moveBy(items, 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveBy(items, 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moveBy(items, 0, -1)).toEqual(['a', 'b', 'c']);
    expect(moveBy(items, 2, 1)).toEqual(['a', 'b', 'c']);
    expect(moveBy(items, 5, 1)).toEqual(['a', 'b', 'c']);
    expect(moveBy([], 0, 1)).toEqual([]);
    expect(items).toEqual(['a', 'b', 'c']);
    expect(moveBy(items, 0, -1)).not.toBe(items);
  });
});
