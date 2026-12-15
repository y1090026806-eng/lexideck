/**
 * Shared fixtures + real-Dexie harness for the TeachStagePage test suites.
 *
 * Test-only module: it lives under `src/pages/teach/__tests__/` so the page
 * tests in `src/pages/__tests__/teach*.test.tsx` share one schema-valid data
 * set and one storage lifecycle. Production code never imports this file.
 */
import { render } from '@testing-library/react';
import { Dexie } from 'dexie';
import { StorageProvider, createStorageAdapter } from '../../../app/storage-context';
import { useAppStore } from '../../../app/useAppStore';
import { BlockSchema, CURRENT_SCHEMA_VERSION, MaterialSchema } from '../../../core/schema';
import type { Block, ClassProfile, Material } from '../../../core/schema';
import type { DexieStorageAdapter } from '../../../core/storage/dexie-adapter';
import { TeachStagePage } from '../../TeachStagePage';

export const T0 = 1_700_000_000_000;

export const CLASS_A: ClassProfile = {
  schemaVersion: CURRENT_SCHEMA_VERSION,
  id: 'class-teach-a',
  name: '高一(1)班',
  grade: '高一',
  createdAt: T0,
};

export const CLASS_B: ClassProfile = {
  schemaVersion: CURRENT_SCHEMA_VERSION,
  id: 'class-teach-b',
  name: '高一(2)班',
  grade: '高一',
  createdAt: T0 + 1,
};

export const MATERIAL_A = 'mat-teach-a';
export const MATERIAL_B = 'mat-teach-b';
export const MATERIAL_PURE = 'mat-teach-pure';
export const MATERIAL_EMPTY = 'mat-teach-empty';

export const BLOCK_A1 = 'b-a1';
export const BLOCK_A2 = 'b-a2';
export const BLOCK_B1 = 'b-b1';
export const BLOCK_PURE = 'b-pure';

export const Q1 = 'b-a1-q1';
export const Q2 = 'b-a1-q2';
export const Q_B1 = 'b-b1-q1';

function readingBlock(id: string, title: string): Block {
  return BlockSchema.parse({
    id,
    title,
    type: 'reading_mcq',
    paragraphs: [
      {
        id: `${id}-p1`,
        en: 'Students feel confident when they practise every day.',
        zh: '当学生每天练习时，他们会感到自信。',
        anchors: [
          {
            id: `${id}-anchor-1`,
            quote: 'Students feel confident',
            questionId: `${id}-q1`,
          },
        ],
      },
      {
        id: `${id}-p2`,
        en: 'A small habit can change a day.',
        zh: '一个小习惯可以改变一天。',
        anchors: [
          {
            id: `${id}-anchor-2`,
            quote: 'A small habit can change a day.',
            questionId: `${id}-q2`,
          },
        ],
      },
    ],
    questions: [
      {
        id: `${id}-q1`,
        number: '21',
        stem: 'How do students feel when they practise every day?',
        options: [
          { label: 'A', text: 'Confident.' },
          { label: 'B', text: 'Tired.' },
        ],
        answer: 'A',
        knowledgeTag: 'reading_detail',
        analysis: { whyCorrect: 'The passage says students feel confident.' },
      },
      {
        id: `${id}-q2`,
        number: '22',
        stem: 'What can change a day?',
        options: [
          { label: 'A', text: 'A long journey.' },
          { label: 'B', text: 'A small habit.' },
        ],
        answer: 'B',
        knowledgeTag: 'reading_main_idea',
        analysis: { whyCorrect: 'A small habit can change a day.' },
      },
    ],
  });
}

function material(
  id: string,
  title: string,
  blocks: Block[],
  updatedAt: number,
  contextVocab: Material['contextVocab'] = [],
): Material {
  return MaterialSchema.parse({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id,
    title,
    sourceType: 'exam',
    tags: ['阅读'],
    blocks,
    contextVocab,
    createdAt: T0,
    updatedAt,
  });
}

