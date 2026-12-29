/**
 * Audio-follow, tab-follow, and per-question `▶ 播放本段` tests for
 * `listening-sync` TeachView.
 */
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findSegmentAtTime } from '../steps';
import {
  buttonByTestId,
  createTeachHarness,
  disposeTeachHarnesses,
  findAudioElement,
  inputByTestId,
  installMediaPlaybackStubs,
  installObjectUrlStubs,
  renderTeachView,
  restoreObjectUrlStubs,
  seedAudioAsset,
  setAudioDuration,
  type TeachHarness,
} from './teach-harness';
import {
  MATERIAL_ID,
  SEG1_ID,
  SEG2_ID,
  SEG2_TRANSCRIPT,
  makeListeningBlock,
  makeSeg1,
  makeSeg2,
  makeUncalibratedBlock,
} from './teach-fixtures';

const AUDIO_ID = 'audio-follow-test';

let harness: TeachHarness;
let playback: ReturnType<typeof installMediaPlaybackStubs>;
let originalScrollIntoView: PropertyDescriptor | undefined;
let scrollIntoViewSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  harness = createTeachHarness('teach-audio-follow');
  playback = installMediaPlaybackStubs();
  installObjectUrlStubs();
  originalScrollIntoView = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    'scrollIntoView',
  );
  scrollIntoViewSpy = vi.fn();
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: scrollIntoViewSpy,
  });
});

afterEach(async () => {
  cleanup();
  playback.restore();
  restoreObjectUrlStubs();
  if (originalScrollIntoView !== undefined) {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', originalScrollIntoView);
  } else {
    delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  }
  vi.restoreAllMocks();
  await disposeTeachHarnesses();
});

describe('findSegmentAtTime', () => {
  it('matches half-open [startSec, endSec) intervals, touching segments, and gaps', () => {
    const seg1 = makeSeg1({ startSec: 0, endSec: 12 });
    const seg2 = makeSeg2({ startSec: 12, endSec: 25 });
    const seg3 = makeSeg2({ id: 'seg-3', startSec: 30, endSec: 40 });
    const segments = [seg1, seg2, seg3];

    expect(findSegmentAtTime(segments, 0)?.id).toBe(SEG1_ID);
    expect(findSegmentAtTime(segments, 11.9)?.id).toBe(SEG1_ID);
    // Touching boundary hands off cleanly to the next segment.
    expect(findSegmentAtTime(segments, 12)?.id).toBe(SEG2_ID);
    // Silent gap between seg2 and seg3 returns null.
    expect(findSegmentAtTime(segments, 25)).toBeNull();
    expect(findSegmentAtTime(segments, 27.5)).toBeNull();
    expect(findSegmentAtTime(segments, 30)?.id).toBe('seg-3');
    expect(findSegmentAtTime(segments, 40)).toBeNull();
  });

  it('ignores uncalibrated segments and invalid times', () => {
    const segments = [
      makeSeg1({ startSec: undefined, endSec: undefined, calibrated: false }),
      makeSeg2({ startSec: 20, endSec: 34 }),
    ];

    expect(findSegmentAtTime(segments, -1)).toBeNull();
    expect(findSegmentAtTime(segments, Number.NaN)).toBeNull();
    expect(findSegmentAtTime(segments, Number.POSITIVE_INFINITY)).toBeNull();
    expect(findSegmentAtTime(segments, 5)).toBeNull();
    expect(findSegmentAtTime(segments, 22)?.id).toBe(SEG2_ID);
  });
});

