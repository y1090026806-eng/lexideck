import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { ClassProfileSchema } from '../../schema/memory';
import {
  T0,
  annotationEvent,
  asClassProfile,
  classProfileFixture,
  countRows,
  createHarness,
  disposeHarnesses,
  legacyRecord,
  materialFixture,
  mediaFixture,
  putRaw,
  questionResultEvent,
  savedSentenceEvent,
  wordLookupEvent,
} from './helpers';

afterEach(disposeHarnesses);

describe('blueprint class methods: saveClass / listClasses / deleteClass', () => {
  it('saves classes, stamps schemaVersion 1 and lists them chronologically', async () => {
    const h = createHarness('bp-classes');
    const { adapter } = h;
    const legacy = legacyRecord(
      classProfileFixture('c-legacy', { name: '旧班级', createdAt: T0 + 100 }),
    );
    expect(legacy).not.toHaveProperty('schemaVersion');

    await adapter.saveClass(classProfileFixture('c-late', { createdAt: T0 + 300 }));
    await adapter.saveClass(asClassProfile(legacy));
    await adapter.saveClass(
      classProfileFixture('c-tie-b', { createdAt: T0 + 200 }),
    );
    await adapter.saveClass(
      classProfileFixture('c-tie-a', { createdAt: T0 + 200 }),
    );

    // Input is not mutated by the migration/stamp.
    expect(legacy).not.toHaveProperty('schemaVersion');

    const classes = await adapter.listClasses();
    expect(classes.map((item) => item.id)).toEqual([
      'c-legacy',
      'c-tie-a',
      'c-tie-b',
      'c-late',
    ]);
    for (const profile of classes) {
      expect(profile.schemaVersion).toBe(1);
      expect(ClassProfileSchema.parse(profile)).toEqual(profile);
    }
    expect(classes[0]).toEqual({
      ...classProfileFixture('c-legacy', { name: '旧班级', createdAt: T0 + 100 }),
      schemaVersion: 1,
    });

    // Saving an existing id overwrites in place rather than duplicating.
    await adapter.saveClass(
      classProfileFixture('c-legacy', { name: '改名班级', createdAt: T0 + 100 }),
    );
    expect(await countRows(h, 'class_profiles')).toBe(4);
    const renamed = (await adapter.listClasses()).find((item) => item.id === 'c-legacy');
    expect(renamed?.name).toBe('改名班级');
  });

  it('deleteClass removes only the class profile and leaves all memory events', async () => {
    const h = createHarness('bp-delete-class');
    const { adapter } = h;
    await adapter.saveClass(classProfileFixture('c-1', { createdAt: T0 }));
    await adapter.saveClass(classProfileFixture('c-2', { createdAt: T0 + 1 }));

    await adapter.appendMemoryEvent(wordLookupEvent('e-word', 'c-1', 'm-1', T0 + 10));
    await adapter.appendMemoryEvent(
      questionResultEvent('e-question', 'c-1', 'm-1', T0 + 20),
    );
    await adapter.appendMemoryEvent(
      savedSentenceEvent('e-sentence', 'c-1', 'm-1', T0 + 30),
    );
    await adapter.appendMemoryEvent(
      annotationEvent('e-annotation', 'c-1', 'm-1', T0 + 40),
    );
    await adapter.appendMemoryEvent(wordLookupEvent('e-other', 'c-2', 'm-2', T0 + 50));

    await adapter.deleteClass('c-1');

    expect((await adapter.listClasses()).map((item) => item.id)).toEqual(['c-2']);
    expect(await countRows(h, 'class_profiles')).toBe(1);
    const c1Events = await adapter.queryMemoryEvents({ classId: 'c-1' });
    expect(c1Events.map((event) => event.id)).toEqual([
      'e-word',
      'e-question',
      'e-sentence',
      'e-annotation',
    ]);
    expect(
      (await adapter.queryMemoryEvents({ classId: 'c-2' })).map((event) => event.id),
    ).toEqual(['e-other']);
    expect(await countRows(h, 'memory_events')).toBe(5);

    // Deleting a missing class is a safe no-op.
    await expect(adapter.deleteClass('does-not-exist')).resolves.toBeUndefined();
    expect((await adapter.listClasses()).map((item) => item.id)).toEqual(['c-2']);
    expect(await countRows(h, 'memory_events')).toBe(5);
  });

  it('keeps the legacy class aliases as delegates of the blueprint methods', async () => {
    const h = createHarness('bp-class-aliases');
    const { adapter } = h;
    await adapter.saveClassProfile(classProfileFixture('c-1', { createdAt: T0 + 5 }));

    expect(await adapter.listClassProfiles()).toEqual(await adapter.listClasses());
    expect(await adapter.getClassProfile('c-1')).toEqual(
      (await adapter.listClasses())[0],
    );

    await adapter.deleteClassProfile('c-1');
    expect(await adapter.listClasses()).toEqual([]);
    expect(await adapter.getClassProfile('c-1')).toBeUndefined();
  });
});

