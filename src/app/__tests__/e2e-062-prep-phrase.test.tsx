/**
 * E2E 06.2-B3：备课自定义三类数据全链路 + 重挂载持久化回显。
 *
 * 一条真实资料上依次完成：查词浮层加词（contextVocab）→ 短语与结构编辑
 * （keyExpressions / structureNodes）→ 选区收集短语（phrase-collect-button →
 * phrase-save）。随后卸载 App，用同一 IndexedDB 新建 adapter 重挂载并 hydrate，
 * 验证三类数据仍从 Dexie 还原到讲评台与备课回显。
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { Material } from '../../core/schema';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import { paragraphOf, resetE2EState, teardownE2E, wordToken } from './e2e-harness';
import {
  DESTINATION_MATERIAL_ID,
  DESTINATION_MEANING,
  DESTINATION_NOTE,
  DESTINATION_PHONETIC,
  addVocabFromPopover,
  expandExtras,
  openDestinationPrep,
  openPrepMode,
  openPrepTab,
  remountOnSameDb,
  selectPhrase,
} from './e2e-062-harness';

const FIND_OPTS = { timeout: 3000 } as const;
const EXPR_EN = 'become a popular destination';
const EXPR_ZH = '成为热门目的地';
const EXPR_USAGE = 'become a popular destination for visitors';
const PHRASE_EN = 'popular destination';
const PHRASE_ZH = '热门目的地';
const PHRASE_USAGE = 'a popular destination for visitors';
const NODE_LABEL = '引出话题';
const NODE_SUMMARY = '介绍春游目的地';
const NODE_QUOTE = 'popular destination';
const TITLE = '春游目的地（备课自定义）';

let adapter: DexieStorageAdapter | null = null;

async function loadMaterial(db: DexieStorageAdapter): Promise<Material> {
  const saved = await db.getMaterial(DESTINATION_MATERIAL_ID);
  expect(saved).toBeDefined();
  if (saved === undefined) {
    throw new Error('destination material missing from Dexie');
  }
  return saved;
}

beforeEach(() => {
  resetE2EState('/#/library');
});

afterEach(async () => {
  await teardownE2E(adapter);
  adapter = null;
});

describe('E2E 06.2-B3 三类备课数据落库与重挂载回显', () => {
  it('加词 + 短语结构 + 划选短语全部写入 Dexie，卸载重挂载后仍回显', async () => {
    const db = await openDestinationPrep();
    adapter = db;

    // 1) 查词浮层 → 自定义重点词汇。
    await addVocabFromPopover('dp-1', 'destination', {
      meaning: DESTINATION_MEANING,
      phonetic: DESTINATION_PHONETIC,
      pos: 'n.',
      note: DESTINATION_NOTE,
    });
    await waitFor(() => {
      expect(wordToken('dp-1', 'destination')).toHaveAttribute('data-context-vocab', 'true');
    }, FIND_OPTS);

    // 2) 短语与结构：新增一条重难点表达 + 一条语篇结构节点并保存。
    const extrasPanel = openPrepTab('expressions');
    const editor = within(extrasPanel).getByTestId('block-extras-editor');
    fireEvent.click(within(editor).getByTestId('add-key-expression'));
    fireEvent.change(within(editor).getByTestId('key-expression-en-0'), {
      target: { value: EXPR_EN },
    });
    fireEvent.change(within(editor).getByTestId('key-expression-zh-0'), {
      target: { value: EXPR_ZH },
    });
    fireEvent.change(within(editor).getByTestId('key-expression-usage-0'), {
      target: { value: EXPR_USAGE },
    });
    fireEvent.click(within(editor).getByTestId('add-structure-node'));
    fireEvent.change(within(editor).getByTestId('structure-node-label-0'), {
      target: { value: NODE_LABEL },
    });
    fireEvent.change(within(editor).getByTestId('structure-node-summary-0'), {
      target: { value: NODE_SUMMARY },
    });
    fireEvent.change(within(editor).getByTestId('structure-node-quote-0'), {
      target: { value: NODE_QUOTE },
    });
    fireEvent.click(within(editor).getByTestId('save-block-extras'));
    await screen.findByTestId('block-extras-save-feedback', undefined, FIND_OPTS);
    expect(screen.queryByTestId('block-extras-save-error')).toBeNull();

    // 3) 划选原文 2–8 词 → phrase-collect-button → 填中文/用法 → phrase-save。
    const selection = selectPhrase('dp-1', PHRASE_EN);
    try {
      fireEvent.mouseUp(paragraphOf('dp-1'));
      const trigger = await screen.findByTestId('phrase-collect-button', undefined, FIND_OPTS);
      fireEvent.click(trigger);
      await screen.findByTestId('phrase-form', undefined, FIND_OPTS);
      expect(screen.getByTestId('phrase-preview')).toHaveTextContent(PHRASE_EN);

      // 空中文释义被拦截，表单保留。
      fireEvent.click(screen.getByTestId('phrase-save'));
      expect(await screen.findByTestId('phrase-error', undefined, FIND_OPTS)).toHaveTextContent(
        '请填写中文释义',
      );
      expect(screen.getByTestId('phrase-form')).toBeInTheDocument();

      fireEvent.change(screen.getByTestId('phrase-zh-input'), {
        target: { value: PHRASE_ZH },
      });
      fireEvent.change(screen.getByTestId('phrase-usage-input'), {
        target: { value: PHRASE_USAGE },
      });
      fireEvent.click(screen.getByTestId('phrase-save'));
      const toast = await screen.findByTestId('phrase-saved', undefined, FIND_OPTS);
      expect(toast).toHaveTextContent('已保存修改');
      expect(screen.queryByTestId('phrase-form')).toBeNull();
    } finally {
      selection.restore();
    }

    // Dexie 中三类数据齐备。
    const saved = await loadMaterial(db);
    const savedBlock = saved.blocks[0];
    if (savedBlock === undefined) {
      throw new Error('destination block missing after saves');
    }
    expect(saved.contextVocab).toHaveLength(1);
    expect(saved.contextVocab[0]?.word).toBe('destination');
    expect(savedBlock.keyExpressions).toEqual([
      { en: EXPR_EN, zh: EXPR_ZH, usage: EXPR_USAGE },
      { en: PHRASE_EN, zh: PHRASE_ZH, usage: PHRASE_USAGE },
    ]);
    expect(savedBlock.structureNodes).toEqual([
      { label: NODE_LABEL, summary: NODE_SUMMARY, quote: NODE_QUOTE },
    ]);

    // 页面即时回显：extras 栏显示 2 条表达 + 1 条结构。
    expandExtras();
    const bar = screen.getByTestId('block-extras');
    expect(within(bar).getByTestId('extras-toggle-expressions')).toHaveTextContent('重难点表达（2）');
    expect(within(bar).getByTestId('extras-toggle-structure')).toHaveTextContent('语篇结构（1）');
    expect(within(bar).getByTestId('key-expressions')).toHaveTextContent(PHRASE_EN);
    expect(within(bar).getByTestId('key-expressions')).toHaveTextContent(PHRASE_ZH);
    expect(within(bar).getByTestId('structure-nodes')).toHaveTextContent(NODE_LABEL);

    // 卸载 → 同一 IndexedDB 新 adapter → 重挂载深链到讲评台。
    const db2 = await remountOnSameDb(db, DESTINATION_MATERIAL_ID);
    adapter = db2;
    expect(screen.getByTestId('teach-page')).toHaveAttribute(
      'data-material-id',
      DESTINATION_MATERIAL_ID,
    );
    expect(screen.getByTestId('material-title')).toHaveTextContent(TITLE);
    await waitFor(() => {
      expect(wordToken('dp-1', 'destination')).toHaveAttribute('data-context-vocab', 'true');
    }, FIND_OPTS);

    // 讲评台回显：短语/结构栏与高亮均从 Dexie 还原。
    expandExtras();
    const reBar = screen.getByTestId('block-extras');
    expect(within(reBar).getByTestId('extras-toggle-structure')).toHaveTextContent('语篇结构（1）');
    expect(within(reBar).getByTestId('extras-toggle-expressions')).toHaveTextContent(
      '重难点表达（2）',
    );
    expect(within(reBar).getByTestId('structure-nodes')).toHaveTextContent(NODE_LABEL);
    expect(within(reBar).getByTestId('structure-nodes')).toHaveTextContent(NODE_QUOTE);
    expect(within(reBar).getByTestId('key-expressions')).toHaveTextContent(EXPR_EN);
    expect(within(reBar).getByTestId('key-expressions')).toHaveTextContent(PHRASE_EN);
    expect(within(reBar).getByTestId('key-expressions')).toHaveTextContent(PHRASE_ZH);

    // 备课回显：词汇编辑器和短语结构编辑器都带出重挂载后的数据。
    openPrepMode();
    const vocabPanel = openPrepTab('vocab');
    expect(within(vocabPanel).getByTestId('context-word-0')).toHaveValue('destination');
    expect(within(vocabPanel).getByTestId('context-meaning-0')).toHaveValue(DESTINATION_MEANING);
    expect(within(vocabPanel).getByTestId('context-phonetic-0')).toHaveValue(DESTINATION_PHONETIC);
    const reExprPanel = openPrepTab('expressions');
    expect(within(reExprPanel).getByTestId('key-expression-en-0')).toHaveValue(EXPR_EN);
    expect(within(reExprPanel).getByTestId('key-expression-en-1')).toHaveValue(PHRASE_EN);
    expect(within(reExprPanel).getByTestId('key-expression-zh-1')).toHaveValue(PHRASE_ZH);
    expect(within(reExprPanel).getByTestId('structure-node-label-0')).toHaveValue(NODE_LABEL);
    expect(within(reExprPanel).getByTestId('structure-node-quote-0')).toHaveValue(NODE_QUOTE);

    // 新连接读到的仍是同一份数据。
    const persisted = await loadMaterial(db2);
    expect(persisted.contextVocab).toHaveLength(1);
    const persistedBlock = persisted.blocks[0];
    if (persistedBlock === undefined) {
      throw new Error('destination block missing after remount');
    }
    expect(persistedBlock.keyExpressions).toHaveLength(2);
    expect(persistedBlock.structureNodes).toHaveLength(1);
  });
});
