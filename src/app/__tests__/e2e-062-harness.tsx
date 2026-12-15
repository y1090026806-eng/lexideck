/**
 * Shared DOM helpers for the Task 06.2 full-app E2E specs.
 *
 * Everything here drives the real `<App />` over real Dexie databases — no
 * storage, routing, word-engine or AI-parser mocks. Fixtures live in
 * `e2e-062-fixtures.ts`; the base App harness stays in `e2e-harness.tsx`.
 */
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect } from 'vitest';
import { CURRENT_SCHEMA_VERSION } from '../../core/schema/common';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import { createStorageAdapter } from '../storage-context';
import {
  createE2EAdapter,
  paragraphOf,
  renderE2EApp,
  resetE2EState,
  waitForLibrary,
  waitForTeach,
  wordToken,
} from './e2e-harness';
import { DESTINATION_MATERIAL_ID, E2E_CLASS_ID, destinationMaterial } from './e2e-062-fixtures';

export * from './e2e-062-fixtures';

const FIND_OPTS = { timeout: 3000 } as const;

/** Choose a file through the real upload input (includes the async `file.text()` read). */
export async function chooseFile(file: File): Promise<void> {
  await act(async () => {
    fireEvent.change(screen.getByTestId('json-file-input'), { target: { files: [file] } });
  });
}

/** Drop a file on the real dropzone (includes the async `file.text()` read). */
export async function dropFile(file: File): Promise<void> {
  await act(async () => {
    fireEvent.drop(screen.getByTestId('json-dropzone'), { dataTransfer: { files: [file] } });
  });
}

/** Seed a schema-valid material directly through the real storage adapter. */
export async function seedMaterial(
  adapter: DexieStorageAdapter,
  material: Parameters<DexieStorageAdapter['saveMaterial']>[0],
): Promise<void> {
  await adapter.saveMaterial(material);
}

/** Seed the one real class used by the 06.2 specs (so a class is selected on boot). */
export async function seedE2EClass(adapter: DexieStorageAdapter): Promise<void> {
  await adapter.saveClass({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: E2E_CLASS_ID,
    name: '高二(3)班',
    grade: '高二',
    createdAt: 1,
  });
}

/** Click the stage-mode toggle and require the prep workbench to appear. */
export function openPrepMode(): HTMLElement {
  fireEvent.click(screen.getByTestId('stage-mode-toggle'));
  expect(screen.getByTestId('teach-page')).toHaveAttribute('data-stage-mode', 'prep');
  return screen.getByTestId('prep-toolbar');
}

/** Switch one of the four prep tabs and return the rendered panel. */
export function openPrepTab(tab: 'vocab' | 'expressions' | 'edit' | 'accuracy'): HTMLElement {
  fireEvent.click(screen.getByTestId(`prep-tab-${tab}`));
  expect(screen.getByTestId(`prep-tab-${tab}`)).toHaveAttribute('aria-selected', 'true');
  return screen.getByTestId(`prep-panel-${tab}`);
}

/** Expand every collapsed "语篇结构 / 重难点表达" chip in the shared extras bar. */
export function expandExtras(): void {
  for (const testId of ['extras-toggle-structure', 'extras-toggle-expressions']) {
    const toggle = screen.queryByTestId(testId);
    if (toggle !== null && toggle.getAttribute('aria-expanded') !== 'true') {
      fireEvent.click(toggle);
    }
  }
}

export interface SelectionHandle {
  restore(): void;
}

