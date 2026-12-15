/**
 * Shared harness for the real-Dexie, full-app E2E specs in this folder.
 *
 * Every test boots the real `<App />` (StrictMode) over a freshly named
 * IndexedDB database created through `createStorageAdapter`. Nothing about
 * storage, routing, the word engine or the AI parser is mocked: these specs
 * exist to prove the Task 06 assembly holds together end to end.
 */
import { StrictMode } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Dexie } from 'dexie';
import { expect } from 'vitest';
import { App } from '../App';
import { createStorageAdapter } from '../storage-context';
import { useAppStore } from '../useAppStore';
import type { MemoryEvent, QuestionResultEvent } from '../../core/storage/adapter';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';

export type WordLookupEvent = Extract<MemoryEvent, { type: 'WORD_LOOKUP' }>;
export type DifficultyLevel = 'critical' | 'warning' | 'mastered';

const FIND_OPTS = { timeout: 3000 } as const;

let dbCounter = 0;

/** Fresh, uniquely named real IndexedDB database so tests never share state. */
export function createE2EAdapter(): DexieStorageAdapter {
  dbCounter += 1;
  return createStorageAdapter(`lexideck-e2e-${Date.now().toString(36)}-${dbCounter}`);
}

/** Reset the hash route and the global app store to the real initial state. */
export function resetE2EState(hash: string): void {
  window.history.replaceState(null, '', hash);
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
    ingestTab: 'ai',
    hydrated: false,
  });
}

/** Unmount React, close the Dexie connection and delete the database. */
export async function teardownE2E(adapter: DexieStorageAdapter | null): Promise<void> {
  cleanup();
  if (adapter === null) {
    return;
  }
  if (adapter.db.isOpen()) {
    adapter.db.close();
  }
  await Dexie.delete(adapter.dbName);
}

/** Mount the real application shell around the provided real adapter. */
export function renderE2EApp(adapter: DexieStorageAdapter): ReturnType<typeof render> {
  return render(
    <StrictMode>
      <App storage={adapter} />
    </StrictMode>,
  );
}

/** Wait until the real bootstrap + seed flow has painted the library. */
export async function waitForLibrary(): Promise<HTMLElement> {
  return screen.findByTestId('library-page', undefined, FIND_OPTS);
}

/** Wait for a teach route rendering the given material and return the page root. */
export async function waitForTeach(materialId: string): Promise<HTMLElement> {
  const page = await screen.findByTestId('teach-page', undefined, FIND_OPTS);
  expect(page).toHaveAttribute('data-material-id', materialId);
  return page;
}

/** Material cards currently rendered in the library grid. */
export function materialCards(): HTMLElement[] {
  return screen.getAllByTestId(/^material-card-/);
}

/** Reading question card for a question id. */
export function questionCard(questionId: string): HTMLElement {
  return screen.getByTestId(`reading-question-${questionId}`);
}

/** Difficulty rater button inside a reading question card. */
export function rater(questionId: string, level: DifficultyLevel): HTMLElement {
  return within(questionCard(questionId)).getByTestId(`difficulty-${level}`);
}

/** The spotlight paragraph wrapper that owns a reading paragraph id. */
export function paragraphOf(paragraphId: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(
    `[data-spotlight-paragraph="${paragraphId}"]`,
  );
  if (found === null) {
    throw new Error(`missing spotlight paragraph ${paragraphId}`);
  }
  return found;
}

/** Clickable word token for a word inside a reading paragraph. */
export function wordToken(paragraphId: string, word: string): HTMLElement {
  const found = within(paragraphOf(paragraphId))
    .getAllByTestId('word-token')
    .find((node) => node.getAttribute('data-word') === word);
  if (found === undefined) {
    throw new Error(`missing word token "${word}" in paragraph ${paragraphId}`);
  }
  return found;
}

/** Real QUESTION_RESULT events for one class + material pair. */
export async function questionResults(
  adapter: DexieStorageAdapter,
  classId: string,
  materialId: string,
): Promise<QuestionResultEvent[]> {
  const events = await adapter.queryMemoryEvents({
    classId,
    materialId,
    type: 'QUESTION_RESULT',
  });
  return events.filter((event): event is QuestionResultEvent => event.type === 'QUESTION_RESULT');
}

/** Real WORD_LOOKUP events for one class + material pair. */
export async function wordLookups(
  adapter: DexieStorageAdapter,
  classId: string,
  materialId: string,
): Promise<WordLookupEvent[]> {
  const events = await adapter.queryMemoryEvents({
    classId,
    materialId,
    type: 'WORD_LOOKUP',
  });
  return events.filter((event): event is WordLookupEvent => event.type === 'WORD_LOOKUP');
}

/** Wait until a question card shows its rater as active (or inactive). */
export async function waitForRater(
  questionId: string,
  level: DifficultyLevel,
  active = true,
): Promise<void> {
  await waitFor(() => {
    expect(rater(questionId, level)).toHaveAttribute('data-active', active ? 'true' : 'false');
  });
}

/** Wait until a question card shows the derived accuracy badge with the given text. */
export async function waitForAccuracy(questionId: string, text: string): Promise<void> {
  await waitFor(() => {
    expect(within(questionCard(questionId)).getByTestId('accuracy-badge')).toHaveTextContent(text);
  });
}

/**
 * Create a class through the real LibraryPage form and resolve its persisted id.
 * Only used after the library page is on screen.
 */
export async function createClassThroughLibrary(
  adapter: DexieStorageAdapter,
  name: string,
  grade: string,
): Promise<string> {
  fireEvent.click(screen.getByTestId('new-class-button'));
  fireEvent.change(screen.getByTestId('new-class-name'), { target: { value: name } });
  fireEvent.change(screen.getByTestId('new-class-grade'), { target: { value: grade } });
  fireEvent.click(screen.getByTestId('new-class-submit'));

  const option = await screen.findByRole('option', { name });
  expect(option).toBeInTheDocument();
  const created = (await adapter.listClasses()).find((item) => item.name === name);
  if (created === undefined) {
    throw new Error(`class "${name}" was not persisted by the library form`);
  }
  return created.id;
}
