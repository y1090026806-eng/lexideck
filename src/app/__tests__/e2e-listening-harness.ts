/**
 * DOM + audio helpers for the Task 07 listening full-app E2E specs.
 *
 * Only browser primitives jsdom lacks (Object URLs and
 * `HTMLMediaElement.play/pause`) are stubbed here; storage, parsing, routing and
 * the real `<App />` are never mocked. Data fixtures are re-exported below.
 */
import { act, fireEvent, screen } from '@testing-library/react';
import { expect, vi } from 'vitest';
import type { ListeningSyncBlock } from '../../blocks/listening-sync/types';
import type { Material } from '../../core/schema/material';
import type { QuestionResultEvent } from '../../core/storage/adapter';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import {
  audioFile,
  installObjectUrlStubs,
  restoreObjectUrlStubs,
  seedAudioAsset,
  type ObjectUrlStubs,
} from '../../shared/audio-player/__tests__/test-utils';
import {
  createE2EAdapter,
  renderE2EApp,
  resetE2EState,
  waitForLibrary,
  waitForTeach,
} from './e2e-harness';
import {
  LISTENING_MATERIAL_ID,
  SEEDED_ASSET_ID,
  SEEDED_AUDIO_FILE,
  listeningMaterial,
  seedListeningClass,
} from './e2e-listening-fixtures';

export * from './e2e-listening-fixtures';

export const FIND_OPTS = { timeout: 3000 } as const;

export interface ListeningTeachOptions {
  material?: Material;
  results?: QuestionResultEvent[];
}

/** Seed class + material (+ audio asset + results), boot the app and open its teach stage. */
export async function openListeningTeach(
  options: ListeningTeachOptions = {},
): Promise<DexieStorageAdapter> {
  const db = createE2EAdapter();
  const material = options.material ?? listeningMaterial();
  await seedListeningClass(db);
  await db.saveMaterial(material);
  await seedAudioAsset(db, SEEDED_ASSET_ID, material.id, { fileName: SEEDED_AUDIO_FILE });
  for (const event of options.results ?? []) {
    await db.upsertQuestionResult(event);
  }
  resetE2EState('/#/library');
  renderE2EApp(db);
  await waitForLibrary();
  fireEvent.click(screen.getByTestId(`start-teach-${material.id}`));
  await waitForTeach(material.id);
  return db;
}

/** Click the stage-mode toggle and require the real prep workbench to appear. */
export function enterPrepMode(): void {
  fireEvent.click(screen.getByTestId('stage-mode-toggle'));
  expect(screen.getByTestId('teach-page')).toHaveAttribute('data-stage-mode', 'prep');
}

/** The real `<audio>` element rendered by the bound AudioPlayerBar. */
export function audioElement(): HTMLAudioElement {
  const element = screen.getByTestId('audio-element');
  if (!(element instanceof HTMLAudioElement)) {
    throw new Error('expected data-testid="audio-element" to be an <audio> element');
  }
  return element;
}

/** Wait until the async audio asset resolution has mounted the real `<audio>`. */
export async function waitForAudioElement(): Promise<HTMLAudioElement> {
  await screen.findByTestId('audio-element', undefined, FIND_OPTS);
  return audioElement();
}

/** Read the persisted listening block back from real Dexie (fails loudly when absent). */
export async function savedListeningBlock(
  adapter: DexieStorageAdapter,
  materialId: string = LISTENING_MATERIAL_ID,
): Promise<ListeningSyncBlock> {
  const material = await adapter.getMaterial(materialId);
  const block = material?.blocks[0];
  if (block === undefined || block.type !== 'listening_sync') {
    throw new Error(`expected ${materialId} to persist a listening_sync block`);
  }
  return block;
}

/** Simulate playback progress: write `currentTime` and dispatch a real `timeupdate`. */
export function setAudioTime(seconds: number): void {
  const audio = audioElement();
  audio.currentTime = seconds;
  fireEvent.timeUpdate(audio);
}

/** Choose a real file through a real file input (awaits the async upload chain). */
export async function chooseAudioFile(inputTestId: string, file: File): Promise<void> {
  await act(async () => {
    fireEvent.change(screen.getByTestId(inputTestId), { target: { files: [file] } });
  });
}

export interface AudioEnvironment {
  objectUrls: ObjectUrlStubs;
  playCalls: () => number;
  pauseCalls: () => number;
  uninstall: () => void;
}

/**
 * Install deterministic Object URL stubs plus resolved `play()` / no-op `pause()`
 * so jsdom never prints "Not implemented" and slice playback can be asserted.
 */
export function installAudioEnvironment(): AudioEnvironment {
  const objectUrls = installObjectUrlStubs();
  let plays = 0;
  let pauses = 0;
  const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => {
    plays += 1;
    return Promise.resolve();
  });
  const pauseSpy = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {
    pauses += 1;
  });
  return {
    objectUrls,
    playCalls: () => plays,
    pauseCalls: () => pauses,
    uninstall: () => {
      playSpy.mockRestore();
      pauseSpy.mockRestore();
      restoreObjectUrlStubs();
    },
  };
}

/** A real local audio `File` for upload paths. */
export function listeningAudioFile(name = 'listen.mp3'): File {
  return audioFile(name);
}
