import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { MaterialSchema } from '../../schema/material';
import { SchemaMigrationError } from '../../schema/migrations';
import {
  T0,
  asMaterial,
  countRows,
  createHarness,
  disposeHarnesses,
  legacyRecord,
  materialFixture,
  putRaw,
  readRaw,
} from './helpers';

afterEach(disposeHarnesses);

describe('saveMaterial / getMaterial', () => {
  it('saves a material and reads it back stamped with schemaVersion 1', async () => {
    const { adapter } = createHarness('material-crud');
    const material = materialFixture('m-1', {
      title: '周测讲评',
      sourceType: 'exam',
      tags: ['reading', '周测'],
      updatedAt: T0 + 5,
    });

    await adapter.saveMaterial(material);

    const loaded = await adapter.getMaterial('m-1');
    expect(loaded).toEqual(material);
    expect(loaded?.schemaVersion).toBe(1);
    expect(MaterialSchema.parse(loaded)).toEqual(loaded);
  });

  it('returns undefined for a missing material', async () => {
    const { adapter } = createHarness('material-missing');
    expect(await adapter.getMaterial('nope')).toBeUndefined();
  });

  it('overwrites an existing material in place', async () => {
    const h = createHarness('material-overwrite');
    await h.adapter.saveMaterial(
      materialFixture('m-1', { title: 'v1', updatedAt: T0 }),
    );
    await h.adapter.saveMaterial(
      materialFixture('m-1', {
        title: 'v2',
        tags: ['updated'],
        updatedAt: T0 + 50,
      }),
    );

    const loaded = await h.adapter.getMaterial('m-1');
    expect(loaded?.title).toBe('v2');
    expect(loaded?.tags).toEqual(['updated']);
    expect(loaded?.updatedAt).toBe(T0 + 50);
    expect(await countRows(h, 'materials')).toBe(1);
  });

  it('stamps schemaVersion 1 when the save input lacks it, without mutating the input', async () => {
    const h = createHarness('material-stamp');
    const legacy = legacyRecord(materialFixture('m-legacy', { title: '旧数据' }));
    expect(legacy).not.toHaveProperty('schemaVersion');

    await h.adapter.saveMaterial(asMaterial(legacy));

    expect(legacy).not.toHaveProperty('schemaVersion');
    expect(legacy.title).toBe('旧数据');
    const loaded = await h.adapter.getMaterial('m-legacy');
    expect(loaded?.schemaVersion).toBe(1);
    expect(loaded?.title).toBe('旧数据');
    const raw = await readRaw(h, 'materials', 'm-legacy');
    expect(raw?.schemaVersion).toBe(1);
  });

  it('migrates a legacy raw row without schemaVersion on read', async () => {
    const h = createHarness('material-legacy-read');
    const raw = legacyRecord(
      materialFixture('m-legacy', {
        title: '旧版练习',
        sourceType: 'newspaper',
        tags: ['legacy'],
        updatedAt: T0 + 9,
      }),
    );
    await putRaw(h, 'materials', raw);

    const loaded = await h.adapter.getMaterial('m-legacy');
    expect(loaded?.schemaVersion).toBe(1);
    expect(loaded?.title).toBe('旧版练习');
    expect(loaded?.sourceType).toBe('newspaper');
    expect(loaded?.tags).toEqual(['legacy']);
    const listed = await h.adapter.listMaterials();
    expect(listed.map((item) => item.id)).toEqual(['m-legacy']);
    expect(listed[0]?.schemaVersion).toBe(1);
  });
});

describe('listMaterials ordering', () => {
  it('orders newest first: updatedAt desc, then createdAt desc, then id asc', async () => {
    const { adapter } = createHarness('material-order');
    // updatedAt desc is the primary key.
    await adapter.saveMaterial(
      materialFixture('m-old', { createdAt: T0, updatedAt: T0 }),
    );
    await adapter.saveMaterial(
      materialFixture('m-mid', { createdAt: T0 + 5, updatedAt: T0 + 200 }),
    );
    // Same updatedAt: createdAt desc must beat id asc (z-new-created first).
    await adapter.saveMaterial(
      materialFixture('z-new-created', {
        createdAt: T0 + 50,
        updatedAt: T0 + 300,
      }),
    );
    await adapter.saveMaterial(
      materialFixture('tie-b', { createdAt: T0 + 40, updatedAt: T0 + 300 }),
    );
    await adapter.saveMaterial(
      materialFixture('tie-a', { createdAt: T0 + 40, updatedAt: T0 + 300 }),
    );
    await adapter.saveMaterial(
      materialFixture('a-old-created', {
        createdAt: T0 + 1,
        updatedAt: T0 + 300,
      }),
    );

    const listed = await adapter.listMaterials();
    expect(listed.map((item) => item.id)).toEqual([
      'z-new-created',
      'tie-a',
      'tie-b',
      'a-old-created',
      'm-mid',
      'm-old',
    ]);
  });
});

describe('material validation and schema versions', () => {
  it('rejects writing a future schemaVersion (v2) with SchemaMigrationError and stores nothing', async () => {
    const h = createHarness('material-future-save');
    const future = { ...materialFixture('m-future'), schemaVersion: 2 };

    await expect(h.adapter.saveMaterial(future)).rejects.toBeInstanceOf(
      SchemaMigrationError,
    );
    expect(await countRows(h, 'materials')).toBe(0);
    await expect(h.adapter.getMaterial('m-future')).resolves.toBeUndefined();
  });

  it('rejects a future schemaVersion (v2) row on get, and quarantines it on list', async () => {
    const h = createHarness('material-future-read');
    await putRaw(h, 'materials', {
      ...materialFixture('m-future'),
      schemaVersion: 2,
    });

    await expect(h.adapter.getMaterial('m-future')).rejects.toBeInstanceOf(
      SchemaMigrationError,
    );
    await h.adapter.saveMaterial(materialFixture('m-ok'));
    // One unreadable row must not take the whole library down with it.
    expect((await h.adapter.listMaterials()).map((item) => item.id)).toEqual(['m-ok']);
    expect(h.adapter.listQuarantined()).toEqual([
      expect.objectContaining({ table: 'materials', id: 'm-future' }),
    ]);
    expect(h.adapter.listQuarantined()[0]?.detail).toContain('cannot downgrade');
    // The future row is never silently downgraded or rewritten.
    const raw = await readRaw(h, 'materials', 'm-future');
    expect(raw?.schemaVersion).toBe(2);
  });

  it('rejects an invalid material (bad block type) with ZodError and writes nothing', async () => {
    const h = createHarness('material-invalid');
    const invalid = {
      ...materialFixture('m-bad'),
      blocks: [{ id: 'b1', title: 'broken', type: 'unknown_block' }],
    };

    await expect(h.adapter.saveMaterial(asMaterial(invalid))).rejects.toBeInstanceOf(
      ZodError,
    );
    expect(await countRows(h, 'materials')).toBe(0);
    expect(await h.adapter.listMaterials()).toEqual([]);
  });

  it('rejects an invalid schemaVersion (0) with SchemaMigrationError', async () => {
    const h = createHarness('material-bad-version');
    await expect(
      h.adapter.saveMaterial({ ...materialFixture('m-zero'), schemaVersion: 0 }),
    ).rejects.toBeInstanceOf(SchemaMigrationError);
    expect(await countRows(h, 'materials')).toBe(0);
  });
});
