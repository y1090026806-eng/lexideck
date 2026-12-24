import { afterEach, describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { BlockSchema } from '../../../schema';
import type { Material } from '../../../schema';
import {
  classProfileFixture,
  createHarness,
  disposeHarnesses,
  materialFixture,
  mediaFixture,
  questionResultEvent,
  savedSentenceEvent,
  wordLookupEvent,
} from '../../../storage/__tests__/helpers';
import { exportLibraryZip } from '../zip-backup';
import {
  exportLessonPackZip,
  exportMemorySyncZip,
  inspectBackupZip,
  smartImportBackupZip,
} from '../sync-pack';

const AUDIO_BYTES = new Uint8Array([10, 20, 30, 40, 50]);

function listeningMaterial(id: string, title: string, assetId: string, updatedAt: number): Material {
  return materialFixture(id, {
    title,
    updatedAt,
    blocks: [
      BlockSchema.parse({
        id: `${id}-listening`,
        title: '听力',
        type: 'listening_sync',
        audioAssetId: assetId,
        segments: [
          {
            id: `${id}-s1`,
            label: 'S1',
            startSec: 0,
            endSec: 5,
            transcriptEn: 'Hello classroom.',
            questions: [],
          },
        ],
      }),
    ],
  });
}

describe('sync-pack and smart merge', () => {
  afterEach(async () => {
    await disposeHarnesses();
  });

  it('exports a lesson pack with only selected materials, referenced audio, and class memory', async () => {
    const source = createHarness('sync-lesson-src');
    await source.adapter.saveClass(classProfileFixture('class-1', { name: '高一(1)班' }));
    await source.adapter.saveClass(classProfileFixture('class-2', { name: '高一(2)班' }));
    await source.adapter.saveMaterial(listeningMaterial('mat-1', '今日听力', 'audio-1', 1000));
    await source.adapter.saveMaterial(listeningMaterial('mat-2', '下周听力', 'audio-2', 1000));
    await source.adapter.saveMediaAsset(
      mediaFixture('audio-1', 'mat-1', 1000, new Blob([AUDIO_BYTES], { type: 'audio/mpeg' })),
    );
    await source.adapter.saveMediaAsset(
      mediaFixture('audio-2', 'mat-2', 1000, new Blob([new Uint8Array([1, 2])], { type: 'audio/mpeg' })),
    );
    await source.adapter.appendMemoryEvent(
      wordLookupEvent('ev-c1', 'class-1', 'mat-old', 900, { word: 'keen', lemma: 'keen' }),
    );
    await source.adapter.appendMemoryEvent(
      wordLookupEvent('ev-c2', 'class-2', 'mat-old', 900, { word: 'vivid', lemma: 'vivid' }),
    );

    const result = await exportLessonPackZip(source.adapter, {
      materialIds: ['mat-1'],
      classIds: ['class-1'],
    });
    expect(result.filename).toMatch(/^lexideck-lesson-\d{8}\.zip$/);
    expect(result.stats).toEqual({
      classes: 1,
      materials: 1,
      memoryEvents: 1,
      mediaAssets: 1,
    });

    const zip = await JSZip.loadAsync(await result.blob.arrayBuffer());
    const manifest = JSON.parse(await zip.file('manifest.json')!.async('string')) as {
      packType?: string;
    };
    expect(manifest.packType).toBe('lesson');
    expect(zip.file('media/audio-1')).not.toBeNull();
    expect(zip.file('media/audio-2')).toBeNull();
  });

  it('exports a lightweight memory sync pack filtered by timestamp', async () => {
    const source = createHarness('sync-memory-src');
    await source.adapter.saveClass(classProfileFixture('class-1', { name: '高一(1)班' }));
    await source.adapter.saveMaterial(materialFixture('mat-1', { title: '资料一', updatedAt: 5000 }));
    await source.adapter.appendMemoryEvent(
      wordLookupEvent('ev-old', 'class-1', 'mat-1', 1000, { word: 'old', lemma: 'old' }),
    );
    await source.adapter.appendMemoryEvent(
      wordLookupEvent('ev-new', 'class-1', 'mat-1', 5000, { word: 'fresh', lemma: 'fresh' }),
    );

    const result = await exportMemorySyncZip(source.adapter, { since: 3000 });
    expect(result.filename).toMatch(/^lexideck-classlog-\d{8}\.zip$/);
    expect(result.stats).toEqual({
      classes: 1,
      materials: 0,
      memoryEvents: 1,
      mediaAssets: 0,
    });
  });

  it('detects conflicts and preserves newer local materials by default while uniting memory events', async () => {
    const incomingDb = createHarness('sync-conflict-in');
    await incomingDb.adapter.saveClass(classProfileFixture('class-1', { name: '高一(1)班' }));
    await incomingDb.adapter.saveMaterial(
      materialFixture('mat-conflict', { title: '旧版备课', updatedAt: 2000 }),
    );
    await incomingDb.adapter.saveMaterial(
      materialFixture('mat-update', { title: '更新后备课', updatedAt: 5000 }),
    );
    await incomingDb.adapter.saveMaterial(
      materialFixture('mat-added', { title: '新增资料', updatedAt: 5000 }),
    );
    await incomingDb.adapter.appendMemoryEvent(
      savedSentenceEvent('ev-room2', 'class-1', 'mat-conflict', 4000, {
        sentence: 'From classroom 2.',
      }),
    );
    await incomingDb.adapter.upsertQuestionResult(
      questionResultEvent('qr-old', 'class-1', 'mat-conflict', 1500, {
        difficulty: 'mastered',
      }),
    );
    const exported = await exportLibraryZip(incomingDb.adapter);
    const file = new File([exported.blob], exported.filename, { type: 'application/zip' });

    const localDb = createHarness('sync-conflict-local');
    await localDb.adapter.saveClass(classProfileFixture('class-1', { name: '高一(1)班' }));
    await localDb.adapter.saveMaterial(
      materialFixture('mat-conflict', { title: '本机最新备课', updatedAt: 4000 }),
    );
    await localDb.adapter.saveMaterial(
      materialFixture('mat-update', { title: '本机较旧备课', updatedAt: 2000 }),
    );
    await localDb.adapter.appendMemoryEvent(
      savedSentenceEvent('ev-room1', 'class-1', 'mat-conflict', 3000, {
        sentence: 'From classroom 1.',
      }),
    );
    await localDb.adapter.upsertQuestionResult(
      questionResultEvent('qr-new', 'class-1', 'mat-conflict', 3500, {
        difficulty: 'critical',
      }),
    );

    const inspect = await inspectBackupZip(localDb.adapter, file);
    expect(inspect.packType).toBe('full');
    expect(inspect.materials.added.map((m) => m.id)).toEqual(['mat-added']);
    expect(inspect.materials.updated.map((m) => m.id)).toEqual(['mat-update']);
    expect(inspect.materials.conflicts).toHaveLength(1);
    expect(inspect.materials.conflicts[0]).toMatchObject({
      id: 'mat-conflict',
      localTitle: '本机最新备课',
      title: '旧版备课',
    });
    expect(inspect.memoryEvents).toEqual({
      added: 1,
      updated: 0,
      keptLocalNewer: 1,
      unchanged: 0,
    });

    const summary = await smartImportBackupZip(localDb.adapter, file, {
      conflictStrategy: 'keep-newer',
    });
    expect(summary.materialsAdded).toBe(1);
    expect(summary.materialsUpdated).toBe(1);
    expect(summary.materialsKeptLocal).toBe(1);
    expect(summary.memoryAdded).toBe(1);
    expect(summary.memoryKeptLocal).toBe(1);

    expect((await localDb.adapter.getMaterial('mat-conflict'))?.title).toBe('本机最新备课');
    expect((await localDb.adapter.getMaterial('mat-update'))?.title).toBe('更新后备课');
    expect((await localDb.adapter.getMaterial('mat-added'))?.title).toBe('新增资料');
    const events = await localDb.adapter.queryMemoryEvents({ classId: 'class-1' });
    expect(events.filter((e) => e.type === 'SAVED_SENTENCE').map((e) => e.id).sort()).toEqual([
      'ev-room1',
      'ev-room2',
    ]);
    const qr = events.find((e) => e.type === 'QUESTION_RESULT');
    expect(qr?.type === 'QUESTION_RESULT' ? qr.difficulty : undefined).toBe('critical');
  });

  it('honors explicit per-material overwrite decision during smart import', async () => {
    const incomingDb = createHarness('sync-override-in');
    await incomingDb.adapter.saveMaterial(
      materialFixture('mat-1', { title: '强制覆盖版', updatedAt: 1000 }),
    );
    const exported = await exportLibraryZip(incomingDb.adapter);
    const file = new File([exported.blob], exported.filename, { type: 'application/zip' });

    const localDb = createHarness('sync-override-local');
    await localDb.adapter.saveMaterial(
      materialFixture('mat-1', { title: '本机新版', updatedAt: 5000 }),
    );

    const summary = await smartImportBackupZip(localDb.adapter, file, {
      materialDecisions: { 'mat-1': 'use-incoming' },
    });
    expect(summary.materialsUpdated).toBe(1);
    expect(summary.materialsKeptLocal).toBe(0);
    expect((await localDb.adapter.getMaterial('mat-1'))?.title).toBe('强制覆盖版');
  });
});
