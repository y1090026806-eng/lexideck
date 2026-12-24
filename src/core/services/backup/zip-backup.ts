import { z } from 'zod';
import type { IStorageAdapter } from '../../storage/adapter';
import {
  migrateClassProfile,
  migrateMaterial,
  migrateMediaAsset,
  migrateMemoryEvent,
  mediaAssetToMeta,
  MediaAssetMetaSchema,
} from '../../schema';
import type { ClassProfile, Material, MediaAsset, MediaAssetMeta, MemoryEvent } from '../../schema';
import { createImportJournal, rollbackImport } from './import-journal';
import type { ImportJournal } from './import-journal';

export const MANIFEST_VERSION = 1;

export type BackupPackType = 'full' | 'lesson' | 'memory';

export const ManifestSchema = z.object({
  formatVersion: z.literal(MANIFEST_VERSION),
  exportedAt: z.string(),
  packType: z.enum(['full', 'lesson', 'memory']).optional(),
  note: z.string().optional(),
  counts: z.object({
    classes: z.number().int().nonnegative(),
    materials: z.number().int().nonnegative(),
    memoryEvents: z.number().int().nonnegative(),
    mediaAssets: z.number().int().nonnegative(),
  }),
});

export const BackupDbSchema = z.object({
  classes: z.array(z.unknown()),
  materials: z.array(z.unknown()),
  memoryEvents: z.array(z.unknown()),
  mediaMeta: z.array(z.unknown()),
});

export interface BackupStats {
  classes: number;
  materials: number;
  memoryEvents: number;
  mediaAssets: number;
}

export interface BackupExportResult {
  blob: Blob;
  filename: string;
  stats: BackupStats;
  /** Corrupted rows preserved verbatim in `db.json#quarantined` (not restorable as-is). */
  quarantined: number;
}

export interface ImportSummary extends BackupStats {
  skipped: string[];
  warnings: string[];
}

