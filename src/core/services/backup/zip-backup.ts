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
import type { MemoryEvent } from '../../schema';

const MANIFEST_VERSION = 1;

const ManifestSchema = z.object({
  formatVersion: z.literal(MANIFEST_VERSION),
  exportedAt: z.string(),
  counts: z.object({
    classes: z.number().int().nonnegative(),
    materials: z.number().int().nonnegative(),
    memoryEvents: z.number().int().nonnegative(),
    mediaAssets: z.number().int().nonnegative(),
  }),
});

const BackupDbSchema = z.object({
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

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function backupFilename(date: Date): string {
  return `lexideck-backup-${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}.zip`;
}

function parseJson(raw: string, label: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new Error(`备份文件中的 ${label} 不是合法 JSON`);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function rawLabel(prefix: string, raw: unknown): string {
  if (isRecord(raw) && typeof raw.id === 'string' && raw.id !== '') {
    return `${prefix} ${raw.id}`;
  }
  return prefix;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function bytesToBlob(bytes: Uint8Array, mimeType: string): Blob {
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

  const eventsById = new Map<string, MemoryEvent>();
  for (const profile of classes) {
    const events = await storage.queryMemoryEvents({ classId: profile.id });
    for (const event of events) {
      eventsById.set(event.id, event);
    }
  }
  const memoryEvents = [...eventsById.values()];

  const assetIds = new Set<string>();
  for (const material of materials) {
    for (const block of material.blocks) {
      if (block.type === 'listening_sync' && block.audioAssetId !== undefined) {
        assetIds.add(block.audioAssetId);
      }
    }
  }
  const mediaAssets = [];
  for (const assetId of assetIds) {
    const asset = await storage.getMediaAsset(assetId);
    if (asset !== undefined && asset !== null) {
      mediaAssets.push(asset);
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

  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('db.json', JSON.stringify(db, null, 2));
  for (const asset of mediaAssets) {
    const buffer = await asset.blob.arrayBuffer();
    zip.file(`media/${asset.id}`, buffer);
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  return { blob, filename: backupFilename(new Date()), stats: counts };
}

/**
 * Imports a .zip backup using merge/upsert semantics: records with the same id
 * overwrite local ones while unrelated local data is preserved.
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
    parseJson(await manifestEntry.async('string'), 'manifest.json'),
  );
  if (!manifestParsed.success) {
    throw new Error('备份文件 manifest.json 格式无效或版本不受支持');
  }
  const manifest = manifestParsed.data;

  const dbEntry = zip.file('db.json');
  if (dbEntry === null) {
    throw new Error('备份文件缺少 db.json');
  }
  const dbParsed = BackupDbSchema.safeParse(parseJson(await dbEntry.async('string'), 'db.json'));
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

  for (const raw of db.classes) {
    try {
      await storage.saveClass(migrateClassProfile(raw));
      summary.classes += 1;
    } catch (error) {
      summary.skipped.push(`${rawLabel('班级', raw)}：${describeError(error)}`);
    }
  }
  for (const raw of db.materials) {
    try {
      await storage.saveMaterial(migrateMaterial(raw));
      summary.materials += 1;
    } catch (error) {
      summary.skipped.push(`${rawLabel('资料', raw)}：${describeError(error)}`);
    }
  }
  for (const raw of db.mediaMeta) {
    try {
      const meta = MediaAssetMetaSchema.parse(raw);
      const entry = zip.file(`media/${meta.id}`);
      if (entry === null) {
        summary.skipped.push(`音频 ${meta.id}：备份中缺少音频文件`);
        continue;
      }
      const bytes = await entry.async('uint8array');
      const asset = migrateMediaAsset({
        ...meta,
        blob: bytesToBlob(bytes, meta.mimeType),
      });
      await storage.saveMediaAsset(asset);
      summary.mediaAssets += 1;
    } catch (error) {
      summary.skipped.push(`${rawLabel('音频', raw)}：${describeError(error)}`);
    }
  }
  for (const raw of db.memoryEvents) {
    try {
      const event = migrateMemoryEvent(raw);
      if (event.type === 'QUESTION_RESULT') {
        await storage.upsertQuestionResult(event);
      } else {
        await storage.appendMemoryEvent(event);
      }
      summary.memoryEvents += 1;
    } catch (error) {
      summary.skipped.push(`${rawLabel('记忆记录', raw)}：${describeError(error)}`);
    }
  }
  return summary;
}
