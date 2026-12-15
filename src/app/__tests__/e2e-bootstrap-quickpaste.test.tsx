/**
 * E2E 场景 1 + 2：真实 Dexie 冷启动播种；极速贴文轨从资料库入口建资料并进入讲评台，
 * 再点词查义把 WORD_LOOKUP 真实写入存储。
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { CURRENT_SCHEMA_VERSION } from '../../core/schema';
import {
  SEED_CLASS_ID,
  SEED_MARKER_KEY,
  SEED_MATERIAL_ID,
  seedInitialData,
} from '../../core/storage/seed';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import { useAppStore } from '../useAppStore';
import {
  createE2EAdapter,
  materialCards,
  renderE2EApp,
  resetE2EState,
  teardownE2E,
  waitForLibrary,
  wordLookups,
  wordToken,
} from './e2e-harness';

const QUICK_TITLE = 'E2E 极速贴文：课间十分钟';
const QUICK_P1 = 'It is important to review your notes every day.';
const QUICK_P2 = 'Please address the problem before the next class.';
const QUICK_ENGLISH = `${QUICK_P1}\n\n${QUICK_P2}`;

let adapter: DexieStorageAdapter | null = null;

beforeEach(() => {
  resetE2EState('/#/library');
});

afterEach(async () => {
  const current = adapter;
  adapter = null;
  await teardownE2E(current);
});

describe('E2E 场景 1：冷启动真实 bootstrap 与种子幂等', () => {
  it('空库渲染 App：只播种一次、资料库展示种子资料、meta 标记落库且重复 seed 不再新增', async () => {
    const db = createE2EAdapter();
    adapter = db;
    renderE2EApp(db);

    await waitForLibrary();

    // 1) 真实存储：恰好一份种子资料 + 一个种子班级。
    const classes = await db.listClasses();
    expect(classes).toHaveLength(1);
    expect(classes[0]).toMatchObject({
      id: SEED_CLASS_ID,
      name: '高一(1)班',
      schemaVersion: CURRENT_SCHEMA_VERSION,
    });
    const materials = await db.listMaterials();
    expect(materials).toHaveLength(1);
    expect(materials[0]).toMatchObject({
      id: SEED_MATERIAL_ID,
      schemaVersion: CURRENT_SCHEMA_VERSION,
    });
    expect(materials[0]?.blocks[0]?.type).toBe('reading_mcq');

    // 2) 资料库真实呈现种子资料，且当前班级已 hydrate。
    expect(materialCards()).toHaveLength(1);
    expect(screen.getByTestId(`material-card-${SEED_MATERIAL_ID}`)).toBeInTheDocument();
    expect(screen.getByTestId(`start-teach-${SEED_MATERIAL_ID}`)).toBeInTheDocument();
    expect(screen.getByTestId('library-count')).toHaveTextContent('共 1 份资料');
    expect(window.location.hash).toBe('#/library');
    expect(useAppStore.getState().hydrated).toBe(true);
    expect(useAppStore.getState().currentClassId).toBe(SEED_CLASS_ID);

    // 3) seed 幂等标记已落库；再次播种不会产生重复数据。
    await expect(db.getMeta(SEED_MARKER_KEY)).resolves.toMatchObject({ version: 1 });
    const again = await seedInitialData(db);
    expect(again.seeded).toBe(false);
    await expect(db.listClasses()).resolves.toHaveLength(1);
    await expect(db.listMaterials()).resolves.toHaveLength(1);
  });
});

describe('E2E 场景 2：极速贴文建资料 → 讲评台 → 点词查义落库', () => {
  it('资料库点入口进入导入台，建资料后自动进讲评台，点词写入真实 WORD_LOOKUP', async () => {
    const db = createE2EAdapter();
    adapter = db;
    renderE2EApp(db);
    await waitForLibrary();

    // 1) 从资料库入口进入导入台，并落在“极速贴文”页签。
    fireEvent.click(screen.getByTestId('open-quick-paste'));
    await screen.findByTestId('ingest-page', undefined, { timeout: 3000 });
    expect(screen.getByTestId('ingest-tab-quick')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('ingest-tab-ai')).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByTestId('ingest-panel-quick')).toBeInTheDocument();
    expect(window.location.hash).toBe('#/ingest');

    // 2) 填两段英文并提交：真实解析、落库并跳转讲评台。
    fireEvent.change(screen.getByTestId('quick-title'), { target: { value: QUICK_TITLE } });
    fireEvent.change(screen.getByTestId('quick-english'), { target: { value: QUICK_ENGLISH } });
    fireEvent.click(screen.getByTestId('quick-build'));

    const teachPage = await screen.findByTestId('teach-page', undefined, { timeout: 3000 });
    const newId = teachPage.getAttribute('data-material-id') ?? '';
    expect(newId).not.toBe(SEED_MATERIAL_ID);
    expect(newId).toMatch(/^mat-/);
    expect(teachPage).toHaveAttribute('data-class-id', SEED_CLASS_ID);
    await waitFor(() => expect(window.location.hash).toBe(`#/teach/${newId}`));
    expect(screen.getByTestId('material-title')).toHaveTextContent(QUICK_TITLE);

    // 3) 真实数据库里确有第二份资料，结构与粘贴的两段英文一致。
    const stored = await db.listMaterials();
    expect(stored).toHaveLength(2);
    const created = await db.getMaterial(newId);
    expect(created).toMatchObject({
      id: newId,
      title: QUICK_TITLE,
      sourceType: 'custom',
      schemaVersion: CURRENT_SCHEMA_VERSION,
    });
    const block = created?.blocks[0];
    expect(block?.type).toBe('reading_mcq');
    const blockId = block?.id ?? '';
    expect(blockId).not.toBe('');
    if (block?.type === 'reading_mcq') {
      expect(block.paragraphs.map((paragraph) => paragraph.id)).toEqual(['p1', 'p2']);
      expect(block.paragraphs[0]?.en).toBe(QUICK_P1);
      expect(block.paragraphs[1]?.en).toBe(QUICK_P2);
    }

    // 4) 正文点词：查词浮层展示 core-dict 词典义（新资料无本文语境词）。
    fireEvent.click(wordToken('p1', 'important'));
    const popover = await screen.findByTestId('word-engine-popover');
    expect(within(popover).getByTestId('popover-word')).toHaveTextContent('important');
    expect(within(popover).getByTestId('base-meaning')).toHaveTextContent('重要的');
    expect(within(popover).queryByTestId('context-meaning')).not.toBeInTheDocument();

    // 5) 真实 WORD_LOOKUP 落库：归属当前班级 + 新资料 + 新题块，不污染种子资料。
    await waitFor(async () => {
      expect(await wordLookups(db, SEED_CLASS_ID, newId)).toHaveLength(1);
    });
    const [lookup] = await wordLookups(db, SEED_CLASS_ID, newId);
    expect(lookup).toMatchObject({
      type: 'WORD_LOOKUP',
      classId: SEED_CLASS_ID,
      materialId: newId,
      blockId,
      word: 'important',
      lemma: 'important',
    });
    expect(lookup?.contextMeaning).toBeUndefined();
    expect(lookup?.sentence).toContain('important');
    expect(await wordLookups(db, SEED_CLASS_ID, SEED_MATERIAL_ID)).toHaveLength(0);
    await expect(db.listClasses()).resolves.toHaveLength(1);

    // 6) 关闭浮层后不再残留；已有一次查词记录不被重复写入。
    fireEvent.click(screen.getByTestId('popover-close'));
    expect(screen.queryByTestId('word-engine-popover')).not.toBeInTheDocument();
    expect(await wordLookups(db, SEED_CLASS_ID, newId)).toHaveLength(1);
  });
});
