import type { IStorageAdapter } from '../../storage/adapter';
import { DexieStorageAdapter } from '../../storage/dexie-adapter';
import { createLexiDeckDB } from '../../storage/dexie-db';
import { SEED_CLASS_ID, SEED_MATERIAL_ID } from '../../storage/seed';
import { smartImportBackupZip } from './sync-pack';
import { exportLibraryZip } from './zip-backup';

const DISMISSED_KEY = 'lexideck.legacyMigrate.dismissed';

export interface LegacyDataSummary {
  materials: number;
  classes: number;
  memoryEvents: number;
  mediaAssets: number;
}

function readDismissed(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissLegacyMigrationBanner(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DISMISSED_KEY, '1');
    }
  } catch {
    // Ignore storage errors.
  }
}

async function openLegacyAdapter(): Promise<DexieStorageAdapter | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = createLexiDeckDB();
    await db.open();
    return new DexieStorageAdapter(db);
  } catch {
    return null;
  }
}

/**
 * Checks whether the browser's default IndexedDB still holds user data that is
 * missing from the active local file-store backend. Purely read-only.
 */
export async function detectLegacyIndexedDbData(
  target: IStorageAdapter,
): Promise<LegacyDataSummary | null> {
  if (target.backendKind !== 'file-server' || readDismissed()) return null;
  const legacy = await openLegacyAdapter();
  if (legacy === null) return null;
  try {
    const [legacyMaterials, legacyClasses, legacyEvents, targetMaterials, targetEvents] =
      await Promise.all([
        legacy.listMaterials(),
        legacy.listClasses(),
        legacy.queryMemoryEvents({}),
        target.listMaterials(),
        target.queryMemoryEvents({}),
      ]);

    const nonSeedLegacyMaterials = legacyMaterials.filter((item) => item.id !== SEED_MATERIAL_ID);
    const nonSeedLegacyClasses = legacyClasses.filter((item) => item.id !== SEED_CLASS_ID);
    const hasLegacyUserData =
      nonSeedLegacyMaterials.length > 0 ||
      nonSeedLegacyClasses.length > 0 ||
      legacyEvents.length > 0;
    if (!hasLegacyUserData) return null;

    const targetMaterialIds = new Set(targetMaterials.map((item) => item.id));
    const targetEventIds = new Set(targetEvents.map((item) => item.id));
    const missingMaterials = legacyMaterials.filter((item) => !targetMaterialIds.has(item.id)).length;
    const missingEvents = legacyEvents.filter((item) => !targetEventIds.has(item.id)).length;
    if (missingMaterials === 0 && missingEvents === 0) return null;

    let mediaAssets = 0;
    for (const material of legacyMaterials) {
      const assets = await legacy.listMediaByMaterial(material.id).catch(() => []);
      mediaAssets += assets.length;
    }

    return {
      materials: missingMaterials,
      classes: legacyClasses.length,
      memoryEvents: missingEvents,
      mediaAssets,
    };
  } catch {
    return null;
  } finally {
    legacy.close();
  }
}

/**
 * Safely merges legacy IndexedDB records into the active file-server adapter
 * using a snapshot + timestamp-aware merge. Legacy IndexedDB is never wiped.
 */
export async function migrateLegacyIndexedDbToTarget(
  target: IStorageAdapter,
): Promise<{ materialsAdded: number; memoryAdded: number; mediaAdded: number }> {
  const legacy = await openLegacyAdapter();
  if (legacy === null) {
    throw new Error('无法打开浏览器原有的 IndexedDB 数据');
  }
  try {
    const exported = await exportLibraryZip(legacy);
    const file = new File([exported.blob], exported.filename, { type: 'application/zip' });
    const summary = await smartImportBackupZip(target, file, {
      conflictStrategy: 'keep-newer',
    });
    dismissLegacyMigrationBanner();
    return {
      materialsAdded: summary.materialsAdded,
      memoryAdded: summary.memoryAdded,
      mediaAdded: summary.mediaAdded,
    };
  } finally {
    legacy.close();
  }
}