describe('per-question play button', () => {
  it('renders ▶ 播放本段 on every question card and plays the owning segment without spotlight jump or spoilers', async () => {
    await seedAudioAsset(harness.adapter, AUDIO_ID, MATERIAL_ID);
    const onSpotlightJump = vi.fn();
    renderTeachView(harness.adapter, {
      block: makeListeningBlock({ audioAssetId: AUDIO_ID }),
      onSpotlightJump,
    });
    const audio = await findAudioElement();
    setAudioDuration(audio, 60);

    for (const id of ['q1', 'q2', 'q3', 'q4', 'q5']) {
      const btn = buttonByTestId(`listening-play-question-${id}`);
      expect(btn).toHaveTextContent('▶ 播放本段');
      expect(btn).toHaveAttribute('data-playable', 'true');
    }

    expect(screen.getByTestId('listening-segment-panel')).toHaveAttribute(
      'data-segment-id',
      SEG1_ID,
    );

    fireEvent.click(buttonByTestId('listening-play-question-q3'));

    expect(playback.play).toHaveBeenCalledTimes(1);
    expect(audio.currentTime).toBe(20);
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent(
      'Text 2（00:20-00:34）',
    );
    expect(screen.getByTestId('listening-segment-panel')).toHaveAttribute(
      'data-segment-id',
      SEG2_ID,
    );
    expect(screen.getByTestId('listening-question-q3')).toHaveAttribute(
      'data-in-focused-segment',
      'true',
    );
    expect(screen.getByTestId('listening-question-q1')).toHaveAttribute(
      'data-in-focused-segment',
      'false',
    );
    // Does not jump spotlight, reveal answers, or yank scroll away from the clicked card.
    expect(onSpotlightJump).not.toHaveBeenCalled();
    expect(screen.queryByTestId('listening-answer-q3')).toBeNull();
    expect(scrollIntoViewSpy).not.toHaveBeenCalled();
  });

  it('focuses the owning segment and keeps the validation error for uncalibrated segments', async () => {
    await seedAudioAsset(harness.adapter, AUDIO_ID, MATERIAL_ID);
    renderTeachView(harness.adapter, {
      block: makeUncalibratedBlock({ audioAssetId: AUDIO_ID }),
    });
    await findAudioElement();

    const btn = buttonByTestId('listening-play-question-q3');
    expect(btn).toHaveAttribute('data-playable', 'false');
    fireEvent.click(btn);

    expect(screen.getByTestId('listening-segment-panel')).toHaveAttribute(
      'data-segment-id',
      SEG2_ID,
    );
    expect(screen.getByTestId('listening-calibration-error')).toHaveTextContent(
      '片段起止时间缺失，请先标定片段范围',
    );
    expect(playback.play).not.toHaveBeenCalled();
  });

  it('focuses the owning segment and reports unbound audio without starting playback', () => {
    renderTeachView(harness.adapter, { block: makeListeningBlock({ audioAssetId: undefined }) });

    fireEvent.click(buttonByTestId('listening-play-question-q4'));

    expect(screen.getByTestId('listening-segment-panel')).toHaveAttribute(
      'data-segment-id',
      SEG2_ID,
    );
    expect(screen.getByTestId('listening-calibration-error')).toHaveTextContent(
      '尚未绑定听力音频，请先在备课态上传音频',
    );
    expect(playback.play).not.toHaveBeenCalled();
  });
});

