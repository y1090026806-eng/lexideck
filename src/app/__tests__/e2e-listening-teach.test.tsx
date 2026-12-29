/**
 * Task 07 E2E — listening teaching stage on real Dexie + the real <App />.
 *
 * Covers: prep-mode calibration through the real <audio> clock and its
 * persistence across an unmount/remount, segment-tab switching with zero
 * answer spoilers, only-difficult filtering, evidence location (including
 * blind→both), and slice playback with end-of-slice reset.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import { remountOnSameDb } from './e2e-062-harness';
import { teardownE2E } from './e2e-harness';
import {
  FIND_OPTS,
  LISTENING_MATERIAL_ID,
  SEEDED_ASSET_ID,
  audioElement,
  enterPrepMode,
  installAudioEnvironment,
  listeningMaterial,
  listeningResult,
  openListeningTeach,
  savedListeningBlock,
  setAudioTime,
  waitForAudioElement,
  type AudioEnvironment,
} from './e2e-listening-harness';

let env: AudioEnvironment | null = null;
let db: DexieStorageAdapter | null = null;

afterEach(async () => {
  env?.uninstall();
  env = null;
  await teardownE2E(db);
  db = null;
});

describe('Task 07 listening teach stage', () => {
  it('calibrates bounds from the real audio clock, persists them and survives a remount', async () => {
    env = installAudioEnvironment();
    db = await openListeningTeach({
      material: listeningMaterial({ seg1: { startSec: 0, endSec: 12, calibrated: false } }),
    });
    // Teach mode shows the persisted old bounds and the uncalibrated badge.
    expect(screen.getByTestId('listening-calibrated-badge')).toHaveTextContent('待标界');
    expect(screen.getByTestId('listening-segment-badge')).toHaveTextContent('00:00–00:12');
    expect((await waitForAudioElement()).getAttribute('src')).toBe(env.objectUrls.created[0]);

    enterPrepMode();
    expect(screen.getByTestId('listening-calibrate-start-input')).toHaveValue(0);
    expect(screen.getByTestId('listening-calibrate-end-input')).toHaveValue(12);

    // "取当前时间为开始": write the real element clock then dispatch a real timeupdate.
    setAudioTime(3);
    fireEvent.click(screen.getByTestId('listening-calibrate-start'));
    expect(screen.getByTestId('listening-calibrate-start-input')).toHaveValue(3);
    setAudioTime(11);
    fireEvent.click(screen.getByTestId('listening-calibrate-end'));
    expect(screen.getByTestId('listening-calibrate-end-input')).toHaveValue(11);

    fireEvent.click(screen.getByTestId('listening-calibrate-save'));
    await waitFor(() => {
      expect(screen.getByTestId('listening-calibrated-badge')).toHaveTextContent('已校准');
    }, FIND_OPTS);
    expect(screen.getByTestId('listening-segment-badge')).toHaveTextContent('00:03–00:11');

    // Persisted through onUpdateBlock → saveBlockEdit → Dexie.
    const saved = await savedListeningBlock(db);
    expect(saved.audioAssetId).toBe(SEEDED_ASSET_ID);
    expect(saved.segments[0]).toMatchObject({ id: 'seg-1', startSec: 3, endSec: 11, calibrated: true });
    expect(saved.segments[1]).toMatchObject({ id: 'seg-2', startSec: 20, endSec: 34, calibrated: true });

    // Unmount the App and mount a new adapter over the SAME IndexedDB database.
    db = await remountOnSameDb(db, LISTENING_MATERIAL_ID);
    await waitFor(() => {
      expect(screen.getByTestId('listening-calibrated-badge')).toHaveTextContent('已校准');
    }, FIND_OPTS);
    expect(screen.getByTestId('listening-segment-badge')).toHaveTextContent('00:03–00:11');
    expect(screen.getByTestId('listening-play-segment')).toHaveAttribute('data-playable', 'true');
    // The audio asset is re-resolved into a fresh Object URL after the remount.
    expect((await waitForAudioElement()).getAttribute('src')).toBe(env.objectUrls.created.at(-1));
    const reloaded = await savedListeningBlock(db);
    expect(reloaded.audioAssetId).toBe(SEEDED_ASSET_ID);
    expect(reloaded.segments[0]).toMatchObject({ startSec: 3, endSec: 11, calibrated: true });
  });

  it('switches segment tabs, keeps every tab available and never leaks answers', async () => {
    env = installAudioEnvironment();
    db = await openListeningTeach();
    await waitForAudioElement();
    expect(screen.getByTestId('listening-teach')).toHaveAttribute('data-mode', 'teach');
    expect(screen.getByTestId('listening-segment-tab-seg-1')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('listening-segment-tab-seg-2')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('listening-transcript')).toHaveTextContent('Welcome to our school radio.');
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('当前段：Text 1');

    // Zero-spoiler: no answer, analysis, evidence mark or highlighted card before "查看解析".
    expect(screen.getByTestId('listening-question-q1')).toHaveAttribute('data-active', 'false');
    expect(screen.getByTestId('listening-question-q1')).toHaveAttribute('aria-label', '第 1 题');
    expect(screen.getByTestId('listening-answer-toggle-q1')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('listening-answer-q1')).toBeNull();
    expect(screen.queryByTestId('listening-answer-label-q4')).toBeNull();
    expect(screen.queryByTestId('listening-analysis-q1')).toBeNull();
    expect(screen.queryByTestId('listening-evidence-mark')).toBeNull();

    fireEvent.click(screen.getByTestId('listening-segment-tab-seg-2'));
    expect(screen.getByTestId('listening-segment-tab-seg-2')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('listening-segment-tab-seg-1')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('listening-segment-panel')).toHaveAttribute('data-segment-id', 'seg-2');
    const transcript = screen.getByTestId('listening-transcript');
    expect(transcript).toHaveTextContent('The library will open a new reading room next month.');
    expect(transcript).not.toHaveTextContent('Welcome to our school radio.');
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('当前段：Text 2');
    expect(screen.queryByTestId('listening-answer-q4')).toBeNull();
    expect(screen.queryByTestId('listening-evidence-mark')).toBeNull();

    fireEvent.click(screen.getByTestId('listening-segment-tab-seg-1'));
    expect(screen.getByTestId('listening-segment-tab-seg-1')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('listening-transcript')).toHaveTextContent('Welcome to our school radio.');
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('当前段：Text 1');
  });

  it('filters cards to critical/warning under onlyDifficult while both segment tabs stay visible', async () => {
    env = installAudioEnvironment();
    db = await openListeningTeach({
      results: [listeningResult('q1', '1', 'critical'), listeningResult('q3', '3', 'warning')],
    });
    await waitForAudioElement();
    expect(screen.getByTestId('listening-question-q2')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('dock-tab-tools'));
    fireEvent.click(screen.getByTestId('only-difficult-toggle'));
    expect(screen.getByTestId('only-difficult-toggle')).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => {
      expect(screen.getByTestId('listening-question-q1')).toBeInTheDocument();
      expect(screen.getByTestId('listening-question-q3')).toBeInTheDocument();
      expect(screen.queryByTestId('listening-question-q2')).toBeNull();
      expect(screen.queryByTestId('listening-question-q4')).toBeNull();
      expect(screen.queryByTestId('listening-question-q5')).toBeNull();
    }, FIND_OPTS);
    expect(screen.getByTestId('listening-teach')).toHaveTextContent('共 2 / 5 题 · 仅看错题');
    // Both segment tabs stay available even though Text 2 owns only hidden questions.
    expect(screen.getByTestId('listening-segment-tab-seg-1')).toBeInTheDocument();
    expect(screen.getByTestId('listening-segment-tab-seg-2')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('listening-segment-tab-seg-2'));
    expect(screen.getByTestId('listening-transcript')).toHaveTextContent('The library will open a new reading room next month.');
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('当前段：Text 2');
    expect(screen.getByTestId('listening-question-q1')).toBeInTheDocument();
    expect(screen.getByTestId('listening-question-q3')).toBeInTheDocument();
    expect(screen.queryByTestId('listening-question-q4')).toBeNull();

    fireEvent.click(screen.getByTestId('only-difficult-toggle'));
    await waitFor(() => {
      expect(screen.getByTestId('listening-question-q2')).toBeInTheDocument();
      expect(screen.getByTestId('listening-question-q4')).toBeInTheDocument();
    }, FIND_OPTS);
    expect(screen.getByTestId('listening-question-q5')).toBeInTheDocument();
    expect(screen.getByTestId('listening-teach')).not.toHaveTextContent('仅看错题');
  });

  it('locates evidence across segments, auto-returns from blind to both and reveals answers on demand', async () => {
    env = installAudioEnvironment();
    db = await openListeningTeach();
    await waitForAudioElement();
    expect(screen.queryByTestId('listening-evidence-mark')).toBeNull();

    // q4's evidence is in Text 2: locating it focuses segment 2 and highlights the quote.
    fireEvent.click(screen.getByTestId('listening-locate-q4'));
    await waitFor(() => {
      expect(screen.getByTestId('listening-segment-tab-seg-2')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByTestId('listening-question-q4')).toHaveAttribute('data-active', 'true');
    }, FIND_OPTS);
    expect(screen.getByTestId('listening-transcript')).toHaveTextContent('The library will open a new reading room next month.');
    const mark = await screen.findByTestId('listening-evidence-mark', undefined, FIND_OPTS);
    expect(mark).toHaveTextContent('The library will open a new reading room next month.');
    expect(mark).toHaveAttribute('data-question-id', 'q4');

    // Switching back to Text 1 drops the highlight (the quote belongs to Text 2 only).
    fireEvent.click(screen.getByTestId('listening-segment-tab-seg-1'));
    expect(screen.getByTestId('listening-transcript')).toHaveTextContent('Welcome to our school radio.');
    expect(screen.queryByTestId('listening-evidence-mark')).toBeNull();

    fireEvent.click(screen.getByTestId('listening-view-blind'));
    expect(screen.getByTestId('listening-teach')).toHaveAttribute('data-view', 'blind');
    await waitFor(() => {
      expect(screen.queryByTestId('listening-transcript')).toBeNull();
      expect(screen.getByTestId('listening-view-blind')).toHaveAttribute('aria-pressed', 'true');
    }, FIND_OPTS);

    // Locating evidence requires the transcript: blind listening silently returns to "both".
    fireEvent.click(screen.getByTestId('listening-locate-q5'));
    await waitFor(() => {
      expect(screen.getByTestId('listening-view-both')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByTestId('listening-transcript')).toBeInTheDocument();
    }, FIND_OPTS);
    expect(screen.getByTestId('listening-teach')).toHaveAttribute('data-view', 'both');
    const nextMark = await screen.findByTestId('listening-evidence-mark', undefined, FIND_OPTS);
    expect(nextMark).toHaveTextContent('Students can borrow three books at a time.');
    expect(nextMark).toHaveAttribute('data-question-id', 'q5');

    // Answers/analysis stay hidden until the teacher explicitly toggles them.
    expect(screen.queryByTestId('listening-answer-q5')).toBeNull();
    fireEvent.click(screen.getByTestId('listening-answer-toggle-q5'));
    await waitFor(() => {
      expect(screen.getByTestId('listening-answer-q5')).toBeInTheDocument();
    }, FIND_OPTS);
    expect(screen.getByTestId('listening-answer-label-q5')).toHaveTextContent('B');
    expect(screen.getByTestId('listening-analysis-q5')).toHaveTextContent('three books 即三本。');
    fireEvent.click(screen.getByTestId('listening-answer-toggle-q5'));
    expect(screen.queryByTestId('listening-answer-q5')).toBeNull();
  });

  it('plays a calibrated segment slice, tracks the audio clock and resets at the slice end', async () => {
    const audioEnv = installAudioEnvironment();
    env = audioEnv;
    db = await openListeningTeach();
    await waitForAudioElement();
    expect(audioEnv.playCalls()).toBe(0);
    expect(screen.getByTestId('listening-play-segment')).toHaveAttribute('data-playable', 'true');

    // Text 1 slice: 0–12s.
    fireEvent.click(screen.getByTestId('listening-play-segment'));
    await waitFor(() => {
      expect(audioEnv.playCalls()).toBe(1);
      expect(audioElement().currentTime).toBe(0);
    }, FIND_OPTS);
    // While the slice plays the indicator names the slice; after the end it drops back to the segment.
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('Text 1（00:00-00:12）');

    setAudioTime(4);
    expect(screen.getByTestId('audio-current-time')).toHaveTextContent('00:04');
    setAudioTime(12);
    await waitFor(() => {
      expect(audioEnv.pauseCalls()).toBe(1);
      expect(audioElement().currentTime).toBe(0);
    }, FIND_OPTS);
    expect(screen.getByTestId('audio-current-time')).toHaveTextContent('00:00');
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('当前段：Text 1');

    // Text 2 slice: 20–34s; playback starts at the segment start and resets to it at the end.
    fireEvent.click(screen.getByTestId('listening-segment-tab-seg-2'));
    fireEvent.click(screen.getByTestId('listening-play-segment'));
    await waitFor(() => {
      expect(audioEnv.playCalls()).toBe(2);
      expect(audioElement().currentTime).toBe(20);
    }, FIND_OPTS);
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('Text 2（00:20-00:34）');
    expect(screen.getByTestId('audio-current-time')).toHaveTextContent('00:20');
    setAudioTime(34);
    await waitFor(() => {
      expect(audioEnv.pauseCalls()).toBe(2);
      expect(audioElement().currentTime).toBe(20);
    }, FIND_OPTS);
    expect(screen.getByTestId('audio-current-time')).toHaveTextContent('00:20');
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('当前段：Text 2');
  });
});
