import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
import type { Harness } from '../../../storage/__tests__/helpers';
import type { IStorageAdapter } from '../../../storage/adapter';
import { exportLibraryZip, importLibraryZip } from '../zip-backup';

/** Delegates to `inner` but throws on the Nth call of `method` (1-based). */
function failingAdapter(
  inner: IStorageAdapter,
  method: keyof IStorageAdapter,
  failOnCall: number,
): IStorageAdapter {
  let calls = 0;
  return new Proxy(inner, {
    get(target, property, receiver) {
      const value: unknown = Reflect.get(target, property, receiver);
      if (typeof value !== 'function') return value;
      const bound = (value as (...args: unknown[]) => unknown).bind(target);
      if (property !== method) return bound;
      return async (...args: unknown[]) => {
        calls += 1;
        if (calls === failOnCall) throw new Error('QuotaExceededError');
        return bound(...args);
      };
    },
  });
}

async function snapshotState(adapter: IStorageAdapter): Promise<string> {
  const classes = await adapter.listClasses();
  const materials = await adapter.listMaterials();
  const events = await adapter.queryMemoryEvents({});
  const media = await adapter.getMediaAsset('asset-1');
  return JSON.stringify({
    classes,
    materials,
    events,
    media: media === undefined ? null : { id: media.id, size: media.size },
  });
}

const AUDIO_BYTES = new Uint8Array([0, 1, 2, 127, 128, 253, 254, 255]);

function createStorageStub(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(key) {
      return data.get(key) ?? null;
    },
    key(index) {
      return Array.from(data.keys())[index] ?? null;
    },
    removeItem(key) {
      data.delete(key);
    },
    setItem(key, value) {
      data.set(key, value);
    },
  };
}

function listeningMaterial(id: string, title: string, assetId: string): Material {
  return materialFixture(id, {
    title,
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
            endSec: 3,
            transcriptEn: 'The students discussed the project.',
            questions: [],
          },
        ],
      }),
    ],
  });
}

function readOnlyMaterial(id: string, title: string): Material {
  return materialFixture(id, { title, blocks: [] });
}

async function seedSource(harness: Harness): Promise<void> {
  const adapter = harness.adapter;
  await adapter.saveClass(classProfileFixture('class-a', { name: '高一(1)班' }));
  await adapter.saveClass(classProfileFixture('class-b', { name: '高一(2)班' }));
  await adapter.saveMaterial(readOnlyMaterial('material-a', '阅读卷一'));
  await adapter.saveMaterial(listeningMaterial('material-b', '听力卷二', 'asset-1'));
  await adapter.saveMediaAsset(
    mediaFixture('asset-1', 'material-b', 1_700_000_000_000, new Blob([AUDIO_BYTES], { type: 'audio/mpeg' })),
  );
  await adapter.saveMediaAsset(
    mediaFixture('asset-unused', 'material-a', 1_700_000_000_000, new Blob(['unused'], { type: 'audio/mpeg' })),
  );
  await adapter.appendMemoryEvent(
    wordLookupEvent('event-1', 'class-a', 'material-a', 1_700_000_000_001, {
      word: 'observed',
      lemma: 'observe',
      sentence: 'We observed the birds.',
      contextMeaning: '观察到',
      flaggedAsTricky: true,
    }),
  );
  await adapter.appendMemoryEvent(
    savedSentenceEvent('event-2', 'class-b', 'material-b', 1_700_000_000_002, {
      sentence: 'Not until the speech ended did he relax.',
      zh: '直到演讲结束他才放松下来。',
    }),
  );
  await adapter.upsertQuestionResult(
    questionResultEvent('event-3', 'class-a', 'material-b', 1_700_000_000_003, {
      knowledgeTag: 'listening_detail',
      difficulty: 'warning',
      accuracyRate: 55,
    }),
  );
}

async function readZipText(zip: JSZip, name: string): Promise<string> {
  const entry = zip.file(name);
  if (entry === null) throw new Error(`测试压缩包缺少 ${name}`);
  return entry.async('string');
}

