import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { ClassProfileSchema } from '../../schema/memory';
import { SchemaMigrationError } from '../../schema/migrations';
import {
  T0,
  annotationEvent,
  asClassProfile,
  classProfileFixture,
  countRows,
  createHarness,
  disposeHarnesses,
  legacyRecord,
  putRaw,
  questionResultEvent,
  readRaw,
  savedSentenceEvent,
  wordLookupEvent,
} from './helpers';

afterEach(disposeHarnesses);

describe('saveClassProfile / getClassProfile', () => {
  it('saves a class profile and reads it back valid and schemaVersion 1', async () => {
    const { adapter } = createHarness('class-crud');
    const profile = classProfileFixture('c-1', {
      name: '高一(3)班',
      grade: '高一',
      createdAt: T0 + 7,
    });

    await adapter.saveClassProfile(profile);

    const loaded = await adapter.getClassProfile('c-1');
    expect(loaded).toEqual(profile);
    expect(loaded?.schemaVersion).toBe(1);
    expect(ClassProfileSchema.parse(loaded)).toEqual(loaded);
  });

  it('returns undefined for a missing class profile', async () => {
    const { adapter } = createHarness('class-missing');
    expect(await adapter.getClassProfile('nope')).toBeUndefined();
  });

  it('overwrites an existing class profile in place', async () => {
    const h = createHarness('class-overwrite');
    await h.adapter.saveClassProfile(
      classProfileFixture('c-1', { name: '旧班名', grade: '高一' }),
    );
    await h.adapter.saveClassProfile(
      classProfileFixture('c-1', { name: '新班名', grade: '高二' }),
    );

    const loaded = await h.adapter.getClassProfile('c-1');
    expect(loaded?.name).toBe('新班名');
    expect(loaded?.grade).toBe('高二');
    expect(await countRows(h, 'class_profiles')).toBe(1);
  });

  it('stamps schemaVersion 1 for input lacking it without mutating the input', async () => {
    const h = createHarness('class-stamp');
    const legacy = legacyRecord(
      classProfileFixture('c-legacy', { name: '旧班级', createdAt: T0 + 3 }),
    );
    expect(legacy).not.toHaveProperty('schemaVersion');

    await h.adapter.saveClassProfile(asClassProfile(legacy));

    expect(legacy).not.toHaveProperty('schemaVersion');
    const loaded = await h.adapter.getClassProfile('c-legacy');
    expect(loaded?.schemaVersion).toBe(1);
    expect(loaded?.name).toBe('旧班级');
    expect(loaded?.createdAt).toBe(T0 + 3);
    const raw = await readRaw(h, 'class_profiles', 'c-legacy');
    expect(raw?.schemaVersion).toBe(1);
  });

  it('migrates a legacy raw class row without schemaVersion on read', async () => {
    const h = createHarness('class-legacy-read');
    await putRaw(
      h,
      'class_profiles',
      legacyRecord(
        classProfileFixture('c-legacy', { name: '旧班级', grade: '高二', createdAt: T0 + 4 }),
      ),
    );

    const loaded = await h.adapter.getClassProfile('c-legacy');
    expect(loaded?.schemaVersion).toBe(1);
    expect(loaded?.name).toBe('旧班级');
    expect(loaded?.grade).toBe('高二');
    const listed = await h.adapter.listClassProfiles();
    expect(listed.map((item) => item.id)).toEqual(['c-legacy']);
    expect(listed[0]?.schemaVersion).toBe(1);
  });
});

describe('listClassProfiles ordering', () => {
  it('orders by createdAt asc, breaking ties by id asc', async () => {
    const { adapter } = createHarness('class-order');
    await adapter.saveClassProfile(
      classProfileFixture('c-late', { createdAt: T0 + 300 }),
    );
    await adapter.saveClassProfile(
      classProfileFixture('c-tie-b', { createdAt: T0 + 100 }),
    );
    await adapter.saveClassProfile(
      classProfileFixture('c-tie-a', { createdAt: T0 + 100 }),
    );
    await adapter.saveClassProfile(
      classProfileFixture('c-early', { createdAt: T0 }),
    );

    const listed = await adapter.listClassProfiles();
    expect(listed.map((item) => item.id)).toEqual([
      'c-early',
      'c-tie-a',
      'c-tie-b',
      'c-late',
    ]);
  });
});