describe('blueprint media method: listMediaByMaterial', () => {
  it('filters by materialId and orders by createdAt asc, then id asc', async () => {
    const h = createHarness('bp-media-list');
    const { adapter } = h;
    const blob = (): Blob => new Blob(['audio'], { type: 'audio/mpeg' });
    await adapter.saveMediaAsset(mediaFixture('m-late', 'm-1', T0 + 300, blob()));
    await adapter.saveMediaAsset(mediaFixture('m-tie-b', 'm-1', T0 + 200, blob()));
    await adapter.saveMediaAsset(mediaFixture('other', 'm-2', T0 + 50, blob()));
    await adapter.saveMediaAsset(mediaFixture('m-tie-a', 'm-1', T0 + 200, blob()));
    await adapter.saveMediaAsset(mediaFixture('m-early', 'm-1', T0 + 100, blob()));

    const listed = await adapter.listMediaByMaterial('m-1');
    expect(listed.map((item) => item.id)).toEqual([
      'm-early',
      'm-tie-a',
      'm-tie-b',
      'm-late',
    ]);
    expect((await adapter.listMediaByMaterial('m-2')).map((item) => item.id)).toEqual([
      'other',
    ]);
    expect(await adapter.listMediaByMaterial('m-unknown')).toEqual([]);
    for (const item of listed) {
      expect(item.materialId).toBe('m-1');
      expect(item.schemaVersion).toBe(1);
      expect(item.blob.size).toBeGreaterThan(0);
    }

    // The legacy alias returns the same ordered list.
    expect(await adapter.listMediaAssets('m-1')).toEqual(listed);

    // Deleting one asset updates the listing without touching the others.
    await adapter.deleteMediaAsset('m-tie-a');
    expect((await adapter.listMediaByMaterial('m-1')).map((item) => item.id)).toEqual([
      'm-early',
      'm-tie-b',
      'm-late',
    ]);
  });
});

describe('blueprint memory method: deleteMemoryEvent', () => {
  it('removes exactly one event and leaves every other row untouched', async () => {
    const h = createHarness('bp-delete-event');
    const { adapter } = h;
    await adapter.saveMaterial(materialFixture('m-1'));
    await adapter.saveMaterial(materialFixture('m-2'));
    await adapter.saveMediaAsset(mediaFixture('media-1', 'm-1', T0));
    await adapter.appendMemoryEvent(wordLookupEvent('e-word-1', 'c-1', 'm-1', T0 + 1));
    await adapter.appendMemoryEvent(wordLookupEvent('e-word-2', 'c-1', 'm-1', T0 + 2));
    await adapter.appendMemoryEvent(
      questionResultEvent('e-question', 'c-1', 'm-1', T0 + 3),
    );
    await adapter.appendMemoryEvent(
      savedSentenceEvent('e-sentence', 'c-1', 'm-1', T0 + 4),
    );
    await adapter.appendMemoryEvent(
      annotationEvent('e-annotation', 'c-1', 'm-1', T0 + 5),
    );
    await adapter.appendMemoryEvent(wordLookupEvent('e-other', 'c-1', 'm-2', T0 + 6));

    await adapter.deleteMemoryEvent('e-word-1');

    expect((await adapter.queryMemoryEvents({})).map((event) => event.id)).toEqual([
      'e-word-2',
      'e-question',
      'e-sentence',
      'e-annotation',
      'e-other',
    ]);
    expect(
      (await adapter.queryMemoryEvents({ materialId: 'm-1' })).map((event) => event.id),
    ).toEqual(['e-word-2', 'e-question', 'e-sentence', 'e-annotation']);
    expect(await countRows(h, 'memory_events')).toBe(5);
    // Deleting one event never cascades into materials, media or classes.
    expect(await countRows(h, 'materials')).toBe(2);
    expect(await countRows(h, 'media_assets')).toBe(1);
    expect(await adapter.getMaterial('m-1')).toBeDefined();

    // Deleting a missing id (or deleting the same id twice) is a safe no-op.
    await expect(adapter.deleteMemoryEvent('does-not-exist')).resolves.toBeUndefined();
    await expect(adapter.deleteMemoryEvent('e-word-1')).resolves.toBeUndefined();
    expect(await countRows(h, 'memory_events')).toBe(5);
    expect((await adapter.queryMemoryEvents({})).map((event) => event.id)).toEqual([
      'e-word-2',
      'e-question',
      'e-sentence',
      'e-annotation',
      'e-other',
    ]);

    // Once the QUESTION_RESULT is deleted, the upsert re-inserts a fresh event.
    await adapter.deleteMemoryEvent('e-question');
    expect(
      await adapter.queryMemoryEvents({ type: 'QUESTION_RESULT' }),
    ).toEqual([]);
    await adapter.upsertQuestionResult(
      questionResultEvent('e-question-new', 'c-1', 'm-1', T0 + 30),
    );
    const reinserted = await adapter.queryMemoryEvents({ type: 'QUESTION_RESULT' });
    expect(reinserted.map((event) => event.id)).toEqual(['e-question-new']);
    expect(await countRows(h, 'memory_events')).toBe(5);
  });

  it('deletes a legacy raw event (no schemaVersion) by id as well', async () => {
    const h = createHarness('bp-delete-legacy-event');
    await putRaw(
      h,
      'memory_events',
      legacyRecord(wordLookupEvent('legacy-word', 'c-1', 'm-1', T0 + 1)),
    );
    await h.adapter.appendMemoryEvent(wordLookupEvent('fresh-word', 'c-1', 'm-1', T0 + 2));

    await h.adapter.deleteMemoryEvent('legacy-word');

    expect((await h.adapter.queryMemoryEvents({})).map((event) => event.id)).toEqual([
      'fresh-word',
    ]);
    expect(await countRows(h, 'memory_events')).toBe(1);
  });
});
