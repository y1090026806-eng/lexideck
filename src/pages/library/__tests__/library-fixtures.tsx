/**
 * Shared fixtures and harness for the LibraryPage test suites.
 *
 * Test-only module: it lives under `src/pages/library/__tests__/` so the page
 * tests in `src/pages/__tests__/library*.test.tsx` can share one set of
 * schema-valid blocks and one real-Dexie lifecycle without duplicating them.
 * Production code never imports this file.
 */
import { render, screen } from '@testing-library/react';
import { Dexie } from 'dexie';
import { StorageProvider, createStorageAdapter } from '../../../app/storage-context';
import { useAppStore } from '../../../app/useAppStore';
import { BlockSchema, CURRENT_SCHEMA_VERSION, MaterialSchema } from '../../../core/schema';
import type { Block, ClassProfile, Material } from '../../../core/schema';
import type { DexieStorageAdapter } from '../../../core/storage/dexie-adapter';
import { seedInitialData } from '../../../core/storage/seed';
import { LibraryPage } from '../../LibraryPage';

export const T0 = 1_700_000_000_000;

export const CLASS_PROFILE: ClassProfile = {
  schemaVersion: CURRENT_SCHEMA_VERSION,
  id: 'class-library-1',
  name: '高一(2)班',
  grade: '高一',
  createdAt: T0,
};

function readingBlock(id: string): Block {
  return BlockSchema.parse({
    id,
    title: '阅读理解',
    type: 'reading_mcq',
    paragraphs: [{ id: `${id}-p1`, en: 'A small habit can change a day.' }],
    questions: [
      {
        id: `${id}-q1`,
        number: '1',
        stem: 'What is the passage mainly about?',
        options: [
          { label: 'A', text: 'A small habit.' },
          { label: 'B', text: 'A long journey.' },
        ],
        answer: 'A',
        analysis: { whyCorrect: 'The passage focuses on a small habit.' },
      },
    ],
  });
}

function gapBlock(id: string): Block {
  return BlockSchema.parse({
    id,
    title: '七选五',
    type: 'gap_matching',
    paragraphs: [{ id: `${id}-p1`, en: 'A small habit can change a day. {{1}}' }],
    options: [{ label: 'A', text: 'It starts with a tiny choice.' }],
    gaps: [
      { id: `${id}-g1`, number: '1', answer: 'A', analysis: 'The option explains the habit.' },
    ],
  });
}

function choiceBlock(id: string): Block {
  return BlockSchema.parse({
    id,
    title: '语境选词',
    type: 'inline_choice',
    paragraphs: [{ id: `${id}-p1`, en: 'She {{1}} up early every day.' }],
    blanks: [
      {
        id: `${id}-b1`,
        number: '1',
        options: [
          { label: 'A', text: 'gets' },
          { label: 'B', text: 'get' },
        ],
        answer: 'A',
        clue: 'Every day shows a present habit.',
      },
    ],
  });
}

function fillBlock(id: string): Block {
  return BlockSchema.parse({
    id,
    title: '语法填空',
    type: 'inline_fill',
    paragraphs: [{ id: `${id}-p1`, en: 'She {{1}} (get) up early every day.' }],
    blanks: [
      { id: `${id}-b1`, number: '1', acceptedAnswers: ['gets'], analysis: 'Third person singular.' },
    ],
  });
}

function material(
  id: string,
  title: string,
  sourceType: Material['sourceType'],
  tags: string[],
  blocks: Block[],
  updatedAt: number,
): Material {
  return MaterialSchema.parse({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id,
    title,
    sourceType,
    tags,
    blocks,
    createdAt: T0,
    updatedAt,
  });
}

export const CUSTOM_MATERIAL = material(
  'mat-custom',
  '晨读十分钟：一个小习惯带来的改变',
  'custom',
  ['晨读', '学习习惯'],
  [readingBlock('b-custom')],
  T0 + 3000,
);

export const EXAM_MATERIAL = material(
  'mat-exam',
  '期中试卷：阅读理解专项',
  'exam',
  ['期中', '阅读理解'],
  [gapBlock('b-exam-gap'), readingBlock('b-exam-read')],
  T0 + 2000,
);

export const WORKBOOK_MATERIAL = material(
  'mat-workbook',
  'Unit 3 随堂练习',
  'workbook',
  ['词汇', '语法'],
  [choiceBlock('b-wb-1'), choiceBlock('b-wb-2')],
  T0 + 1000,
);

export const NEWSPAPER_MATERIAL = material(
  'mat-newspaper',
  'China Daily 选读：城市绿道',
  'newspaper',
  ['环保'],
  [fillBlock('b-news')],
  T0,
);

/** Uses `pure_reading`, a valid block type that no core plugin registers. */
export const UNREGISTERED_MATERIAL = material(
  'mat-pure',
  '纯阅读：未注册积木',
  'custom',
  [],
  [
    BlockSchema.parse({
      id: 'b-pure',
      title: '纯阅读',
      type: 'pure_reading',
      paragraphs: [{ id: 'b-pure-p1', en: 'Reading is a habit.' }],
    }),
  ],
  T0 + 500,
);

export const LIBRARY: Material[] = [
  CUSTOM_MATERIAL,
  EXAM_MATERIAL,
  WORKBOOK_MATERIAL,
  NEWSPAPER_MATERIAL,
];

const adapters: DexieStorageAdapter[] = [];

function mount(adapter: DexieStorageAdapter): void {
  render(
    <StorageProvider storage={adapter}>
      <LibraryPage />
    </StorageProvider>,
  );
}

/** Creates a real Dexie adapter with a unique dbName and tracks it for disposal. */
export function newAdapter(): DexieStorageAdapter {
  const adapter = createStorageAdapter(
    `lexideck-library-${adapters.length + 1}-${Date.now().toString(36)}`,
  );
  adapters.push(adapter);
  return adapter;
}

/** Closes and deletes every adapter created since the last call (afterEach). */
export async function disposeAdapters(): Promise<void> {
  for (const adapter of adapters.splice(0)) {
    if (adapter.db.isOpen()) {
      adapter.db.close();
    }
    await Dexie.delete(adapter.dbName);
  }
}

/** Resets the hash route and the app store fields the LibraryPage touches. */
export function resetLibraryState(): void {
  window.history.replaceState(null, '', '/');
  useAppStore.setState({
    route: 'library',
    classes: [],
    currentClassId: null,
    materials: [],
    activeMaterialId: null,
    activeBlockId: null,
    stageMode: 'teach',
    ingestTab: 'ai',
  });
}

/** Seeds the real adapter, hydrates the store, and mounts LibraryPage. */
export async function renderSeededLibrary(): Promise<DexieStorageAdapter> {
  const adapter = newAdapter();
  await seedInitialData(adapter);
  const classes = await adapter.listClasses();
  const materials = await adapter.listMaterials();
  useAppStore.getState().hydrate(classes, materials);
  mount(adapter);
  return adapter;
}

/** Saves the given fixtures into a real adapter, hydrates the store, mounts the page. */
export async function renderLibrary(
  materials: Material[],
  classes: ClassProfile[] = [CLASS_PROFILE],
): Promise<DexieStorageAdapter> {
  const adapter = newAdapter();
  for (const profile of classes) {
    await adapter.saveClass(profile);
  }
  for (const item of materials) {
    await adapter.saveMaterial(item);
  }
  useAppStore.getState().hydrate(classes, materials);
  mount(adapter);
  return adapter;
}

/** All material cards currently mounted, matched by their `material-card-{id}` testid. */
export function visibleCards(): HTMLElement[] {
  return screen.queryAllByTestId(/^material-card-/);
}