/** Select `phrase` inside a spotlight paragraph by walking its real text nodes. */
export function selectPhrase(paragraphId: string, phrase: string): SelectionHandle {
  const paragraph = paragraphOf(paragraphId);
  const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let text = '';
  while (walker.nextNode() !== null) {
    const node = walker.currentNode as Text;
    nodes.push(node);
    text += node.data;
  }
  const start = text.indexOf(phrase);
  if (start < 0) {
    throw new Error(`phrase "${phrase}" not found in paragraph ${paragraphId}`);
  }
  const end = start + phrase.length;
  let consumed = 0;
  let startNode: Text | null = null;
  let startOffset = 0;
  let endNode: Text | null = null;
  let endOffset = 0;
  for (const node of nodes) {
    const next = consumed + node.data.length;
    if (startNode === null && start >= consumed && start < next) {
      startNode = node;
      startOffset = start - consumed;
    }
    if (endNode === null && end > consumed && end <= next) {
      endNode = node;
      endOffset = end - consumed;
    }
    consumed = next;
  }
  if (startNode === null || endNode === null) {
    throw new Error(`phrase "${phrase}" spans outside paragraph ${paragraphId}`);
  }
  const range = document.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset);
  const original = window.getSelection;
  const selection = { rangeCount: 1, getRangeAt: () => range } as unknown as Selection;
  Object.defineProperty(window, 'getSelection', {
    configurable: true,
    writable: true,
    value: () => selection,
  });
  return {
    restore: () => {
      Object.defineProperty(window, 'getSelection', {
        configurable: true,
        writable: true,
        value: original,
      });
    },
  };
}

export interface VocabFormValues {
  meaning: string;
  phonetic?: string;
  pos?: string;
  note?: string;
}

/** Open the word popover for a token in prep mode, add it to contextVocab, wait for close. */
export async function addVocabFromPopover(
  paragraphId: string,
  word: string,
  values: VocabFormValues,
): Promise<void> {
  fireEvent.click(wordToken(paragraphId, word));
  const addButton = await screen.findByTestId('popover-add-vocab', undefined, FIND_OPTS);
  fireEvent.click(addButton);
  const form = await screen.findByTestId('popover-vocab-form', undefined, FIND_OPTS);
  expect(within(form).getByTestId('popover-vocab-word')).toHaveValue(word);
  expect(within(form).getByTestId('popover-vocab-lemma')).toHaveValue(word.toLowerCase());
  fireEvent.change(within(form).getByTestId('popover-vocab-context-meaning'), {
    target: { value: values.meaning },
  });
  if (values.phonetic !== undefined) {
    fireEvent.change(within(form).getByTestId('popover-vocab-phonetic'), {
      target: { value: values.phonetic },
    });
  }
  if (values.pos !== undefined) {
    fireEvent.change(within(form).getByTestId('popover-vocab-pos'), {
      target: { value: values.pos },
    });
  }
  if (values.note !== undefined) {
    fireEvent.change(within(form).getByTestId('popover-vocab-note'), {
      target: { value: values.note },
    });
  }
  fireEvent.click(within(form).getByTestId('popover-save-vocab'));
  await waitFor(() => {
    expect(screen.queryByTestId('word-engine-popover')).toBeNull();
  }, FIND_OPTS);
}

/**
 * Fresh adapter + one real class + the destination material, then open its
 * teach stage in prep mode. A class must exist before the first bootstrap:
 * `WordEngineProvider` only opens lookups while a class is selected.
 */
export async function openDestinationPrep(): Promise<DexieStorageAdapter> {
  const db = createE2EAdapter();
  await seedE2EClass(db);
  await seedMaterial(db, destinationMaterial());
  resetE2EState('/#/library');
  renderE2EApp(db);
  await waitForLibrary();
  fireEvent.click(screen.getByTestId(`start-teach-${DESTINATION_MATERIAL_ID}`));
  const page = await waitForTeach(DESTINATION_MATERIAL_ID);
  expect(page).toHaveAttribute('data-class-id', E2E_CLASS_ID);
  openPrepMode();
  return db;
}

/**
 * Unmount and re-mount the real App on a fresh adapter over the SAME IndexedDB
 * database, deep-linking to the teach route. Returns the new adapter, which
 * owns the connection and must be passed to `teardownE2E` afterwards.
 */
export async function remountOnSameDb(
  first: DexieStorageAdapter,
  materialId: string,
): Promise<DexieStorageAdapter> {
  cleanup();
  if (first.db.isOpen()) {
    first.db.close();
  }
  const second = createStorageAdapter(first.dbName);
  resetE2EState(`/#/teach/${materialId}`);
  renderE2EApp(second);
  await waitForTeach(materialId);
  return second;
}
