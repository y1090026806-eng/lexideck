import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { MaterialSchema } from '../../schema/material';
import { ClassProfileSchema } from '../../schema/memory';
import {
  SEED_CLASS_ID,
  SEED_MARKER_KEY,
  SEED_MATERIAL_ID,
  seedInitialData,
} from '../seed';
import {
  T0,
  classProfileFixture,
  countRows,
  createHarness,
  disposeHarnesses,
  materialFixture,
  readRaw,
} from './helpers';

afterEach(disposeHarnesses);

async function seededHarness(label: string) {
  const h = createHarness(label);
  const first = await seedInitialData(h.adapter);
  return { h, first };
}

describe('seedInitialData on an empty database', () => {
  it('creates exactly one class, one valid material and the meta marker', async () => {
    const { h, first } = await seededHarness('seed-empty');

    expect(first).toEqual({ seeded: true });
    expect(await countRows(h, 'class_profiles')).toBe(1);
    expect(await countRows(h, 'materials')).toBe(1);
    expect(await countRows(h, 'memory_events')).toBe(0);
    expect(await countRows(h, 'media_assets')).toBe(0);

    const classes = await h.adapter.listClassProfiles();
    expect(classes.map((item) => item.id)).toEqual([SEED_CLASS_ID]);
    expect(classes[0]?.schemaVersion).toBe(1);
    expect(ClassProfileSchema.parse(classes[0])).toEqual(classes[0]);

    const materials = await h.adapter.listMaterials();
    expect(materials.map((item) => item.id)).toEqual([SEED_MATERIAL_ID]);
    const material = materials[0];
    expect(material).toBeDefined();
    if (material === undefined) throw new Error('seed material missing');
    expect(material.schemaVersion).toBe(1);
    // The sample exercise is a fully valid Material according to the schema.
    expect(MaterialSchema.parse(material)).toEqual(material);
    expect(material.blocks.length).toBeGreaterThan(0);
    expect(material.title.length).toBeGreaterThan(0);
    expect(await h.adapter.getMaterial(SEED_MATERIAL_ID)).toEqual(material);
    expect(await h.adapter.getClassProfile(SEED_CLASS_ID)).toEqual(classes[0]);

    // The marker is persisted under SEED_MARKER_KEY and exposed through getMeta.
    const marker = await h.adapter.getMeta(SEED_MARKER_KEY);
    expect(marker).toBeTruthy();
    const rawMarker = await readRaw(h, 'meta', SEED_MARKER_KEY);
    expect(rawMarker).toBeDefined();
    expect(rawMarker?.key).toBe(SEED_MARKER_KEY);
    expect(rawMarker?.value).toEqual(marker);
  });
});

