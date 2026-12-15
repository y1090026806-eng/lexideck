/**
 * Task 07 E2E — AI paste import → tolerant normalization → real audio upload in
 * the quick-edit workbench → save → teach stage renders the bound audio.
 *
 * Real `<App />`, real Dexie, real parser and real upload path: only Object
 * URLs / HTMLMediaElement playback primitives are stubbed (see fixtures).
 */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import {
  createClassThroughLibrary,
  createE2EAdapter,
  renderE2EApp,
  resetE2EState,
  teardownE2E,
  waitForLibrary,
  waitForTeach,
} from './e2e-harness';
import {
  FIND_OPTS,
  IMPORT_MATERIAL_ID,
  LISTENING_CLASS_NAME,
  audioElement,
  chooseAudioFile,
  installAudioEnvironment,
  listeningAudioFile,
  listeningImportJson,
  type AudioEnvironment,
} from './e2e-listening-harness';

let adapter: DexieStorageAdapter | null = null;
let audioEnv: AudioEnvironment | null = null;

beforeEach(() => {
  audioEnv = installAudioEnvironment();
  resetE2EState('/#/library');
});

afterEach(async () => {
  await teardownE2E(adapter);
  adapter = null;
  audioEnv?.uninstall();
  audioEnv = null;
});

describe('Task 07 E2E — 听力导入 → 快校上传音频 → 讲评台', () => {
  it('粘贴含 listening_sync 的 AI JSON 进入快校，上传真实音频并保存后讲评台可播放', async () => {
    const db = createE2EAdapter();
    adapter = db;
    renderE2EApp(db);
    await waitForLibrary();
    expect(await createClassThroughLibrary(db, LISTENING_CLASS_NAME, '高二')).toBeTruthy();

    fireEvent.click(screen.getByTestId('open-ai-ingest'));
    await screen.findByTestId('ingest-page', undefined, FIND_OPTS);
    fireEvent.change(screen.getByTestId('ai-raw-input'), {
      target: { value: listeningImportJson() },
    });
    fireEvent.click(screen.getByTestId('parse-ai-material'));
    await screen.findByTestId('quick-edit', undefined, FIND_OPTS);

    // Tolerant normalization: missing segment/question ids are repaired with honest warnings.
    expect(screen.getByTestId('quick-origin')).toHaveTextContent('AI 解析草稿');
    const warnings = screen.getAllByTestId(/^warning-\d+$/);
    expect(warnings).toHaveLength(3);
    expect(warnings[0]).toHaveTextContent('听力第 1 段缺少 id，已自动补全为 "seg-1"');
    expect(warnings[1]).toHaveTextContent('听力第 1 段第 1 题缺少 id，已自动补全为 "1"');
    expect(warnings[2]).toHaveTextContent('听力第 2 段第 1 题缺少 id，已自动补全为 "3"');

    // The registered listening plugin renders its real QuickEditView (not a placeholder).
    expect(screen.getByTestId('listening-edit')).toBeInTheDocument();
    expect(screen.getByTestId('material-title-input')).toHaveValue('校园广播听力（导入）');
    expect(screen.getByTestId('listening-edit-segment-seg-1')).toBeInTheDocument();
    expect(screen.getByTestId('listening-edit-segment-seg-2')).toBeInTheDocument();
    expect(screen.getByTestId('listening-edit-question-1')).toBeInTheDocument();
    expect(screen.getByTestId('listening-edit-question-3')).toBeInTheDocument();
    // Numeric number + bare-string options survived normalization.
    expect(screen.getByTestId('listening-edit-question-option-1-0')).toHaveValue(
      'A reading club.',
    );
    expect(screen.getByTestId('listening-edit-question-number-1')).toHaveValue('1');

    // Real audio upload through the real file input.
    expect(screen.getByTestId('listening-edit-audio-name')).toHaveTextContent('未绑定音频');
    expect(screen.getByTestId('listening-edit-upload-button')).toHaveTextContent('上传音频');
    await chooseAudioFile('listening-edit-upload-input', listeningAudioFile('campus-radio.mp3'));
    await waitFor(() => {
      expect(screen.getByTestId('listening-edit-audio-name')).toHaveTextContent(
        'campus-radio.mp3',
      );
    }, FIND_OPTS);
    expect(screen.getByTestId('listening-edit-upload-button')).toHaveTextContent('替换音频');

    // The upload wrote a real media_assets row; the material itself is still a draft.
    const assets = await db.listMediaByMaterial(IMPORT_MATERIAL_ID);
    expect(assets).toHaveLength(1);
    const asset = assets[0];
    if (asset === undefined) throw new Error('expected uploaded media asset');
    expect(asset.fileName).toBe('campus-radio.mp3');
    expect(asset.blob.size).toBeGreaterThan(0);
    expect(await db.getMaterial(IMPORT_MATERIAL_ID)).toBeUndefined();

    fireEvent.click(screen.getByTestId('save-and-teach'));
    await waitForTeach(IMPORT_MATERIAL_ID);

    // Persisted material: normalized ids/options + bound audioAssetId, no inline audio bytes.
    const saved = await db.getMaterial(IMPORT_MATERIAL_ID);
    if (saved === undefined) throw new Error('expected saved listening material');
    const block = saved.blocks[0];
    if (block === undefined || block.type !== 'listening_sync') {
      throw new Error('expected a persisted listening_sync block');
    }
    expect(block.audioAssetId).toBe(asset.id);
    expect(block.segments.map((segment) => segment.id)).toEqual(['seg-1', 'seg-2']);
    expect(block.segments[0]?.questions.map((question) => question.id)).toEqual(['1', 'q2']);
    expect(block.segments[1]?.questions.map((question) => question.id)).toEqual(['3', 'q4']);
    expect(block.segments[1]?.questions[0]?.options).toEqual([
      { label: 'A', text: 'Next month.' },
      { label: 'B', text: 'Next week.' },
      { label: 'C', text: 'Next year.' },
    ]);
    const serialized = JSON.stringify(saved);
    expect(serialized).not.toContain('data:audio');
    expect(serialized).not.toContain('base64');
    const storedAsset = await db.getMediaAsset(asset.id);
    expect(storedAsset?.blob.size).toBeGreaterThan(0);

    // Teach stage: AudioPlayerBar resolves the bound asset into a fresh Object URL.
    const page = await screen.findByTestId('teach-page', undefined, FIND_OPTS);
    expect(page).toHaveAttribute('data-material-id', IMPORT_MATERIAL_ID);
    expect(screen.getByTestId('audio-player')).toBeInTheDocument();
    expect(screen.queryByTestId('audio-unbound')).toBeNull();
    await waitFor(() => {
      expect(screen.getByTestId('audio-element')).toBeInTheDocument();
    }, FIND_OPTS);
    expect(audioElement().getAttribute('src')).toBe(audioEnv?.objectUrls.created[0]);
    expect(screen.getByTestId('audio-current-time')).toHaveTextContent('00:00');
    expect(screen.getByTestId('listening-teach')).toHaveAttribute('data-mode', 'teach');
    expect(screen.getByTestId('listening-transcript')).toHaveTextContent(
      'Welcome to our school radio.',
    );
    expect(screen.getByTestId('listening-segment-tab-seg-1')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByTestId('listening-segment-tab-seg-2')).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    // All 4 questions are visible; no answer/analysis text leaks before revealing.
    for (const questionId of ['1', 'q2', '3', 'q4']) {
      expect(screen.getByTestId(`listening-question-${questionId}`)).toBeInTheDocument();
      expect(screen.queryByTestId(`listening-answer-${questionId}`)).toBeNull();
    }
  });

  it('放弃草稿时清理未保存的音频资产，不留下永久孤儿', async () => {
    const db = createE2EAdapter();
    adapter = db;
    renderE2EApp(db);
    await waitForLibrary();
    expect(await createClassThroughLibrary(db, LISTENING_CLASS_NAME, '高二')).toBeTruthy();

    fireEvent.click(screen.getByTestId('open-ai-ingest'));
    await screen.findByTestId('ingest-page', undefined, FIND_OPTS);
    fireEvent.change(screen.getByTestId('ai-raw-input'), {
      target: { value: listeningImportJson() },
    });
    fireEvent.click(screen.getByTestId('parse-ai-material'));
    await screen.findByTestId('quick-edit', undefined, FIND_OPTS);

    await chooseAudioFile('listening-edit-upload-input', listeningAudioFile('orphan.mp3'));
    await waitFor(() => {
      expect(screen.getByTestId('listening-edit-audio-name')).toHaveTextContent('orphan.mp3');
    }, FIND_OPTS);
    expect(await db.listMediaByMaterial(IMPORT_MATERIAL_ID)).toHaveLength(1);

    // 草稿保存前取消：音频资产与草稿占位不得永久残留。
    fireEvent.click(screen.getByTestId('quick-cancel'));
    await waitForLibrary();
    await waitFor(async () => {
      expect(await db.listMediaByMaterial(IMPORT_MATERIAL_ID)).toHaveLength(0);
    }, FIND_OPTS);
    expect(await db.getMaterial(IMPORT_MATERIAL_ID)).toBeUndefined();

    // 再次进入导入台应回到初始输入态，不残留旧草稿。
    fireEvent.click(screen.getByTestId('open-ai-ingest'));
    await screen.findByTestId('ingest-page', undefined, FIND_OPTS);
    expect(screen.queryByTestId('quick-edit')).toBeNull();
  });
});