describe('zip backup', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorageStub());
  });

  afterEach(async () => {
    await disposeHarnesses();
    vi.unstubAllGlobals();
  });

  it('exports manifest, db and audio entries without any API key', async () => {
    const harness = createHarness('backup-export');
    await seedSource(harness);
    localStorage.setItem(
      'lexideck.byok.config',
      JSON.stringify({ baseUrl: 'https://api.example.com/v1', apiKey: 'sk-secret-test-key' }),
    );

    const result = await exportLibraryZip(harness.adapter);

    expect(result.filename).toMatch(/^lexideck-backup-\d{8}\.zip$/);
    expect(result.stats).toEqual({
      classes: 2,
      materials: 2,
      memoryEvents: 3,
      mediaAssets: 1,
    });
    const zip = await JSZip.loadAsync(await result.blob.arrayBuffer());
    expect(zip.file('manifest.json')).not.toBeNull();
    expect(zip.file('db.json')).not.toBeNull();
    expect(zip.file('media/asset-1')).not.toBeNull();
    expect(zip.file('media/asset-unused')).toBeNull();

    const manifest = JSON.parse(await readZipText(zip, 'manifest.json')) as {
      formatVersion: number;
      exportedAt: string;
      counts: Record<string, number>;
    };
    expect(manifest.formatVersion).toBe(1);
    expect(manifest.exportedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(manifest.counts).toEqual({
      classes: 2,
      materials: 2,
      memoryEvents: 3,
      mediaAssets: 1,
    });

    const dbText = await readZipText(zip, 'db.json');
    const db = JSON.parse(dbText) as {
      classes: unknown[];
      materials: unknown[];
      memoryEvents: unknown[];
      mediaMeta: unknown[];
    };
    expect(db.classes).toHaveLength(2);
    expect(db.materials).toHaveLength(2);
    expect(db.memoryEvents).toHaveLength(3);
    expect(db.mediaMeta).toHaveLength(1);
    expect(dbText).not.toContain('sk-secret-test-key');
    expect(dbText).not.toContain('apiKey');
    expect(Object.keys(zip.files).some((name) => name.toLowerCase().includes('byok'))).toBe(
      false,
    );
  });

  it('round-trips classes, materials, memory events and audio bytes into an empty database', async () => {
    const source = createHarness('backup-round-trip-source');
    await seedSource(source);
    const result = await exportLibraryZip(source.adapter);

    const target = createHarness('backup-round-trip-target');
    const file = new File([result.blob], result.filename, { type: 'application/zip' });
    const summary = await importLibraryZip(target.adapter, file);

    expect(summary).toEqual({
      classes: 2,
      materials: 2,
      memoryEvents: 3,
      mediaAssets: 1,
      skipped: [],
      warnings: [],
    });
    const classes = await target.adapter.listClasses();
    expect(classes.map((item) => [item.id, item.name])).toEqual([
      ['class-a', '高一(1)班'],
      ['class-b', '高一(2)班'],
    ]);
    const materials = await target.adapter.listMaterials();
    expect(materials.map((item) => [item.id, item.title])).toEqual([
      ['material-a', '阅读卷一'],
      ['material-b', '听力卷二'],
    ]);
    const eventsA = await target.adapter.queryMemoryEvents({ classId: 'class-a' });
    const eventsB = await target.adapter.queryMemoryEvents({ classId: 'class-b' });
    expect(eventsA.map((item) => item.id).sort()).toEqual(['event-1', 'event-3']);
    expect(eventsB.map((item) => item.id)).toEqual(['event-2']);
    const lookup = eventsA.find((event) => event.type === 'WORD_LOOKUP');
    expect(lookup).toMatchObject({
      lemma: 'observe',
      flaggedAsTricky: true,
      contextMeaning: '观察到',
    });
    const resultEvent = eventsA.find((event) => event.type === 'QUESTION_RESULT');
    expect(resultEvent).toMatchObject({
      knowledgeTag: 'listening_detail',
      difficulty: 'warning',
      accuracyRate: 55,
    });
    const restoredMedia = await target.adapter.getMediaAsset('asset-1');
    expect(restoredMedia).toBeDefined();
    if (restoredMedia === undefined) return;
    expect(restoredMedia.mimeType).toBe('audio/mpeg');
    expect(restoredMedia.fileName).toBe('asset-1.mp3');
    expect(restoredMedia.size).toBe(AUDIO_BYTES.byteLength);
    expect(Array.from(new Uint8Array(await restoredMedia.blob.arrayBuffer()))).toEqual(
      Array.from(AUDIO_BYTES),
    );
  });

  it('merges records by id, overwrites conflicts and keeps unrelated local data', async () => {
    const source = createHarness('backup-merge-source');
    await source.adapter.saveClass(classProfileFixture('class-shared', { name: '备份班级' }));
    await source.adapter.saveClass(classProfileFixture('class-remote', { name: '远端班级' }));
    await source.adapter.saveMaterial(readOnlyMaterial('material-shared', '备份资料'));
    await source.adapter.saveMaterial(readOnlyMaterial('material-remote', '远端资料'));
    await source.adapter.appendMemoryEvent(
      wordLookupEvent('event-remote', 'class-remote', 'material-remote', 1_700_000_000_000),
    );
    const result = await exportLibraryZip(source.adapter);

    const target = createHarness('backup-merge-target');
    await target.adapter.saveClass(classProfileFixture('class-shared', { name: '本地班级' }));
    await target.adapter.saveClass(classProfileFixture('class-local', { name: '本机班级' }));
    await target.adapter.saveMaterial(readOnlyMaterial('material-shared', '本地资料'));
    await target.adapter.saveMaterial(readOnlyMaterial('material-local', '本机资料'));
    await target.adapter.appendMemoryEvent(
      savedSentenceEvent('event-local', 'class-local', 'material-local', 1_700_000_000_000),
    );

    const summary = await importLibraryZip(
      target.adapter,
      new File([result.blob], result.filename, { type: 'application/zip' }),
    );

    expect(summary.skipped).toEqual([]);
    expect(summary.classes).toBe(2);
    expect(summary.materials).toBe(2);
    expect(summary.memoryEvents).toBe(1);
    const classes = await target.adapter.listClasses();
    expect(classes.find((item) => item.id === 'class-shared')?.name).toBe('备份班级');
    expect(classes.find((item) => item.id === 'class-remote')?.name).toBe('远端班级');
    expect(classes.find((item) => item.id === 'class-local')?.name).toBe('本机班级');
    const materials = await target.adapter.listMaterials();
    expect(materials.find((item) => item.id === 'material-shared')?.title).toBe('备份资料');
    expect(materials.find((item) => item.id === 'material-remote')?.title).toBe('远端资料');
    expect(materials.find((item) => item.id === 'material-local')?.title).toBe('本机资料');
    const events = await target.adapter.queryMemoryEvents({});
    expect(events.map((event) => event.id).sort()).toEqual(['event-local', 'event-remote']);
  });

  it('rejects broken archives and unsupported manifests with clear errors', async () => {
    const target = createHarness('backup-invalid');
    await expect(
      importLibraryZip(
        target.adapter,
        new File([new Uint8Array([1, 2, 3])], 'broken.zip', { type: 'application/zip' }),
      ),
    ).rejects.toThrow('无法读取该 .zip 备份文件');

    const noManifest = new JSZip();
    noManifest.file('db.json', JSON.stringify({}));
    const noManifestBlob = await noManifest.generateAsync({ type: 'blob' });
    await expect(
      importLibraryZip(
        target.adapter,
        new File([noManifestBlob], 'no-manifest.zip', { type: 'application/zip' }),
      ),
    ).rejects.toThrow('缺少 manifest.json');

    const future = new JSZip();
    future.file(
      'manifest.json',
      JSON.stringify({
        formatVersion: 2,
        exportedAt: new Date().toISOString(),
        counts: { classes: 0, materials: 0, memoryEvents: 0, mediaAssets: 0 },
      }),
    );
    future.file(
      'db.json',
      JSON.stringify({ classes: [], materials: [], memoryEvents: [], mediaMeta: [] }),
    );
    const futureBlob = await future.generateAsync({ type: 'blob' });
    await expect(
      importLibraryZip(
        target.adapter,
        new File([futureBlob], 'future.zip', { type: 'application/zip' }),
      ),
    ).rejects.toThrow('格式无效或版本不受支持');
  });

  it('exports memory events whose class profile was deleted (long-term assets)', async () => {
    const harness = createHarness('backup-orphan-events');
    await seedSource(harness);
    await harness.adapter.deleteClass('class-b');

    const result = await exportLibraryZip(harness.adapter);

    expect(result.stats.classes).toBe(1);
    expect(result.stats.memoryEvents).toBe(3);
    const zip = await JSZip.loadAsync(await result.blob.arrayBuffer());
    const db = JSON.parse(await readZipText(zip, 'db.json')) as { memoryEvents: { id: string }[] };
    expect(db.memoryEvents.map((event) => event.id).sort()).toEqual(['event-1', 'event-2', 'event-3']);
  });

  it('skips invalid records during validation without writing them, and imports the rest', async () => {
    const source = createHarness('backup-invalid-record-source');
    await seedSource(source);
    const exported = await exportLibraryZip(source.adapter);
    const zip = await JSZip.loadAsync(await exported.blob.arrayBuffer());
    const db = JSON.parse(await readZipText(zip, 'db.json')) as {
      classes: unknown[];
      materials: unknown[];
    };
    db.materials.push({ id: 'material-broken', title: 42 });
    zip.file('db.json', JSON.stringify(db));
    const blob = await zip.generateAsync({ type: 'blob' });

    const target = createHarness('backup-invalid-record-target');
    const summary = await importLibraryZip(target.adapter, new File([blob], 'x.zip'));

    expect(summary.materials).toBe(2);
    expect(summary.skipped).toHaveLength(1);
    expect(summary.skipped[0]).toContain('资料 material-broken');
    expect(await target.adapter.getMaterial('material-broken')).toBeUndefined();
  });

  it('rolls back every write when storage fails mid-import, restoring the exact prior state', async () => {
    const source = createHarness('backup-rollback-source');
    await seedSource(source);
    await source.adapter.saveClass(classProfileFixture('class-a', { name: '备份里的名字' }));
    await source.adapter.appendMemoryEvent(
      savedSentenceEvent('event-4', 'class-a', 'material-a', 1_700_000_000_004),
    );
    const exported = await exportLibraryZip(source.adapter);

    const target = createHarness('backup-rollback-target');
    await target.adapter.saveClass(classProfileFixture('class-a', { name: '本机名字' }));
    await target.adapter.saveMaterial(readOnlyMaterial('material-a', '本机阅读卷'));
    await target.adapter.saveMaterial(readOnlyMaterial('material-local', '本机独有'));
    await target.adapter.upsertQuestionResult(
      questionResultEvent('local-qr', 'class-a', 'material-b', 1_600_000_000_000, {
        knowledgeTag: 'listening_detail',
        difficulty: 'critical',
        accuracyRate: 20,
      }),
    );
    await target.adapter.appendMemoryEvent(
      savedSentenceEvent('event-local', 'class-a', 'material-local', 1_600_000_000_001),
    );
    const before = await snapshotState(target.adapter);

    // Fail on the 3rd append (event-4): classes, materials, audio, event-1,
    // event-2 and the natural-key QUESTION_RESULT overwrite are already persisted.
    const flaky = failingAdapter(target.adapter, 'appendMemoryEvent', 3);
    await expect(
      importLibraryZip(flaky, new File([exported.blob], exported.filename)),
    ).rejects.toThrow('已撤销本次导入');

    expect(await snapshotState(target.adapter)).toBe(before);
    expect(await target.adapter.getMaterial('material-b')).toBeUndefined();
    expect(await target.adapter.getMediaAsset('asset-1')).toBeUndefined();
  });

  it('cancels before writing anything when the local library cannot be read', async () => {
    const source = createHarness('backup-journal-source');
    await seedSource(source);
    const exported = await exportLibraryZip(source.adapter);

    const target = createHarness('backup-journal-target');
    const before = await snapshotState(target.adapter);
    const unreadable = failingAdapter(target.adapter, 'queryMemoryEvents', 1);
    await expect(
      importLibraryZip(unreadable, new File([exported.blob], exported.filename)),
    ).rejects.toThrow('未写入任何数据');
    expect(await snapshotState(target.adapter)).toBe(before);
  });
});