describe('audio-follow and tab-follow in teach mode', () => {
  it('follows timeupdate transitions, highlights segment questions, scrolls first card, and ignores silent gaps', async () => {
    await seedAudioAsset(harness.adapter, AUDIO_ID, MATERIAL_ID);
    renderTeachView(harness.adapter, {
      block: makeListeningBlock({ audioAssetId: AUDIO_ID }),
    });
    const audio = await findAudioElement();
    setAudioDuration(audio, 60);

    // Initially focused on seg-1.
    expect(screen.getByTestId('listening-question-q1')).toHaveAttribute(
      'data-in-focused-segment',
      'true',
    );
    expect(screen.getByTestId('listening-question-q3')).toHaveAttribute(
      'data-in-focused-segment',
      'false',
    );

    // Enter seg-2 during playback.
    audio.currentTime = 22;
    fireEvent.timeUpdate(audio);

    expect(screen.getByTestId('listening-segment-panel')).toHaveAttribute(
      'data-segment-id',
      SEG2_ID,
    );
    expect(screen.getByTestId('listening-segment-tab-' + SEG2_ID)).toHaveAttribute(
      'data-active',
      'true',
    );
    expect(screen.getByTestId('listening-question-q1')).toHaveAttribute(
      'data-in-focused-segment',
      'false',
    );
    expect(screen.getByTestId('listening-question-q2')).toHaveAttribute(
      'data-in-focused-segment',
      'false',
    );
    for (const id of ['q3', 'q4', 'q5']) {
      expect(screen.getByTestId(`listening-question-${id}`)).toHaveAttribute(
        'data-in-focused-segment',
        'true',
      );
    }
    expect(scrollIntoViewSpy).toHaveBeenCalledTimes(1);
    expect(scrollIntoViewSpy.mock.instances[0]).toBe(screen.getByTestId('listening-question-q3'));

    // Move into silent gap (15s between seg-1 [0,12) and seg-2 [20,34)): focus stays on seg-2.
    scrollIntoViewSpy.mockClear();
    audio.currentTime = 15;
    fireEvent.timeUpdate(audio);
    expect(screen.getByTestId('listening-segment-panel')).toHaveAttribute(
      'data-segment-id',
      SEG2_ID,
    );
    expect(scrollIntoViewSpy).not.toHaveBeenCalled();
  });

  it('follows manual seek drags immediately and does not snap back after a manual tab click', async () => {
    await seedAudioAsset(harness.adapter, AUDIO_ID, MATERIAL_ID);
    renderTeachView(harness.adapter, {
      block: makeListeningBlock({ audioAssetId: AUDIO_ID }),
    });
    const audio = await findAudioElement();
    setAudioDuration(audio, 60);

    // Seek directly into seg-2 while paused.
    fireEvent.change(screen.getByTestId('audio-seek'), { target: { value: '25' } });
    expect(screen.getByTestId('listening-segment-panel')).toHaveAttribute(
      'data-segment-id',
      SEG2_ID,
    );
    expect(scrollIntoViewSpy).toHaveBeenCalledTimes(1);
    expect(scrollIntoViewSpy.mock.instances[0]).toBe(screen.getByTestId('listening-question-q3'));

    // Teacher manually switches back to seg-1 while audio remains inside seg-2.
    scrollIntoViewSpy.mockClear();
    fireEvent.click(buttonByTestId(`listening-segment-tab-${SEG1_ID}`));
    expect(screen.getByTestId('listening-segment-panel')).toHaveAttribute(
      'data-segment-id',
      SEG1_ID,
    );
    expect(scrollIntoViewSpy).toHaveBeenCalledTimes(1);
    expect(scrollIntoViewSpy.mock.instances[0]).toBe(screen.getByTestId('listening-question-q1'));

    // Subsequent timeupdate still inside seg-2 must NOT yank focus back away from teacher's tab.
    scrollIntoViewSpy.mockClear();
    audio.currentTime = 27;
    fireEvent.timeUpdate(audio);
    expect(screen.getByTestId('listening-segment-panel')).toHaveAttribute(
      'data-segment-id',
      SEG1_ID,
    );
    expect(scrollIntoViewSpy).not.toHaveBeenCalled();
  });

  it('does not auto-switch segments on timeupdate in prep mode so calibration drafts stay intact', async () => {
    await seedAudioAsset(harness.adapter, AUDIO_ID, MATERIAL_ID);
    renderTeachView(harness.adapter, {
      block: makeListeningBlock({ audioAssetId: AUDIO_ID }),
      mode: 'prep',
    });
    const audio = await findAudioElement();
    setAudioDuration(audio, 60);

    fireEvent.change(inputByTestId('listening-calibrate-start-input'), {
      target: { value: '3.5' },
    });
    audio.currentTime = 24;
    fireEvent.timeUpdate(audio);

    expect(screen.getByTestId('listening-segment-panel')).toHaveAttribute(
      'data-segment-id',
      SEG1_ID,
    );
    expect(inputByTestId('listening-calibrate-start-input').value).toBe('3.5');
    expect(scrollIntoViewSpy).not.toHaveBeenCalled();
  });

  it('switches transcript safely without scrolling to unrelated cards when onlyDifficult hides a segment', async () => {
    await seedAudioAsset(harness.adapter, AUDIO_ID, MATERIAL_ID);
    renderTeachView(harness.adapter, {
      block: makeListeningBlock({ audioAssetId: AUDIO_ID }),
      onlyDifficult: true,
      questionResults: { q1: { difficulty: 'critical' } },
    });
    const audio = await findAudioElement();
    setAudioDuration(audio, 60);

    audio.currentTime = 23;
    fireEvent.timeUpdate(audio);

    expect(screen.getByTestId('listening-segment-panel')).toHaveAttribute(
      'data-segment-id',
      SEG2_ID,
    );
    expect(screen.getByTestId('listening-transcript')).toHaveTextContent(SEG2_TRANSCRIPT);
    expect(scrollIntoViewSpy).not.toHaveBeenCalled();
  });
});

describe('fixed bottom dock', () => {
  it('docks AudioPlayerBar and ListeningSegmentTabs at the bottom and publishes/clears --lexi-bottom-dock-h', async () => {
    const rectSpy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({
        width: 1024,
        height: 144,
        top: 0,
        left: 0,
        right: 1024,
        bottom: 144,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      });
    try {
      await seedAudioAsset(harness.adapter, AUDIO_ID, MATERIAL_ID);
      const { view } = renderTeachView(harness.adapter, {
        block: makeListeningBlock({ audioAssetId: AUDIO_ID }),
      });

      const dock = screen.getByTestId('listening-bottom-dock');
      expect(dock.className).toContain('fixed');
      expect(dock.className).toContain('bottom-0');
      expect(dock).toContainElement(screen.getByTestId('audio-player'));
      expect(dock).toContainElement(screen.getByTestId('listening-segment-tabs'));
      expect(
        document.documentElement.style.getPropertyValue('--lexi-bottom-dock-h'),
      ).toBe('144px');

      view.unmount();
      expect(
        document.documentElement.style.getPropertyValue('--lexi-bottom-dock-h'),
      ).toBe('');
    } finally {
      rectSpy.mockRestore();
    }
  });
});
