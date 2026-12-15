/**
 * Task 07 E2E — failure paths and library deletion for listening materials.
 *
 * Real Dexie + real <App />: a failing save must keep the previous persisted
 * bounds/binding (never present a draft as saved), a failed audio replacement
 * must roll back its orphaned upload, and deleting the material must cascade
 * its `media_assets` rows while preserving long-term class memory.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import { remountOnSameDb } from './e2e-062-harness';
import { questionResults, teardownE2E, waitForLibrary } from './e2e-harness';
import {
  FIND_OPTS,
  LISTENING_CLASS_ID,
  LISTENING_MATERIAL_ID,
  SEEDED_ASSET_ID,
  audioElement,
  chooseAudioFile,
  enterPrepMode,
  installAudioEnvironment,
  listeningAudioFile,
  listeningMaterial,
  listeningResult,
  openListeningTeach,
  savedListeningBlock,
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

describe('Task 07 listening resilience', () => {
  it('reports a failed calibration save and keeps the old bounds even after a remount', async () => {
    env = installAudioEnvironment();
    db = await openListeningTeach({
      material: listeningMaterial({ seg1: { startSec: 2, endSec: 10, calibrated: false } }),
    });
    await waitForAudioElement();
    expect(screen.getByTestId('listening-segment-badge')).toHaveTextContent('00:02–00:10');
    expect(screen.getByTestId('listening-calibrated-badge')).toHaveTextContent('待标界');
    enterPrepMode();

    fireEvent.change(screen.getByTestId('listening-calibrate-start-input'), { target: { value: '3' } });
    fireEvent.change(screen.getByTestId('listening-calibrate-end-input'), { target: { value: '11' } });
    expect(screen.getByTestId('listening-calibrate-start-input')).toHaveValue(3);
    expect(screen.getByTestId('listening-calibrate-end-input')).toHaveValue(11);

    const saveSpy = vi.spyOn(db, 'saveMaterial').mockRejectedValueOnce(new Error('磁盘写入失败（测试）'));
    fireEvent.click(screen.getByTestId('listening-calibrate-save'));

    expect(await screen.findByTestId('listening-calibration-error', undefined, FIND_OPTS)).toHaveTextContent(
      '保存标界失败，请重试',
    );
    // The page-level notice surfaces the underlying persistence failure too.
    expect(await screen.findByTestId('teach-notice', undefined, FIND_OPTS)).toHaveTextContent(
      '保存失败：磁盘写入失败（测试）',
    );
    expect(saveSpy).toHaveBeenCalledTimes(1);

    // Nothing was persisted: the badge stays uncalibrated, the old bounds remain, the draft is kept.
    expect(screen.getByTestId('listening-calibrated-badge')).toHaveTextContent('待标界');
    expect(screen.getByTestId('listening-segment-badge')).toHaveTextContent('00:02–00:10');
    expect(screen.getByTestId('listening-calibrate-start-input')).toHaveValue(3);
    expect(screen.getByTestId('listening-calibrate-end-input')).toHaveValue(11);
    const afterFailure = await savedListeningBlock(db);
    expect(afterFailure.segments[0]).toMatchObject({ id: 'seg-1', startSec: 2, endSec: 10, calibrated: false });
    expect(afterFailure.audioAssetId).toBe(SEEDED_ASSET_ID);
    saveSpy.mockRestore();

    // Remounting loads the old persisted bounds — the failed draft never leaks into storage.
    db = await remountOnSameDb(db, LISTENING_MATERIAL_ID);
    await waitForAudioElement();
    expect(screen.getByTestId('listening-calibrated-badge')).toHaveTextContent('待标界');
    expect(screen.getByTestId('listening-segment-badge')).toHaveTextContent('00:02–00:10');
    enterPrepMode();
    expect(screen.getByTestId('listening-calibrate-start-input')).toHaveValue(2);
    expect(screen.getByTestId('listening-calibrate-end-input')).toHaveValue(10);
    const reloaded = await savedListeningBlock(db);
    expect(reloaded.segments[0]).toMatchObject({ id: 'seg-1', startSec: 2, endSec: 10, calibrated: false });
    expect(reloaded.audioAssetId).toBe(SEEDED_ASSET_ID);
  });

  it('rolls back an orphaned upload and keeps the previous audio usable when binding save fails', async () => {
    env = installAudioEnvironment();
    db = await openListeningTeach();
    const oldUrl = (await waitForAudioElement()).getAttribute('src');
    expect(oldUrl).toBe(env.objectUrls.created[0]);
    expect((await db.listMediaByMaterial(LISTENING_MATERIAL_ID)).map((asset) => asset.id)).toEqual([
      SEEDED_ASSET_ID,
    ]);
    enterPrepMode();

    const saveSpy = vi.spyOn(db, 'saveMaterial').mockRejectedValueOnce(new Error('磁盘写入失败（测试）'));
    await chooseAudioFile('listening-audio-upload-input', listeningAudioFile('new-take.mp3'));

    expect(await screen.findByTestId('audio-error', undefined, FIND_OPTS)).toHaveTextContent(
      '保存失败：磁盘写入失败（测试）',
    );
    expect(await screen.findByTestId('teach-notice', undefined, FIND_OPTS)).toHaveTextContent(
      '保存失败：磁盘写入失败（测试）',
    );
    expect(saveSpy).toHaveBeenCalledTimes(1);

    // The failed upload was removed; the previous asset, binding and material are untouched.
    expect((await db.listMediaByMaterial(LISTENING_MATERIAL_ID)).map((asset) => asset.id)).toEqual([
      SEEDED_ASSET_ID,
    ]);
    expect(await db.getMediaAsset(SEEDED_ASSET_ID)).toBeDefined();
    expect((await savedListeningBlock(db)).audioAssetId).toBe(SEEDED_ASSET_ID);

    // The old audio is still bound, still resolves and still plays.
    expect(audioElement().getAttribute('src')).toBe(oldUrl);
    fireEvent.click(screen.getByTestId('audio-play-toggle'));
    await waitFor(() => {
      expect(env?.playCalls()).toBe(1);
    }, FIND_OPTS);
    expect(screen.getByTestId('audio-play-toggle')).toHaveTextContent('暂停');
    expect(screen.getByTestId('audio-slice-indicator')).toHaveTextContent('当前段：Text 1');
    saveSpy.mockRestore();
  });

  it('cascades media deletion on material delete while keeping long-term memory events', async () => {
    env = installAudioEnvironment();
    db = await openListeningTeach({ results: [listeningResult('q2', '2', 'critical')] });
    await waitForAudioElement();
    fireEvent.click(screen.getByTestId('teach-back'));
    await waitForLibrary();
    expect(await db.listMediaByMaterial(LISTENING_MATERIAL_ID)).toHaveLength(1);
    expect(await questionResults(db, LISTENING_CLASS_ID, LISTENING_MATERIAL_ID)).toHaveLength(1);

    // Cancel leaves the material, its audio and its memory untouched.
    fireEvent.click(screen.getByTestId(`delete-material-${LISTENING_MATERIAL_ID}`));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('确认删除《校园广播听力》？');
    expect(dialog).toHaveTextContent('将清理该资料的媒体与批注，但保留本班长期查词与错题记忆');
    fireEvent.click(screen.getByTestId(`cancel-delete-${LISTENING_MATERIAL_ID}`));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByTestId(`material-card-${LISTENING_MATERIAL_ID}`)).toBeInTheDocument();
    expect(await db.listMediaByMaterial(LISTENING_MATERIAL_ID)).toHaveLength(1);

    // Confirm through the real inline alertdialog → storage.deleteMaterial → cascade.
    fireEvent.click(screen.getByTestId(`delete-material-${LISTENING_MATERIAL_ID}`));
    fireEvent.click(screen.getByTestId(`confirm-delete-${LISTENING_MATERIAL_ID}`));
    await waitFor(() => {
      expect(screen.queryByTestId(`material-card-${LISTENING_MATERIAL_ID}`)).toBeNull();
    }, FIND_OPTS);
    expect(await db.getMaterial(LISTENING_MATERIAL_ID)).toBeUndefined();
    expect(await db.listMediaByMaterial(LISTENING_MATERIAL_ID)).toEqual([]);
    expect(await db.getMediaAsset(SEEDED_ASSET_ID)).toBeUndefined();
    // Long-term class memory is preserved, as the dialog promised.
    expect(await questionResults(db, LISTENING_CLASS_ID, LISTENING_MATERIAL_ID)).toHaveLength(1);
    expect(screen.getByTestId('library-page')).toBeInTheDocument();
  });
});