interface BackupDb {
  classes: unknown[];
  materials: unknown[];
  memoryEvents: unknown[];
  mediaMeta: unknown[];
}

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatBackupDate(date: Date): string {
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`;
}

function backupFilename(date: Date): string {
  return `lexideck-backup-${formatBackupDate(date)}.zip`;
}

export function parseBackupJson(raw: string, label: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new Error(`备份文件中的 ${label} 不是合法 JSON`);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function rawBackupLabel(prefix: string, raw: unknown): string {
  if (isRecord(raw) && typeof raw.id === 'string' && raw.id !== '') {
    return `${prefix} ${raw.id}`;
  }
  return prefix;
}

export function describeBackupError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function bytesToBlob(bytes: Uint8Array, mimeType: string): Blob {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new Blob([buffer], { type: mimeType });
}

/**
 * Exports the whole teaching library to a .zip archive. Only storage-adapter
 * data is included; localStorage (and any API key) is never read.
 */
export async function exportLibraryZip(storage: IStorageAdapter): Promise<BackupExportResult> {
  const classes = await storage.listClasses();
  const materials = await storage.listMaterials();

  // All events, including those whose class profile was deleted: memory
  // events are long-term assets and outlive their class row.
  const memoryEvents: MemoryEvent[] = await storage.queryMemoryEvents({});

  const assetIds = new Set<string>();
  for (const material of materials) {
    for (const block of material.blocks) {
      if (block.type === 'listening_sync' && block.audioAssetId !== undefined) {
        assetIds.add(block.audioAssetId);
      }
    }
  }
  const mediaAssets = [];
  const mediaFailures: { table: 'media_assets'; id: string; detail: string; raw: null }[] = [];
  for (const assetId of assetIds) {
    try {
      const asset = await storage.getMediaAsset(assetId);
      if (asset !== undefined && asset !== null) {
        mediaAssets.push(asset);
      }
    } catch (error) {
      // A corrupted audio row must not abort the whole backup.
      mediaFailures.push({ table: 'media_assets', id: assetId, detail: describeBackupError(error), raw: null });
    }
  }
  const mediaMeta = mediaAssets.map(mediaAssetToMeta);

  const counts: BackupStats = {
    classes: classes.length,
    materials: materials.length,
    memoryEvents: memoryEvents.length,
    mediaAssets: mediaAssets.length,
  };
  const manifest = {
    formatVersion: MANIFEST_VERSION,
    exportedAt: new Date().toISOString(),
    counts,
  };
  const db: BackupDb = { classes, materials, memoryEvents, mediaMeta };
  // Corrupted rows skipped by the reads above travel along verbatim so a
  // backup never loses data; importers ignore this key. Audio blobs are not
  // JSON-serialisable, so quarantined media rows carry only their error.
  const quarantined = [
    ...(storage.listQuarantined?.() ?? []).map((record) => ({
      table: record.table,
      id: record.id,
      detail: record.detail,
      raw: record.table === 'media_assets' ? null : record.raw,
    })),
    ...mediaFailures,
  ];

  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('db.json', JSON.stringify(quarantined.length > 0 ? { ...db, quarantined } : db, null, 2));
  for (const asset of mediaAssets) {
    const buffer = await asset.blob.arrayBuffer();
    zip.file(`media/${asset.id}`, buffer);
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  return { blob, filename: backupFilename(new Date()), stats: counts, quarantined: quarantined.length };
}

/**
 * Imports a .zip backup using merge/upsert semantics: records with the same id
 * overwrite local ones while unrelated local data is preserved.
 *
 * Two phases: every record is validated first (invalid ones are reported in
 * `skipped` and never written); then the valid set is written with an undo
 * journal. If any write fails, everything written so far is rolled back and
 * the import rejects, so the library is never left half-imported.
 */
export async function importLibraryZip(
  storage: IStorageAdapter,
  file: File,
): Promise<ImportSummary> {
  const { default: JSZip } = await import('jszip');
  let zip: Awaited<ReturnType<typeof JSZip.loadAsync>>;
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
  } catch {
    throw new Error('无法读取该 .zip 备份文件，请确认文件没有损坏');
  }

  const manifestEntry = zip.file('manifest.json');
  if (manifestEntry === null) {
    throw new Error('备份文件缺少 manifest.json');
  }
  const manifestParsed = ManifestSchema.safeParse(
    parseBackupJson(await manifestEntry.async('string'), 'manifest.json'),
  );
  if (!manifestParsed.success) {
    throw new Error('备份文件 manifest.json 格式无效或版本不受支持');
  }
  const manifest = manifestParsed.data;

  const dbEntry = zip.file('db.json');
  if (dbEntry === null) {
    throw new Error('备份文件缺少 db.json');
  }
  const dbParsed = BackupDbSchema.safeParse(parseBackupJson(await dbEntry.async('string'), 'db.json'));
  if (!dbParsed.success) {
    throw new Error('备份数据文件 db.json 结构无效');
  }
  const db: BackupDb = dbParsed.data;

  const summary: ImportSummary = {
    classes: 0,
    materials: 0,
    memoryEvents: 0,
    mediaAssets: 0,
    skipped: [],
    warnings: [],
  };
  const actual: BackupStats = {
    classes: db.classes.length,
    materials: db.materials.length,
    memoryEvents: db.memoryEvents.length,
    mediaAssets: db.mediaMeta.length,
  };
  for (const key of ['classes', 'materials', 'memoryEvents', 'mediaAssets'] as const) {
    if (manifest.counts[key] !== actual[key]) {
      summary.warnings.push(
        `manifest 记录数量与实际数据不一致：${key}（${manifest.counts[key]} → ${actual[key]}）`,
      );
    }
  }

  // Phase 1 — validate everything; nothing is written yet. Audio bytes are
  // only checked for presence here and read one at a time while writing, so
  // a large backup never holds every audio file in memory at once.
  const classes: ClassProfile[] = [];
  const materials: Material[] = [];
  const mediaMetas: MediaAssetMeta[] = [];
  const events: MemoryEvent[] = [];
  const collect = <T>(list: T[], raw: unknown, label: string, parse: (value: unknown) => T): void => {
    try {
      list.push(parse(raw));
    } catch (error) {
      summary.skipped.push(`${rawBackupLabel(label, raw)}：${describeBackupError(error)}`);
    }
  };
  for (const raw of db.classes) collect(classes, raw, '班级', migrateClassProfile);
  for (const raw of db.materials) collect(materials, raw, '资料', migrateMaterial);
  for (const raw of db.memoryEvents) collect(events, raw, '记忆记录', migrateMemoryEvent);
  for (const raw of db.mediaMeta) {
    collect(mediaMetas, raw, '音频', (value) => {
      const meta = MediaAssetMetaSchema.parse(value);
      if (zip.file(`media/${meta.id}`) === null) throw new Error('备份中缺少音频文件');
      return meta;
    });
  }

  // Phase 2 — journal the local state these records will overwrite.
  let journal: ImportJournal;
  try {
    journal = await createImportJournal(storage, {
      classIds: classes.map((item) => item.id),
      materialIds: materials.map((item) => item.id),
      mediaIds: mediaMetas.map((item) => item.id),
    });
  } catch (error) {
    throw new Error(`读取本机现有资料失败，已取消导入（未写入任何数据）：${describeBackupError(error)}`);
  }

  // Phase 3 — write; any storage failure rolls the whole import back.
  try {
    for (const profile of classes) {
      await storage.saveClass(profile);
      summary.classes += 1;
    }
    for (const material of materials) {
      await storage.saveMaterial(material);
      summary.materials += 1;
    }
    for (const meta of mediaMetas) {
      const entry = zip.file(`media/${meta.id}`);
      if (entry === null) throw new Error(`音频 ${meta.id} 在备份中消失`);
      let asset: MediaAsset;
      try {
        const bytes = await entry.async('uint8array');
        asset = migrateMediaAsset({ ...meta, blob: bytesToBlob(bytes, meta.mimeType) });
      } catch (error) {
        // A damaged audio entry is a data problem, not a storage failure: skip it.
        summary.skipped.push(`音频 ${meta.id}：${describeBackupError(error)}`);
        continue;
      }
      await storage.saveMediaAsset(asset);
      summary.mediaAssets += 1;
    }
    for (const event of events) {
      if (event.type === 'QUESTION_RESULT') {
        await storage.upsertQuestionResult(event);
      } else {
        await storage.appendMemoryEvent(event);
      }
      summary.memoryEvents += 1;
    }
  } catch (error) {
    const reason = describeBackupError(error);
    const failures = await rollbackImport(storage, journal);
    if (failures.length === 0) {
      throw new Error(`导入中途失败（${reason}），已撤销本次导入，本机资料保持导入前状态`);
    }
    throw new Error(
      `导入中途失败（${reason}），且撤销未完全成功：${failures.join('；')}。请先导出当前资料再联系维护者`,
    );
  }
  return summary;
}