describe('class profile validation and schema versions', () => {
  it('rejects schema-invalid class profiles with ZodError and writes nothing', async () => {
    const h = createHarness('class-invalid');
    // `name`/`grade` are free-form strings in ClassProfileSchema, so rejections are
    // driven by required-field / type violations, not by content rules.
    const wrongIdType = { ...classProfileFixture('c-bad-1'), id: 123 };
    const wrongCreatedAt = {
      ...classProfileFixture('c-bad-2'),
      createdAt: 'yesterday',
    };
    const missingName: Record<string, unknown> = { ...classProfileFixture('c-bad-3') };
    delete missingName.name;

    await expect(
      h.adapter.saveClassProfile(asClassProfile(wrongIdType)),
    ).rejects.toBeInstanceOf(ZodError);
    await expect(
      h.adapter.saveClassProfile(asClassProfile(wrongCreatedAt)),
    ).rejects.toBeInstanceOf(ZodError);
    await expect(
      h.adapter.saveClassProfile(asClassProfile(missingName)),
    ).rejects.toBeInstanceOf(ZodError);

    expect(await countRows(h, 'class_profiles')).toBe(0);
    expect(await h.adapter.listClassProfiles()).toEqual([]);
  });

  it('rejects a future schemaVersion (v2) on save and on read', async () => {
    const h = createHarness('class-future');
    await expect(
      h.adapter.saveClassProfile({ ...classProfileFixture('c-future'), schemaVersion: 2 }),
    ).rejects.toBeInstanceOf(SchemaMigrationError);
    expect(await countRows(h, 'class_profiles')).toBe(0);

    await putRaw(h, 'class_profiles', {
      ...classProfileFixture('c-future'),
      schemaVersion: 2,
    });
    await expect(h.adapter.getClassProfile('c-future')).rejects.toBeInstanceOf(
      SchemaMigrationError,
    );
    expect((await readRaw(h, 'class_profiles', 'c-future'))?.schemaVersion).toBe(2);
  });
});

describe('deleteClassProfile', () => {
  it('deletes only the class profile and leaves memory events and other classes intact', async () => {
    const h = createHarness('class-delete');
    const { adapter } = h;
    await adapter.saveClassProfile(classProfileFixture('c-1', { name: '一班' }));
    await adapter.saveClassProfile(classProfileFixture('c-2', { name: '二班' }));

    await adapter.appendMemoryEvent(
      wordLookupEvent('e-word-1', 'c-1', 'm-1', T0 + 1),
    );
    await adapter.appendMemoryEvent(
      questionResultEvent('e-question-1', 'c-1', 'm-1', T0 + 2),
    );
    await adapter.appendMemoryEvent(
      savedSentenceEvent('e-sentence-1', 'c-1', 'm-1', T0 + 3),
    );
    await adapter.appendMemoryEvent(
      annotationEvent('e-annotation-1', 'c-1', 'm-1', T0 + 4),
    );
    await adapter.appendMemoryEvent(
      wordLookupEvent('e-word-2', 'c-2', 'm-2', T0 + 5),
    );

    await adapter.deleteClassProfile('c-1');

    // The class profile is gone; the other class remains.
    expect(await adapter.getClassProfile('c-1')).toBeUndefined();
    expect((await adapter.listClassProfiles()).map((item) => item.id)).toEqual(['c-2']);
    expect(await countRows(h, 'class_profiles')).toBe(1);

    // Every memory event — including c-1's — survives the class deletion.
    const c1Events = await adapter.queryMemoryEvents({ classId: 'c-1' });
    expect(c1Events.map((event) => event.id)).toEqual([
      'e-word-1',
      'e-question-1',
      'e-sentence-1',
      'e-annotation-1',
    ]);
    const c2Events = await adapter.queryMemoryEvents({ classId: 'c-2' });
    expect(c2Events.map((event) => event.id)).toEqual(['e-word-2']);
    expect(await countRows(h, 'memory_events')).toBe(5);
  });

  it('deleting a missing class profile is a safe no-op', async () => {
    const h = createHarness('class-delete-missing');
    const { adapter } = h;
    await adapter.saveClassProfile(classProfileFixture('c-1'));
    await adapter.appendMemoryEvent(
      wordLookupEvent('e-word-1', 'c-1', 'm-1', T0 + 1),
    );

    await expect(adapter.deleteClassProfile('does-not-exist')).resolves.toBeUndefined();

    expect((await adapter.listClassProfiles()).map((item) => item.id)).toEqual(['c-1']);
    expect(await countRows(h, 'memory_events')).toBe(1);
  });
});