describe('seedInitialData idempotence', () => {
  it('is a no-op on the second call: same ids, counts, rows and marker', async () => {
    const { h } = await seededHarness('seed-second');
    const classesBefore = await h.adapter.listClassProfiles();
    const materialsBefore = await h.adapter.listMaterials();
    const markerBefore = await h.adapter.getMeta(SEED_MARKER_KEY);
    const rawMarkerBefore = await readRaw(h, 'meta', SEED_MARKER_KEY);
    expect(markerBefore).toBeTruthy();

    const second = await seedInitialData(h.adapter);

    expect(second).toEqual({ seeded: false });
    expect(await h.adapter.listClassProfiles()).toEqual(classesBefore);
    expect(await h.adapter.listMaterials()).toEqual(materialsBefore);
    expect((await h.adapter.listClassProfiles()).map((item) => item.id)).toEqual([
      SEED_CLASS_ID,
    ]);
    expect((await h.adapter.listMaterials()).map((item) => item.id)).toEqual([
      SEED_MATERIAL_ID,
    ]);
    expect(await countRows(h, 'class_profiles')).toBe(1);
    expect(await countRows(h, 'materials')).toBe(1);
    // The marker is not rewritten on the no-op path either.
    expect(await h.adapter.getMeta(SEED_MARKER_KEY)).toEqual(markerBefore);
    expect(await readRaw(h, 'meta', SEED_MARKER_KEY)).toEqual(rawMarkerBefore);

    // A third call is still a no-op.
    expect(await seedInitialData(h.adapter)).toEqual({ seeded: false });
    expect(await countRows(h, 'materials')).toBe(1);
    expect(await countRows(h, 'class_profiles')).toBe(1);
  });

  it('does not resurrect the sample material after it has been deleted', async () => {
    const { h } = await seededHarness('seed-no-resurrect');
    await h.adapter.deleteMaterial(SEED_MATERIAL_ID);
    expect(await h.adapter.listMaterials()).toEqual([]);
    expect((await h.adapter.listClassProfiles()).map((item) => item.id)).toEqual([
      SEED_CLASS_ID,
    ]);

    const again = await seedInitialData(h.adapter);

    expect(again).toEqual({ seeded: false });
    expect(await h.adapter.listMaterials()).toEqual([]);
    expect(await h.adapter.getMaterial(SEED_MATERIAL_ID)).toBeUndefined();
    expect(await countRows(h, 'materials')).toBe(0);
    expect(await countRows(h, 'class_profiles')).toBe(1);
    expect((await h.adapter.listClassProfiles()).map((item) => item.id)).toEqual([
      SEED_CLASS_ID,
    ]);
    expect(await h.adapter.getMeta(SEED_MARKER_KEY)).toBeTruthy();

    // Even after deleting the class too, the marker alone blocks re-seeding.
    await h.adapter.deleteClassProfile(SEED_CLASS_ID);
    expect(await countRows(h, 'class_profiles')).toBe(0);
    const third = await seedInitialData(h.adapter);
    expect(third).toEqual({ seeded: false });
    expect(await countRows(h, 'class_profiles')).toBe(0);
    expect(await countRows(h, 'materials')).toBe(0);
    expect(await h.adapter.listClassProfiles()).toEqual([]);
  });

  it('a pre-existing marker alone prevents seeding an otherwise empty database', async () => {
    const h = createHarness('seed-marker-only');
    const marker = { version: 1, seededAt: T0 };
    await h.adapter.setMeta(SEED_MARKER_KEY, marker);
    expect(await h.adapter.getMeta(SEED_MARKER_KEY)).toEqual(marker);

    const result = await seedInitialData(h.adapter);

    expect(result).toEqual({ seeded: false });
    expect(await countRows(h, 'class_profiles')).toBe(0);
    expect(await countRows(h, 'materials')).toBe(0);
    expect(await h.adapter.listClassProfiles()).toEqual([]);
    expect(await h.adapter.listMaterials()).toEqual([]);
    expect(await h.adapter.getMeta(SEED_MARKER_KEY)).toEqual(marker);
  });
});

describe('seedInitialData on a non-empty, unmarked database', () => {
  it('does not overwrite existing class/material data and only records the marker', async () => {
    const h = createHarness('seed-existing');
    const customClass = classProfileFixture('custom-class', {
      name: '自建班级',
      createdAt: T0,
    });
    const customMaterial = materialFixture('custom-material', {
      title: '自建材料',
      updatedAt: T0,
    });
    await h.adapter.saveClassProfile(customClass);
    await h.adapter.saveMaterial(customMaterial);
    expect(await h.adapter.getMeta(SEED_MARKER_KEY)).toBeUndefined();

    const result = await seedInitialData(h.adapter);

    expect(result).toEqual({ seeded: false });
    expect(await countRows(h, 'class_profiles')).toBe(1);
    expect(await countRows(h, 'materials')).toBe(1);
    expect(await h.adapter.listClassProfiles()).toEqual([customClass]);
    expect(await h.adapter.listMaterials()).toEqual([customMaterial]);
    expect(await h.adapter.getClassProfile(SEED_CLASS_ID)).toBeUndefined();
    expect(await h.adapter.getMaterial(SEED_MATERIAL_ID)).toBeUndefined();
    // The anti-zombie path writes the marker so future calls stay no-ops.
    expect(await h.adapter.getMeta(SEED_MARKER_KEY)).toBeTruthy();

    expect(await seedInitialData(h.adapter)).toEqual({ seeded: false });
    expect(await countRows(h, 'class_profiles')).toBe(1);
    expect(await countRows(h, 'materials')).toBe(1);
    expect((await h.adapter.listMaterials()).map((item) => item.id)).toEqual([
      'custom-material',
    ]);
  });

  it('treats a database with only a class or only a material as already initialized', async () => {
    const onlyClass = createHarness('seed-only-class');
    await onlyClass.adapter.saveClassProfile(classProfileFixture('only-class'));
    expect(await seedInitialData(onlyClass.adapter)).toEqual({ seeded: false });
    expect((await onlyClass.adapter.listClassProfiles()).map((item) => item.id)).toEqual([
      'only-class',
    ]);
    expect(await onlyClass.adapter.listMaterials()).toEqual([]);

    const onlyMaterial = createHarness('seed-only-material');
    await onlyMaterial.adapter.saveMaterial(materialFixture('only-material'));
    expect(await seedInitialData(onlyMaterial.adapter)).toEqual({ seeded: false });
    expect((await onlyMaterial.adapter.listMaterials()).map((item) => item.id)).toEqual([
      'only-material',
    ]);
    expect(await onlyMaterial.adapter.listClassProfiles()).toEqual([]);
  });
});
