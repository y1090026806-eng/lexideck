/**
 * Classroom font scaling: pure settings helpers, the word popover following
 * the classroom scale, and font sizes surviving a reload (real App + Dexie).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import {
  DEFAULT_QUESTION_FONT_SIZE,
  FONT_PREFS_META_KEY,
  PASSAGE_FONT_SIZE_MAX,
  QUESTION_FONT_SIZE_MAX,
  parseFontPrefs,
  readerScale,
} from '../font-settings';
import { useAppStore } from '../useAppStore';
import { createStorageAdapter } from '../storage-context';
import { WordPopover } from '../../shared/word-engine/WordPopover';
import type { ActiveWord } from '../../shared/word-engine/WordPopover';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import { createE2EAdapter, renderE2EApp, resetE2EState, teardownE2E, waitForLibrary } from './e2e-harness';

let adapter: DexieStorageAdapter | null = null;

afterEach(async () => {
  cleanup();
  await teardownE2E(adapter);
  adapter = null;
});

describe('font settings helpers', () => {
  it('readerScale is 1 at the default question size and grows proportionally', () => {
    expect(readerScale(DEFAULT_QUESTION_FONT_SIZE)).toBe(1);
    expect(readerScale(36)).toBe(2);
    expect(readerScale(9999)).toBe(Math.round((QUESTION_FONT_SIZE_MAX / 18) * 100) / 100);
    expect(readerScale(Number.NaN)).toBe(1);
  });

  it('parseFontPrefs clamps valid prefs and rejects malformed ones', () => {
    expect(parseFontPrefs({ passageFontSize: 32, questionFontSize: 26 })).toEqual({
      passageFontSize: 32,
      questionFontSize: 26,
    });
    expect(parseFontPrefs({ passageFontSize: 500, questionFontSize: 1 })).toEqual({
      passageFontSize: PASSAGE_FONT_SIZE_MAX,
      questionFontSize: 14,
    });
    expect(parseFontPrefs(undefined)).toBeNull();
    expect(parseFontPrefs({ passageFontSize: '32' })).toBeNull();
  });
});

function activeWord(): ActiveWord {
  return {
    seq: 1,
    lookup: {
      found: true,
      source: 'core-dict',
      word: 'observe',
      surface: 'observe',
      lemma: 'observe',
      dictionaryMeaning: 'v. 观察',
      isFamiliarWordNewMeaning: false,
      collocations: [],
    },
    anchorRect: { left: 10, top: 10, right: 60, bottom: 30, width: 50, height: 20 },
    sentence: 'We observe birds.',
    flagged: false,
    flagBusy: false,
    saving: false,
    saved: false,
  };
}

describe('word popover classroom scale', () => {
  it('carries the scale contract and widens with the scale (capped by the viewport)', () => {
    const noop = (): void => undefined;
    const { rerender } = render(
      <WordPopover active={activeWord()} popoverRef={createRef()} onClose={noop} onToggleFlag={noop} onSaveSentence={noop} />,
    );
    const popover = (): HTMLElement => screen.getByTestId('word-engine-popover');
    expect(popover()).toHaveClass('lexi-scaled');
    expect(popover().style.getPropertyValue('--lexi-scale')).toBe('1');
    expect(popover().style.width).toBe('320px');

    rerender(
      <WordPopover active={activeWord()} popoverRef={createRef()} onClose={noop} onToggleFlag={noop} onSaveSentence={noop} scale={2} />,
    );
    expect(popover().style.getPropertyValue('--lexi-scale')).toBe('2');
    const width = Number.parseFloat(popover().style.width);
    expect(width).toBeGreaterThan(320);
    expect(width).toBeLessThanOrEqual(window.innerWidth);
  });
});

describe('font sizes survive a reload', () => {
  it('persists the teacher font sizes through the meta store and restores them on boot', async () => {
    resetE2EState('#/library');
    adapter = createE2EAdapter();
    renderE2EApp(adapter);
    await waitForLibrary();

    useAppStore.getState().setPassageFontSize(40);
    useAppStore.getState().setQuestionFontSize(32);
    await expect.poll(() => adapter?.getMeta(FONT_PREFS_META_KEY)).toEqual({
      passageFontSize: 40,
      questionFontSize: 32,
    });

    // "Reload": unmount, reset the in-memory store, boot again on the same DB
    // through a fresh adapter (a real reload also starts from scratch).
    cleanup();
    resetE2EState('#/library');
    expect(useAppStore.getState().passageFontSize).toBe(20);
    const dbName = adapter.dbName;
    adapter.db.close();
    adapter = createStorageAdapter(dbName);
    renderE2EApp(adapter);
    await waitForLibrary();
    expect(useAppStore.getState().passageFontSize).toBe(40);
    expect(useAppStore.getState().questionFontSize).toBe(32);
  });
});
