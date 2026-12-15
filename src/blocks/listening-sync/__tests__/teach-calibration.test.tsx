/**
 * Prep-mode listening calibration ("边听边标界") through the teach view.
 *
 * Exercises the real audio bar + provider: marking the player's current time,
 * previewing a draft slice, persisting only the focused segment through
 * `onUpdateBlock`, validating bounds with the shared `validateSliceBounds`
 * messages, and the honest error surface for uncalibrated segments.
 */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ListeningSyncBlock } from '../types';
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
  makeListeningBlock,
  makeUncalibratedBlock,
} from './teach-fixtures';

const AUDIO_ID = 'audio-lesson-calibration';

let harness: TeachHarness;
let playback: ReturnType<typeof installMediaPlaybackStubs>;

beforeEach(() => {
  harness = createTeachHarness('teach-calibration');
  playback = installMediaPlaybackStubs();
  installObjectUrlStubs();
});

afterEach(async () => {
  cleanup();
  playback.restore();
  restoreObjectUrlStubs();
  vi.restoreAllMocks();
  await disposeTeachHarnesses();
});

function changeInput(testId: string, value: string): void {
  fireEvent.change(inputByTestId(testId), { target: { value } });
}

describe('TeachView prep calibration', () => {
  it('shows the strip only in prep mode and saves only the focused segment', async () => {
    const block = makeUncalibratedBlock();
    let persisted: ListeningSyncBlock | null = null;
    const onUpdateBlock = vi.fn(async (next: ListeningSyncBlock) => {
      persisted = next;
    });
    const { rerender } = renderTeachView(harness.adapter, {
      block,
      mode: 'teach',
      onUpdateBlock,
    });
    expect(screen.queryByTestId('listening-calibration')).toBeNull();
    expect(screen.queryByTestId('listening-audio-upload')).toBeNull();

    rerender({ mode: 'prep' });
    expect(screen.getByTestId('listening-calibration')).toBeInTheDocument();
    expect(screen.getByTestId('listening-audio-upload')).toBeInTheDocument();
    expect(inputByTestId('listening-calibrate-start-input').value).toBe('');
    expect(inputByTestId('listening-calibrate-end-input').value).toBe('');
    expect(screen.getByTestId('listening-calibrated-badge')).toHaveAttribute(
      'data-calibrated',
      'false',
    );

    // Playing an uncalibrated segment reports an error instead of faking a slice.
    fireEvent.click(buttonByTestId('listening-play-segment'));
    expect(screen.getByTestId('listening-calibration-error')).toHaveTextContent(
      '片段起止时间缺失，请先标定片段范围',
    );
    expect(playback.play).not.toHaveBeenCalled();
    expect(onUpdateBlock).not.toHaveBeenCalled();

    changeInput('listening-calibrate-start-input', '2');
    changeInput('listening-calibrate-end-input', '9');
    fireEvent.click(buttonByTestId('listening-calibrate-save'));
    await waitFor(() => expect(onUpdateBlock).toHaveBeenCalledTimes(1));

    if (persisted === null) {
      throw new Error('expected onUpdateBlock to persist the calibrated block');
    }
    const next: ListeningSyncBlock = persisted;
    expect(next.title).toBe(block.title);
    expect(next.audioAssetId).toBeUndefined();
    expect(next.segments).toHaveLength(2);
    expect(next.segments[0]).toMatchObject({
      id: SEG1_ID,
      startSec: 2,
      endSec: 9,
      calibrated: true,
    });
    // The other segment keeps its exact identity and uncalibrated bounds.
    expect(next.segments[1]).toEqual(block.segments[1]);

    // Simulate the parent persisting the update: inputs and badges follow props.
    rerender({ block: next });
    expect(screen.getByTestId('listening-calibrated-badge')).toHaveAttribute(
      'data-calibrated',
      'true',
    );
    expect(screen.getByTestId('listening-calibrated-badge')).toHaveTextContent('已校准');
    expect(screen.getByTestId('listening-segment-badge')).toHaveTextContent('00:02–00:09');
    expect(inputByTestId('listening-calibrate-start-input').value).toBe('2');
    expect(inputByTestId('listening-calibrate-end-input').value).toBe('9');
    expect(screen.queryByTestId('listening-calibration-error')).toBeNull();
  });

  it('surfaces validation errors for invalid bounds and never persists them', () => {
    const block = makeUncalibratedBlock();
    const onUpdateBlock = vi.fn();
    renderTeachView(harness.adapter, { block, mode: 'prep', onUpdateBlock });

    changeInput('listening-calibrate-start-input', '10');
    changeInput('listening-calibrate-end-input', '3');
    fireEvent.click(buttonByTestId('listening-calibrate-save'));
    expect(screen.getByTestId('listening-calibration-error')).toHaveTextContent(
      '片段结束时间必须大于开始时间',
    );
    expect(onUpdateBlock).not.toHaveBeenCalled();

    changeInput('listening-calibrate-start-input', '5');
    changeInput('listening-calibrate-end-input', '5.5');
    fireEvent.click(buttonByTestId('listening-calibrate-save'));
    expect(screen.getByTestId('listening-calibration-error')).toHaveTextContent(
      '片段时长不能少于 1 秒',
    );
    expect(onUpdateBlock).not.toHaveBeenCalled();

    changeInput('listening-calibrate-end-input', '');
    fireEvent.click(buttonByTestId('listening-calibrate-preview'));
    expect(screen.getByTestId('listening-calibration-error')).toHaveTextContent(
      '片段起止时间缺失，请先标定片段范围',
    );
    expect(playback.play).not.toHaveBeenCalled();
    expect(onUpdateBlock).not.toHaveBeenCalled();
  });

  it('stamps the player current time as start/end and previews the draft slice', async () => {
    await seedAudioAsset(harness.adapter, AUDIO_ID, MATERIAL_ID);
    const block = makeListeningBlock({ audioAssetId: AUDIO_ID });
    const onUpdateBlock = vi.fn();
    renderTeachView(harness.adapter, { block, mode: 'prep', onUpdateBlock });
    const audio = await findAudioElement();
    setAudioDuration(audio, 60);
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('当前段：Text 1');

    audio.currentTime = 7.5;
    fireEvent.click(buttonByTestId('listening-calibrate-start'));
    expect(inputByTestId('listening-calibrate-start-input').value).toBe('7.5');

    audio.currentTime = 12.25;
    fireEvent.click(buttonByTestId('listening-calibrate-end'));
    expect(inputByTestId('listening-calibrate-end-input').value).toBe('12.25');

    fireEvent.click(buttonByTestId('listening-calibrate-preview'));
    expect(playback.play).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent(
      'Text 1（00:07-00:12）',
    );
    expect(audio.currentTime).toBe(7.5);
    expect(onUpdateBlock).not.toHaveBeenCalled();

    fireEvent.click(buttonByTestId('listening-calibrate-save'));
    await waitFor(() => expect(onUpdateBlock).toHaveBeenCalledTimes(1));
    const persisted = onUpdateBlock.mock.calls[0]?.[0] as ListeningSyncBlock;
    expect(persisted.segments[0]).toMatchObject({
      id: SEG1_ID,
      startSec: 7.5,
      endSec: 12.25,
      calibrated: true,
    });
    expect(persisted.audioAssetId).toBe(AUDIO_ID);
  });

  it('plays a calibrated segment slice and reports an uncalibrated one without playback', async () => {
    await seedAudioAsset(harness.adapter, AUDIO_ID, MATERIAL_ID);
    const uncalibrated = makeUncalibratedBlock({ audioAssetId: AUDIO_ID });
    const onSpotlightJump = vi.fn();
    const { rerender } = renderTeachView(harness.adapter, {
      block: uncalibrated,
      mode: 'prep',
      onSpotlightJump,
    });
    const audio = await findAudioElement();
    setAudioDuration(audio, 60);

    fireEvent.click(buttonByTestId('listening-play-segment'));
    expect(screen.getByTestId('listening-calibration-error')).toHaveTextContent(
      '片段起止时间缺失，请先标定片段范围',
    );
    expect(playback.play).not.toHaveBeenCalled();

    // A calibrated block plays the focused segment's persisted bounds.
    const calibrated = makeListeningBlock({ audioAssetId: AUDIO_ID });
    rerender({ block: calibrated });
    audio.currentTime = 30;
    fireEvent.click(buttonByTestId('listening-play-segment'));
    expect(playback.play).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('listening-calibration-error')).toBeNull();
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent(
      'Text 1（00:00-00:12）',
    );
    expect(audio.currentTime).toBe(0);

    // A draft edit does not leak into the next segment; switching resets it.
    changeInput('listening-calibrate-start-input', '1');
    fireEvent.click(buttonByTestId('listening-locate-q3'));
    expect(onSpotlightJump).toHaveBeenCalledWith('q3', 'evidence');
    expect(inputByTestId('listening-calibrate-start-input').value).toBe('20');
    expect(inputByTestId('listening-calibrate-end-input').value).toBe('34');
    fireEvent.click(buttonByTestId('listening-play-segment'));
    expect(playback.play).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent(
      'Text 2（00:20-00:34）',
    );
    expect(audio.currentTime).toBe(20);
  });

  it('reports save failures and a missing persistence callback honestly', async () => {
    const block = makeUncalibratedBlock();
    const onUpdateBlock = vi.fn(async () => {
      throw new Error('写入失败');
    });
    const { rerender } = renderTeachView(harness.adapter, {
      block,
      mode: 'prep',
      onUpdateBlock,
    });
    changeInput('listening-calibrate-start-input', '1');
    changeInput('listening-calibrate-end-input', '4');

    fireEvent.click(buttonByTestId('listening-calibrate-save'));
    await waitFor(() =>
      expect(screen.getByTestId('listening-calibration-error')).toHaveTextContent(
        '保存标界失败，请重试',
      ),
    );
    expect(buttonByTestId('listening-calibrate-save')).not.toBeDisabled();
    expect(buttonByTestId('listening-calibrate-save')).toHaveTextContent('保存标界');
    // The draft is kept so the teacher can retry without retyping.
    expect(inputByTestId('listening-calibrate-start-input').value).toBe('1');
    expect(inputByTestId('listening-calibrate-end-input').value).toBe('4');

    rerender({ onUpdateBlock: undefined });
    fireEvent.click(buttonByTestId('listening-calibrate-save'));
    await waitFor(() =>
      expect(screen.getByTestId('listening-calibration-error')).toHaveTextContent(
        '当前讲评台不支持保存标界，请刷新页面后重试',
      ),
    );
    expect(onUpdateBlock).toHaveBeenCalledTimes(1);
  });
});
