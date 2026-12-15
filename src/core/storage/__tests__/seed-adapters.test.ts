import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { MaterialSchema } from '../../schema/material';
import type { DexieStorageAdapter, IStorageAdapter } from '../index';
import {
  SEED_CLASS_ID,
  SEED_MARKER_KEY,
  SEED_MATERIAL_ID,
  seedDatabase,
  seedIfNeeded,
  seedInitialData,
} from '../seed';
import {
  countRows,
  createHarness,
  createPlainHarness,
  disposeHarnesses,
  storesWithoutMeta,
} from './helpers';

afterEach(disposeHarnesses);

/**
 * Blueprint-only adapter object (exact `IStorageAdapter` members, no legacy
 * aliases) that hides the optional meta capability so the seed's count
 * fallback is exercised.
 */
function withoutMeta(adapter: DexieStorageAdapter): IStorageAdapter {
  return {
    getMaterial: (id) => adapter.getMaterial(id),
    listMaterials: () => adapter.listMaterials(),
    saveMaterial: (material) => adapter.saveMaterial(material),
    deleteMaterial: (id) => adapter.deleteMaterial(id),
    listClasses: () => adapter.listClasses(),
    saveClass: (profile) => adapter.saveClass(profile),
    deleteClass: (id) => adapter.deleteClass(id),
    appendMemoryEvent: (event) => adapter.appendMemoryEvent(event),
    queryMemoryEvents: (filter) => adapter.queryMemoryEvents(filter),
    upsertQuestionResult: (event) => adapter.upsertQuestionResult(event),
    deleteMemoryEvent: (id) => adapter.deleteMemoryEvent(id),
    saveMediaAsset: (asset) => adapter.saveMediaAsset(asset),
    getMediaAsset: (id) => adapter.getMediaAsset(id),
    listMediaByMaterial: (materialId) => adapter.listMediaByMaterial(materialId),
    deleteMediaAsset: (id) => adapter.deleteMediaAsset(id),
  };
}

describe('seedInitialData with alternate database/adapter setups', () => {
  it('works with a plain Dexie database built from LEXIDECK_STORES (meta table present)', async () => {
    const h = createPlainHarness('seed-plain');

    expect(await seedInitialData(h.adapter)).toEqual({ seeded: true });
    expect(await countRows(h, 'class_profiles')).toBe(1);
    expect(await countRows(h, 'materials')).toBe(1);
    expect((await h.adapter.listClassProfiles()).map((item) => item.id)).toEqual([
      SEED_CLASS_ID,
    ]);
    const materials = await h.adapter.listMaterials();
    expect(materials.map((item) => item.id)).toEqual([SEED_MATERIAL_ID]);
    const material = materials[0];
    expect(material).toBeDefined();
    if (material === undefined) throw new Error('seed material missing');
    expect(MaterialSchema.parse(material)).toEqual(material);
    expect(await h.adapter.getMeta(SEED_MARKER_KEY)).toBeTruthy();

    expect(await seedInitialData(h.adapter)).toEqual({ seeded: false });
    expect(await countRows(h, 'materials')).toBe(1);
    expect(await countRows(h, 'class_profiles')).toBe(1);
  });

  it('works with an adapter that has no meta capability, using counts as the fallback', async () => {
    const h = createHarness('seed-no-meta');
    const bare = withoutMeta(h.adapter);
    expect(bare.getMeta).toBeUndefined();
    expect(bare.setMeta).toBeUndefined();
    expect(bare.deleteMeta).toBeUndefined();

    expect(await seedInitialData(bare)).toEqual({ seeded: true });
    expect(await countRows(h, 'class_profiles')).toBe(1);
    expect(await countRows(h, 'materials')).toBe(1);
    expect((await bare.listMaterials()).map((item) => item.id)).toEqual([
      SEED_MATERIAL_ID,
    ]);
    // No marker could be written through the meta-less adapter.
    expect(await h.adapter.getMeta(SEED_MARKER_KEY)).toBeUndefined();

    // Second call is a no-op via the count fallback (no duplicate rows).
    expect(await seedInitialData(bare)).toEqual({ seeded: false });
    expect(await countRows(h, 'materials')).toBe(1);
    expect(await countRows(h, 'class_profiles')).toBe(1);

    // Deleting only the sample material must not resurrect it: the class count blocks it.
    await bare.deleteMaterial(SEED_MATERIAL_ID);
    expect(await seedInitialData(bare)).toEqual({ seeded: false });
    expect(await bare.listMaterials()).toEqual([]);
    expect(await countRows(h, 'materials')).toBe(0);
    expect(await countRows(h, 'class_profiles')).toBe(1);
    expect((await bare.listClasses()).map((item) => item.id)).toEqual([
      SEED_CLASS_ID,
    ]);
  });

  it('tolerates a database without the meta table: meta calls are no-ops and counts guard seeding', async () => {
    const h = createPlainHarness('seed-no-meta-table', storesWithoutMeta());
    expect(await h.adapter.getMeta(SEED_MARKER_KEY)).toBeUndefined();
    await expect(
      h.adapter.setMeta(SEED_MARKER_KEY, { version: 1 }),
    ).resolves.toBeUndefined();
    await expect(h.adapter.deleteMeta(SEED_MARKER_KEY)).resolves.toBeUndefined();
    expect(await h.adapter.getMeta(SEED_MARKER_KEY)).toBeUndefined();

    expect(await seedInitialData(h.adapter)).toEqual({ seeded: true });
    expect(await countRows(h, 'materials')).toBe(1);
    expect(await countRows(h, 'class_profiles')).toBe(1);
    expect(await h.adapter.getMeta(SEED_MARKER_KEY)).toBeUndefined();

    expect(await seedInitialData(h.adapter)).toEqual({ seeded: false });
    expect(await countRows(h, 'materials')).toBe(1);

    await h.adapter.deleteMaterial(SEED_MATERIAL_ID);
    expect(await seedInitialData(h.adapter)).toEqual({ seeded: false });
    expect(await countRows(h, 'materials')).toBe(0);
    expect(await countRows(h, 'class_profiles')).toBe(1);
  });

  it('exports seedDatabase and seedIfNeeded as aliases of seedInitialData', () => {
    expect(seedDatabase).toBe(seedInitialData);
    expect(seedIfNeeded).toBe(seedInitialData);
  });
});