export const TEACH_MATERIAL_A: Material = material(
  MATERIAL_A,
  '讲评资料 A：阅读专项',
  [readingBlock(BLOCK_A1, '阅读理解 A1'), readingBlock(BLOCK_A2, '阅读理解 A2')],
  T0 + 3000,
  [
    {
      word: 'confident',
      lemma: 'confident',
      phonetic: '/ˈkɒnfɪdənt/',
      pos: 'adj.',
      contextMeaning: '自信的',
      isFamiliarWordNewMeaning: false,
    },
  ],
);

export const TEACH_MATERIAL_B: Material = material(
  MATERIAL_B,
  '讲评资料 B：阅读训练',
  [readingBlock(BLOCK_B1, '阅读理解 B1')],
  T0 + 2000,
);

/** `pure_reading` is a valid block type no core plugin registers. */
export const PURE_MATERIAL: Material = material(
  MATERIAL_PURE,
  '纯阅读：未注册题型',
  [
    BlockSchema.parse({
      id: BLOCK_PURE,
      title: '纯阅读',
      type: 'pure_reading',
      paragraphs: [{ id: `${BLOCK_PURE}-p1`, en: 'Reading is a habit.' }],
    }),
  ],
  T0 + 1000,
);

/** A schema-valid material with zero blocks (no active block to teach). */
export const EMPTY_MATERIAL: Material = material(MATERIAL_EMPTY, '空资料：暂无题块', [], T0 + 500);

export const TEACH_MATERIALS: Material[] = [
  TEACH_MATERIAL_A,
  TEACH_MATERIAL_B,
  PURE_MATERIAL,
  EMPTY_MATERIAL,
];
export const TEACH_CLASSES: ClassProfile[] = [CLASS_A, CLASS_B];

const adapters: DexieStorageAdapter[] = [];

function newAdapter(): DexieStorageAdapter {
  const adapter = createStorageAdapter(
    `lexideck-teach-${adapters.length + 1}-${Date.now().toString(36)}`,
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

/** Resets the hash route and every app-store field the stage touches. */
export function resetTeachState(): void {
  window.history.replaceState(null, '', '/');
  useAppStore.setState({
    route: 'library',
    classes: [],
    currentClassId: null,
    materials: [],
    activeMaterialId: null,
    activeBlockId: null,
    stageMode: 'teach',
    passageFontSize: 20,
    questionFontSize: 18,
    showContextVocabMarks: true,
    showTranslation: false,
    onlyDifficult: false,
    hydrated: false,
  });
}

export interface StageOptions {
  materialId?: string;
  classId?: string;
}

/** Seeds real Dexie, hydrates the store, opens the material and mounts the page. */
export async function renderStage(options: StageOptions = {}): Promise<DexieStorageAdapter> {
  const adapter = newAdapter();
  for (const profile of TEACH_CLASSES) {
    await adapter.saveClass(profile);
  }
  for (const item of TEACH_MATERIALS) {
    await adapter.saveMaterial(item);
  }
  const store = useAppStore.getState();
  store.hydrate(TEACH_CLASSES, TEACH_MATERIALS);
  store.openMaterial(options.materialId ?? MATERIAL_A);
  if (options.classId !== undefined) {
    useAppStore.getState().setCurrentClassId(options.classId);
  }
  render(
    <StorageProvider storage={adapter}>
      <TeachStagePage />
    </StorageProvider>,
  );
  return adapter;
}

/** Mounts the stage with no materials at all (empty-state path). */
export async function renderEmptyStage(): Promise<DexieStorageAdapter> {
  const adapter = newAdapter();
  await adapter.saveClass(CLASS_A);
  useAppStore.getState().hydrate([CLASS_A], []);
  render(
    <StorageProvider storage={adapter}>
      <TeachStagePage />
    </StorageProvider>,
  );
  return adapter;
}
