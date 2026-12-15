/**
 * E2E 06.2-B1：备课态查词浮层 → 自定义重点词汇 → Dexie / 高亮 / 备课回显。
 *
 * 真实 App + 真实 Dexie：把 `destination` 加入 `material.contextVocab`，
 * 验证表单校验、持久化字段、`data-context-vocab` 高亮开关与 `prep-tab-vocab` 回显。
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { Material } from '../../core/schema';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import { useAppStore } from '../useAppStore';
import {
  resetE2EState,
  teardownE2E,
  wordToken,
} from './e2e-harness';
import {
  DESTINATION_MEANING,
  DESTINATION_MATERIAL_ID,
  DESTINATION_NOTE,
  DESTINATION_PHONETIC,
  openDestinationPrep,
  openPrepTab,
} from './e2e-062-harness';

const FIND_OPTS = { timeout: 3000 } as const;
const WORD = 'destination';

let adapter: DexieStorageAdapter | null = null;

async function loadMaterial(db: DexieStorageAdapter): Promise<Material> {
  const saved = await db.getMaterial(DESTINATION_MATERIAL_ID);
  expect(saved).toBeDefined();
  if (saved === undefined) {
    throw new Error('destination material missing from Dexie');
  }
  return saved;
}

function token(): HTMLElement {
  return wordToken('dp-1', WORD);
}

beforeEach(() => {
  resetE2EState('/#/library');
});

afterEach(async () => {
  await teardownE2E(adapter);
  adapter = null;
});

describe('E2E 06.2-B1 查词浮层添加重点词汇', () => {
  it('校验语境义后保存，落库 material.contextVocab，并驱动高亮与备课回显', async () => {
    const db = await openDestinationPrep();
    adapter = db;

    // 未备词前：无高亮标记，Dexie 中 contextVocab 为空。
    expect(token().getAttribute('data-context-vocab')).toBeNull();
    expect((await loadMaterial(db)).contextVocab).toEqual([]);

    fireEvent.click(token());
    await screen.findByTestId('word-engine-popover', undefined, FIND_OPTS);
    fireEvent.click(screen.getByTestId('popover-add-vocab'));
    const form = await screen.findByTestId('popover-vocab-form', undefined, FIND_OPTS);

    // 表单默认值来自当前词形。
    expect(within(form).getByTestId('popover-vocab-word')).toHaveValue(WORD);
    expect(within(form).getByTestId('popover-vocab-lemma')).toHaveValue(WORD);
    expect(within(form).getByTestId('popover-vocab-familiar')).not.toBeChecked();

    // 空语境义被拦截：中文错误提示、浮层不关闭、数据库不落脏数据。
    fireEvent.click(within(form).getByTestId('popover-save-vocab'));
    const error = await screen.findByTestId('popover-vocab-error', undefined, FIND_OPTS);
    expect(error).toHaveTextContent('请填写本文语境义');
    expect(screen.getByTestId('popover-vocab-form')).toBeInTheDocument();
    expect((await loadMaterial(db)).contextVocab).toEqual([]);

    // 填全字段后保存。
    fireEvent.change(within(form).getByTestId('popover-vocab-context-meaning'), {
      target: { value: DESTINATION_MEANING },
    });
    fireEvent.change(within(form).getByTestId('popover-vocab-phonetic'), {
      target: { value: DESTINATION_PHONETIC },
    });
    fireEvent.change(within(form).getByTestId('popover-vocab-pos'), {
      target: { value: 'n.' },
    });
    fireEvent.change(within(form).getByTestId('popover-vocab-note'), {
      target: { value: DESTINATION_NOTE },
    });
    fireEvent.click(within(form).getByTestId('popover-save-vocab'));

    await waitFor(() => {
      expect(screen.queryByTestId('word-engine-popover')).toBeNull();
    }, FIND_OPTS);

    // 高亮标记出现：data-context-vocab="true"，非熟词新义时不带 data-familiar。
    await waitFor(() => {
      expect(token()).toHaveAttribute('data-context-vocab', 'true');
    }, FIND_OPTS);
    expect(token().getAttribute('data-familiar')).toBeNull();

    // Dexie 落库字段完整。
    const saved = await loadMaterial(db);
    expect(saved.contextVocab).toHaveLength(1);
    const item = saved.contextVocab[0];
    expect(item).toMatchObject({
      word: WORD,
      lemma: WORD,
      contextMeaning: DESTINATION_MEANING,
      phonetic: DESTINATION_PHONETIC,
      pos: 'n.',
      note: DESTINATION_NOTE,
      isFamiliarWordNewMeaning: false,
    });

    // 重点标记开关：关闭 → 标记消失；恢复 → 标记回来。
    const marksToggle = screen.getByTestId('vocab-marks-toggle');
    expect(marksToggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(marksToggle);
    expect(marksToggle).toHaveAttribute('aria-pressed', 'false');
    expect(useAppStore.getState().showContextVocabMarks).toBe(false);
    await waitFor(() => {
      expect(token().getAttribute('data-context-vocab')).toBeNull();
    }, FIND_OPTS);
    fireEvent.click(marksToggle);
    expect(marksToggle).toHaveAttribute('aria-pressed', 'true');
    expect(useAppStore.getState().showContextVocabMarks).toBe(true);
    await waitFor(() => {
      expect(token()).toHaveAttribute('data-context-vocab', 'true');
    }, FIND_OPTS);

    // 切到「重点词汇」标签，编辑器回显刚保存的词条。
    const vocabPanel = openPrepTab('vocab');
    const row = within(vocabPanel).getByTestId('context-vocab-0');
    expect(within(row).getByTestId('context-word-0')).toHaveValue(WORD);
    expect(within(row).getByTestId('context-lemma-0')).toHaveValue(WORD);
    expect(within(row).getByTestId('context-phonetic-0')).toHaveValue(DESTINATION_PHONETIC);
    expect(within(row).getByTestId('context-pos-0')).toHaveValue('n.');
    expect(within(row).getByTestId('context-meaning-0')).toHaveValue(DESTINATION_MEANING);
    expect(within(row).getByTestId('context-note-0')).toHaveValue(DESTINATION_NOTE);
    expect(within(row).getByTestId('context-familiar-0')).not.toBeChecked();
  });
});
