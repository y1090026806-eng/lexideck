/**
 * Render / DB / media helpers shared by the listening-sync teach tests.
 *
 * Each test gets its own real IndexedDB database (Dexie + fake-indexeddb) and
 * renders `TeachView` inside the real `MediaAssetProvider` + `WordEngineProvider`
 * so audio binding, calibration and word lookups run against actual storage.
 * (`TeachView` always hosts `AudioPlayerBar`, which requires the media
 * provider — the teach stage page mounts it around every block view.)
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, vi } from 'vitest';
import type { ReactElement } from 'react';
import type { BlockTeachProps } from '../../../core/registry/block-plugin';
import type { ContextVocabItem } from '../../../core/schema/common';
import { DexieStorageAdapter, createLexiDeckDB, type LexiDeckDB } from '../../../core/storage';
import { MediaAssetProvider } from '../../../shared/audio-player';
import { WordEngineProvider } from '../../../shared/word-engine';
import { TeachView } from '../TeachView';
import { CLASS_ID, MATERIAL_ID, teachProps } from './teach-fixtures';

export {
  audioFile,
  installObjectUrlStubs,
  restoreObjectUrlStubs,
  seedAudioAsset,
} from '../../../shared/audio-player/__tests__/test-utils';
export type { ObjectUrlStubs } from '../../../shared/audio-player/__tests__/test-utils';

export interface TeachHarness {
  dbName: string;
  db: LexiDeckDB;
  adapter: DexieStorageAdapter;
}

const activeHarnesses: TeachHarness[] = [];
let harnessCounter = 0;

/** Creates an isolated real IndexedDB harness for one test. */
export function createTeachHarness(label: string): TeachHarness {
  harnessCounter += 1;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const dbName = `lexideck-teach-${label}-${harnessCounter}-${token}`;
  const db = createLexiDeckDB(dbName);
  const adapter = new DexieStorageAdapter(db, dbName);
  const harness: TeachHarness = { dbName, db, adapter };
  activeHarnesses.push(harness);
  return harness;
}

/** Closes and deletes every harness created by `createTeachHarness`. */
export async function disposeTeachHarnesses(): Promise<void> {
  const pending = activeHarnesses.splice(0);
  for (const harness of pending) {
    harness.adapter.close();
    await harness.db.delete();
  }
}

export interface RenderedTeachView {
  view: ReturnType<typeof render>;
  /** Re-renders `TeachView` with merged props (e.g. a new spotlight snapshot). */
  rerender: (next?: Partial<BlockTeachProps<'listening_sync'>>) => void;
}

export interface RenderTeachOptions {
  /** Material `contextVocab` handed to the global word engine (marks come from ClickableText). */
  contextVocab?: ContextVocabItem[];
}

/** Renders `TeachView` inside the real media + word-engine providers. */
export function renderTeachView(
  adapter: DexieStorageAdapter,
  overrides: Partial<BlockTeachProps<'listening_sync'>> = {},
  options: RenderTeachOptions = {},
): RenderedTeachView {
  let current: BlockTeachProps<'listening_sync'> = teachProps(overrides);

  const tree = (): ReactElement => (
    <MediaAssetProvider storage={adapter} materialId={MATERIAL_ID}>
      <WordEngineProvider
        storage={adapter}
        classId={CLASS_ID}
        materialId={MATERIAL_ID}
        blockId={current.block.id}
        contextVocab={options.contextVocab}
      >
        <TeachView {...current} />
      </WordEngineProvider>
    </MediaAssetProvider>
  );

  const view = render(tree());
  return {
    view,
    rerender(next: Partial<BlockTeachProps<'listening_sync'>> = {}): void {
      current = { ...current, ...next };
      view.rerender(tree());
    },
  };
}

/**
 * Replaces `HTMLMediaElement.prototype.play/pause` with deterministic spies.
 * Without this jsdom logs "Not implemented" and `play()` rejects; tests that
 * assert playback must call this in `beforeEach` and restore in `afterEach`.
 */
export function installMediaPlaybackStubs() {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  return {
    play,
    pause,
    restore(): void {
      play.mockRestore();
      pause.mockRestore();
    },
  };
}

/** The `<audio>` element currently in the DOM (throws when absent). */
export function audioElement(): HTMLAudioElement {
  const node = screen.getByTestId('audio-element');
  if (!(node instanceof HTMLAudioElement)) {
    throw new Error('expected data-testid="audio-element" to be an <audio> element');
  }
  return node;
}

/** Waits until the provider resolved the bound asset and mounted `<audio>`. */
export async function findAudioElement(): Promise<HTMLAudioElement> {
  await waitFor(() => {
    expect(screen.queryByTestId('audio-element')).not.toBeNull();
  });
  return audioElement();
}

/** Defines a readable duration on the jsdom `<audio>` and fires `loadedmetadata`. */
export function setAudioDuration(audio: HTMLAudioElement, duration: number): void {
  Object.defineProperty(audio, 'duration', { configurable: true, value: duration });
  fireEvent.loadedMetadata(audio);
}

export function buttonByTestId(testId: string): HTMLButtonElement {
  const node = screen.getByTestId(testId);
  if (!(node instanceof HTMLButtonElement)) {
    throw new Error(`expected data-testid="${testId}" to be a <button>`);
  }
  return node;
}

export function inputByTestId(testId: string): HTMLInputElement {
  const node = screen.getByTestId(testId);
  if (!(node instanceof HTMLInputElement)) {
    throw new Error(`expected data-testid="${testId}" to be an <input>`);
  }
  return node;
}

/** Simulates picking a file in a file input (jsdom's `files` is read-only). */
export function selectFile(input: HTMLInputElement, file: File): void {
  Object.defineProperty(input, 'files', { configurable: true, value: [file] });
  fireEvent.change(input);
}

/** Finds the clickable word token for `word` inside `container` (throws when absent). */
export function wordToken(container: HTMLElement, word: string): HTMLElement {
  const tokens = Array.from(container.querySelectorAll<HTMLElement>('[data-testid="word-token"]'));
  const token = tokens.find((node) => node.getAttribute('data-word') === word);
  if (token === undefined) {
    throw new Error(`expected a clickable word token for "${word}"`);
  }
  return token;
}
