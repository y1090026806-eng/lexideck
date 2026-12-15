/**
 * Render/DOM helpers shared by the `AudioPlayerBar` test files (not a test file).
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect } from 'vitest';
import type { ReactNode, Ref } from 'react';
import type { DexieStorageAdapter } from '../../../core/storage';
import { AudioPlayerBar } from '../AudioPlayerBar';
import { MediaAssetProvider } from '../MediaAssetProvider';
import type { AudioPlayerBarProps, AudioPlayerHandle } from '../types';

export const BAR_MATERIAL_ID = 'mat-bar';

export interface BarRenderOptions {
  materialId?: string;
  ref?: Ref<AudioPlayerHandle>;
}

/** Renders an `AudioPlayerBar` bound to a real `MediaAssetProvider`. */
export function renderBar(
  adapter: DexieStorageAdapter,
  props: AudioPlayerBarProps = {},
  options: BarRenderOptions = {},
): void {
  render(
    <MediaAssetProvider storage={adapter} materialId={options.materialId ?? BAR_MATERIAL_ID}>
      <AudioPlayerBar ref={options.ref} {...props} />
    </MediaAssetProvider>,
  );
}

/** Renders arbitrary children inside a provider scoped to the test material. */
export function renderInsideProvider(
  adapter: DexieStorageAdapter,
  children: ReactNode,
  materialId = BAR_MATERIAL_ID,
): void {
  render(
    <MediaAssetProvider storage={adapter} materialId={materialId}>
      {children}
    </MediaAssetProvider>,
  );
}

/** The `<audio>` element currently in the DOM (throws when absent). */
export function audioElement(): HTMLAudioElement {
  const node = screen.getByTestId('audio-element');
  if (!(node instanceof HTMLAudioElement)) {
    throw new Error('expected data-testid="audio-element" to be an <audio> element');
  }
  return node;
}

/** Waits until the provider has resolved the asset and mounted the `<audio>`. */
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
