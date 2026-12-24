import type JSZip from 'jszip';
import type { IStorageAdapter } from '../../storage/adapter';
import {
  mediaAssetToMeta,
  MediaAssetMetaSchema,
  migrateClassProfile,
  migrateMaterial,
  migrateMediaAsset,
  migrateMemoryEvent,
} from '../../schema';
import type { ClassProfile, Material, MediaAsset, MediaAssetMeta, MemoryEvent } from '../../schema';
import { createImportJournal, rollbackImport } from './import-journal';
import type { ImportJournal } from './import-journal';
import {
  BackupDbSchema,
  bytesToBlob,
  describeBackupError,
  formatBackupDate,
  MANIFEST_VERSION,
  ManifestSchema,
  parseBackupJson,
  rawBackupLabel,
} from './zip-backup';
import type { BackupExportResult, BackupPackType, BackupStats } from './zip-backup';

export interface LessonPackOptions {
  materialIds: readonly string[];
  classIds?: readonly string[];
  includeClassMemory?: boolean;
  note?: string;
}

export interface MemorySyncOptions {
  /** Inclusive lower bound (epoch ms). Defaults to local midnight today. */
  since?: number;
  classIds?: readonly string[];
  note?: string;
}

export interface MaterialDiffItem {
  id: string;
  title: string;
  incomingUpdatedAt: number;
}

export interface MaterialConflictItem {
  id: string;
  title: string;
  localTitle: string;
  localUpdatedAt: number;
  incomingUpdatedAt: number;
}

export interface BackupInspectResult {
  packType: BackupPackType;
  exportedAt: string;
  note?: string;
  materials: {
    added: MaterialDiffItem[];
    updated: MaterialDiffItem[];
    unchanged: MaterialDiffItem[];
    conflicts: MaterialConflictItem[];
  };
  classes: { added: number; existing: number };
  memoryEvents: {
    added: number;
    updated: number;
    keptLocalNewer: number;
    unchanged: number;
  };
  mediaAssets: { added: number; existing: number };
  skipped: string[];
  warnings: string[];
}

export interface SmartImportOptions {
  conflictStrategy?: 'keep-newer' | 'prefer-incoming';
  materialDecisions?: Record<string, 'keep-local' | 'use-incoming'>;
}

export interface SmartImportSummary {
  classesAdded: number;
  classesExisting: number;
  materialsAdded: number;
  materialsUpdated: number;
  materialsKeptLocal: number;
  materialsUnchanged: number;
  memoryAdded: number;
  memoryUpdated: number;
  memoryKeptLocal: number;
  memoryUnchanged: number;
  mediaAdded: number;
  mediaExisting: number;
  skipped: string[];
  warnings: string[];
}

interface ParsedArchive {
  zip: Awaited<ReturnType<typeof JSZip.loadAsync>>;
  packType: BackupPackType;
  exportedAt: string;
  note?: string;
  classes: ClassProfile[];
  materials: Material[];
  events: MemoryEvent[];
  mediaMetas: MediaAssetMeta[];
  skipped: string[];
  warnings: string[];
}

function eventTimestamp(event: MemoryEvent): number {
  return event.type === 'QUESTION_RESULT' ? event.updatedAt : event.createdAt;
}

function questionResultKey(event: Extract<MemoryEvent, { type: 'QUESTION_RESULT' }>): string {
  return `${event.classId}::${event.materialId}::${event.blockId}::${event.questionId}`;
}

export function startOfTodayMs(now: Date = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
}

function collectReferencedAssetIds(materials: readonly Material[]): Set<string> {
  const assetIds = new Set<string>();
  for (const material of materials) {
    for (const block of material.blocks) {
      if (block.type === 'listening_sync' && block.audioAssetId !== undefined) {
        assetIds.add(block.audioAssetId);
      }
    }
  }
  return assetIds;
}

async function buildPackZip(params: {
  packType: BackupPackType;
  filename: string;
  note?: string;
  classes: ClassProfile[];
  materials: Material[];
  memoryEvents: MemoryEvent[];
  mediaAssets: MediaAsset[];
}): Promise<BackupExportResult> {
  const mediaMeta = params.mediaAssets.map(mediaAssetToMeta);
  const stats: BackupStats = {
    classes: params.classes.length,
    materials: params.materials.length,
    memoryEvents: params.memoryEvents.length,
    mediaAssets: params.mediaAssets.length,
  };
  const manifest = {
    formatVersion: MANIFEST_VERSION,
    exportedAt: new Date().toISOString(),
    packType: params.packType,
    ...(params.note !== undefined && params.note !== '' ? { note: params.note } : {}),
    counts: stats,
  };
  const db = {
    classes: params.classes,
    materials: params.materials,
    memoryEvents: params.memoryEvents,
    mediaMeta,
  };
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('db.json', JSON.stringify(db, null, 2));
  for (const asset of params.mediaAssets) {
    zip.file(`media/${asset.id}`, await asset.blob.arrayBuffer());
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  return { blob, filename: params.filename, stats, quarantined: 0 };
}

/**
 * Exports selected materials, their referenced audio assets, and optional
 * class memory context so teachers can send a single lesson over WeChat/USB.
 */
export async function exportLessonPackZip(
  storage: IStorageAdapter,
  options: LessonPackOptions,
): Promise<BackupExportResult> {
  const materialIdSet = new Set(options.materialIds);
  if (materialIdSet.size === 0) {
    throw new Error('请至少选择一份要导出的资料');
  }
  const [allClasses, allMaterials] = await Promise.all([
    storage.listClasses(),
    storage.listMaterials(),
  ]);
  const materials = allMaterials.filter((item) => materialIdSet.has(item.id));
  if (materials.length === 0) {
    throw new Error('未找到选中的资料，可能已被删除');
  }
  const classIdSet =
    options.classIds !== undefined && options.classIds.length > 0
      ? new Set(options.classIds)
      : new Set(allClasses.map((item) => item.id));
  const classes = allClasses.filter((item) => classIdSet.has(item.id));

  let memoryEvents: MemoryEvent[] = [];
  if (options.includeClassMemory !== false) {
    const allEvents = await storage.queryMemoryEvents({});
    memoryEvents = allEvents.filter((event) => {
      if (classIdSet.size > 0 && !classIdSet.has(event.classId)) return false;
      if (materialIdSet.has(event.materialId)) return true;
      // Keep long-term vocab/question/sentence memory so callbacks work in class.
      return event.type !== 'ANNOTATION';
    });
  }

  const assetIds = collectReferencedAssetIds(materials);
  const mediaAssets: MediaAsset[] = [];
  for (const assetId of assetIds) {
    const asset = await storage.getMediaAsset(assetId).catch(() => undefined);
    if (asset !== undefined) {
      mediaAssets.push(asset);
    }
  }

  return buildPackZip({
    packType: 'lesson',
    filename: `lexideck-lesson-${formatBackupDate(new Date())}.zip`,
    note: options.note,
    classes,
    materials,
    memoryEvents,
    mediaAssets,
  });
}

/**
 * Exports only memory events (lookups, question ratings, saved sentences,
 * annotations) since `options.since` (default: local midnight today).
 */
export async function exportMemorySyncZip(
  storage: IStorageAdapter,
  options: MemorySyncOptions = {},
): Promise<BackupExportResult> {
  const since = options.since ?? startOfTodayMs();
  const classFilter =
    options.classIds !== undefined && options.classIds.length > 0
      ? new Set(options.classIds)
      : null;
  const [allClasses, allEvents] = await Promise.all([
    storage.listClasses(),
    storage.queryMemoryEvents({ since }),
  ]);
  const memoryEvents = allEvents.filter(
    (event) => classFilter === null || classFilter.has(event.classId),
  );
  const usedClassIds = new Set(memoryEvents.map((event) => event.classId));
  const classes = allClasses.filter((profile) => usedClassIds.has(profile.id));

  return buildPackZip({
    packType: 'memory',
    filename: `lexideck-classlog-${formatBackupDate(new Date())}.zip`,
    note: options.note,
    classes,
    materials: [],
    memoryEvents,
    mediaAssets: [],
  });
}

async function parseArchive(file: File): Promise<ParsedArchive> {
  const { default: JSZip } = await import('jszip');
  let zip: ParsedArchive['zip'];
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
  } catch {
    throw new Error('无法读取该 .zip 备份文件，请确认文件没有损坏');
  }
  const manifestEntry = zip.file('manifest.json');
  if (manifestEntry === null) throw new Error('备份文件缺少 manifest.json');
  const manifestParsed = ManifestSchema.safeParse(
    parseBackupJson(await manifestEntry.async('string'), 'manifest.json'),
  );
  if (!manifestParsed.success) {
    throw new Error('备份文件 manifest.json 格式无效或版本不受支持');
  }
  const manifest = manifestParsed.data;
  const dbEntry = zip.file('db.json');
  if (dbEntry === null) throw new Error('备份文件缺少 db.json');
  const dbParsed = BackupDbSchema.safeParse(
    parseBackupJson(await dbEntry.async('string'), 'db.json'),
  );
  if (!dbParsed.success) throw new Error('备份数据文件 db.json 结构无效');
  const db = dbParsed.data;

  const skipped: string[] = [];
  const warnings: string[] = [];
  const actual: BackupStats = {
    classes: db.classes.length,
    materials: db.materials.length,
    memoryEvents: db.memoryEvents.length,
    mediaAssets: db.mediaMeta.length,
  };
  for (const key of ['classes', 'materials', 'memoryEvents', 'mediaAssets'] as const) {
    if (manifest.counts[key] !== actual[key]) {
      warnings.push(
        `manifest 记录数量与实际数据不一致：${key}（${manifest.counts[key]} → ${actual[key]}）`,
      );
    }
  }

  const classes: ClassProfile[] = [];
  const materials: Material[] = [];
  const events: MemoryEvent[] = [];
  const mediaMetas: MediaAssetMeta[] = [];
  const collect = <T>(list: T[], raw: unknown, label: string, parse: (value: unknown) => T): void => {
    try {
      list.push(parse(raw));
    } catch (error) {
      skipped.push(`${rawBackupLabel(label, raw)}：${describeBackupError(error)}`);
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

  return {
    zip,
    packType: manifest.packType ?? 'full',
    exportedAt: manifest.exportedAt,
    note: manifest.note,
    classes,
    materials,
    events,
    mediaMetas,
    skipped,
    warnings,
  };
}

interface ComputedDiff {
  archive: ParsedArchive;
  classesToWrite: ClassProfile[];
  classesExisting: number;
  materialsAdded: Material[];
  materialsUpdated: Material[];
  materialsUnchanged: Material[];
  materialsConflict: { incoming: Material; local: Material }[];
  eventsAdded: MemoryEvent[];
  eventsUpdated: Extract<MemoryEvent, { type: 'QUESTION_RESULT' }>[];
  eventsKeptLocal: number;
  eventsUnchanged: number;
  mediaToWrite: MediaAssetMeta[];
  mediaExisting: number;
}

async function computeDiff(storage: IStorageAdapter, file: File): Promise<ComputedDiff> {
  const archive = await parseArchive(file);
  const [localClasses, localMaterials, localEvents] = await Promise.all([
    storage.listClasses(),
    storage.listMaterials(),
    storage.queryMemoryEvents({}),
  ]);
  const localClassIds = new Set(localClasses.map((item) => item.id));
  const localMaterialMap = new Map(localMaterials.map((item) => [item.id, item] as const));
  const localEventIds = new Set(localEvents.map((item) => item.id));
  const localResultMap = new Map<string, Extract<MemoryEvent, { type: 'QUESTION_RESULT' }>>();
  for (const event of localEvents) {
    if (event.type === 'QUESTION_RESULT') {
      localResultMap.set(questionResultKey(event), event);
    }
  }

  const classesToWrite: ClassProfile[] = [];
  let classesExisting = 0;
  for (const profile of archive.classes) {
    if (localClassIds.has(profile.id)) classesExisting += 1;
    else classesToWrite.push(profile);
  }

  const materialsAdded: Material[] = [];
  const materialsUpdated: Material[] = [];
  const materialsUnchanged: Material[] = [];
  const materialsConflict: { incoming: Material; local: Material }[] = [];
  for (const incoming of archive.materials) {
    const local = localMaterialMap.get(incoming.id);
    if (local === undefined) {
      materialsAdded.push(incoming);
    } else if (incoming.updatedAt > local.updatedAt) {
      materialsUpdated.push(incoming);
    } else if (incoming.updatedAt === local.updatedAt) {
      materialsUnchanged.push(incoming);
    } else {
      materialsConflict.push({ incoming, local });
    }
  }

  const eventsAdded: MemoryEvent[] = [];
  const eventsUpdated: Extract<MemoryEvent, { type: 'QUESTION_RESULT' }>[] = [];
  let eventsKeptLocal = 0;
  let eventsUnchanged = 0;
  for (const event of archive.events) {
    if (event.type === 'QUESTION_RESULT') {
      const existing = localResultMap.get(questionResultKey(event));
      if (existing === undefined) {
        eventsAdded.push(event);
      } else if (event.updatedAt > existing.updatedAt) {
        eventsUpdated.push(event);
      } else if (event.updatedAt === existing.updatedAt) {
        eventsUnchanged += 1;
      } else {
        eventsKeptLocal += 1;
      }
    } else if (localEventIds.has(event.id)) {
      eventsUnchanged += 1;
    } else {
      eventsAdded.push(event);
    }
  }

  const mediaToWrite: MediaAssetMeta[] = [];
  let mediaExisting = 0;
  for (const meta of archive.mediaMetas) {
    const existing = await storage.getMediaAsset(meta.id).catch(() => undefined);
    if (existing !== undefined && existing.blob.size === meta.size) {
      mediaExisting += 1;
    } else {
      mediaToWrite.push(meta);
    }
  }

  return {
    archive,
    classesToWrite,
    classesExisting,
    materialsAdded,
    materialsUpdated,
    materialsUnchanged,
    materialsConflict,
    eventsAdded,
    eventsUpdated,
    eventsKeptLocal,
    eventsUnchanged,
    mediaToWrite,
    mediaExisting,
  };
}

/** Read-only dry-run inspecting how a `.zip` package merges into local data. */
export async function inspectBackupZip(
  storage: IStorageAdapter,
  file: File,
): Promise<BackupInspectResult> {
  const diff = await computeDiff(storage, file);
  return {
    packType: diff.archive.packType,
    exportedAt: diff.archive.exportedAt,
    note: diff.archive.note,
    materials: {
      added: diff.materialsAdded.map((item) => ({
        id: item.id,
        title: item.title,
        incomingUpdatedAt: item.updatedAt,
      })),
      updated: diff.materialsUpdated.map((item) => ({
        id: item.id,
        title: item.title,
        incomingUpdatedAt: item.updatedAt,
      })),
      unchanged: diff.materialsUnchanged.map((item) => ({
        id: item.id,
        title: item.title,
        incomingUpdatedAt: item.updatedAt,
      })),
      conflicts: diff.materialsConflict.map(({ incoming, local }) => ({
        id: incoming.id,
        title: incoming.title,
        localTitle: local.title,
        localUpdatedAt: local.updatedAt,
        incomingUpdatedAt: incoming.updatedAt,
      })),
    },
    classes: { added: diff.classesToWrite.length, existing: diff.classesExisting },
    memoryEvents: {
      added: diff.eventsAdded.length,
      updated: diff.eventsUpdated.length,
      keptLocalNewer: diff.eventsKeptLocal,
      unchanged: diff.eventsUnchanged,
    },
    mediaAssets: { added: diff.mediaToWrite.length, existing: diff.mediaExisting },
    skipped: diff.archive.skipped,
    warnings: diff.archive.warnings,
  };
}

/**
 * Timestamp-aware merge import with rollback journal. Protects newer local
 * preparations by default while uniting memory events across classrooms.
 */
export async function smartImportBackupZip(
  storage: IStorageAdapter,
  file: File,
  options: SmartImportOptions = {},
): Promise<SmartImportSummary> {
  const conflictStrategy = options.conflictStrategy ?? 'keep-newer';
  const decisions = options.materialDecisions ?? {};
  const diff = await computeDiff(storage, file);

  const materialsToWrite: Material[] = [...diff.materialsAdded, ...diff.materialsUpdated];
  let materialsKeptLocal = 0;
  for (const { incoming } of diff.materialsConflict) {
    const decision = decisions[incoming.id];
    const useIncoming =
      decision === 'use-incoming' ||
      (decision === undefined && conflictStrategy === 'prefer-incoming');
    if (useIncoming) materialsToWrite.push(incoming);
    else materialsKeptLocal += 1;
  }

  // Trigger a safety snapshot when the active backend supports it.
  await storage.createSnapshot?.('before-import').catch(() => undefined);

  let journal: ImportJournal;
  try {
    journal = await createImportJournal(storage, {
      classIds: diff.classesToWrite.map((item) => item.id),
      materialIds: materialsToWrite.map((item) => item.id),
      mediaIds: diff.mediaToWrite.map((item) => item.id),
    });
  } catch (error) {
    throw new Error(`读取本机现有资料失败，已取消导入（未写入任何数据）：${describeBackupError(error)}`);
  }

  const skipped = [...diff.archive.skipped];
  let mediaAdded = 0;
  try {
    for (const profile of diff.classesToWrite) {
      await storage.saveClass(profile);
    }
    for (const material of materialsToWrite) {
      await storage.saveMaterial(material);
    }
    for (const meta of diff.mediaToWrite) {
      const entry = diff.archive.zip.file(`media/${meta.id}`);
      if (entry === null) throw new Error(`音频 ${meta.id} 在备份中消失`);
      let asset: MediaAsset;
      try {
        const bytes = await entry.async('uint8array');
        asset = migrateMediaAsset({ ...meta, blob: bytesToBlob(bytes, meta.mimeType) });
      } catch (error) {
        skipped.push(`音频 ${meta.id}：${describeBackupError(error)}`);
        continue;
      }
      await storage.saveMediaAsset(asset);
      mediaAdded += 1;
    }
    for (const event of [...diff.eventsAdded, ...diff.eventsUpdated]) {
      if (event.type === 'QUESTION_RESULT') {
        await storage.upsertQuestionResult(event);
      } else {
        await storage.appendMemoryEvent(event);
      }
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

  return {
    classesAdded: diff.classesToWrite.length,
    classesExisting: diff.classesExisting,
    materialsAdded: diff.materialsAdded.length,
    materialsUpdated: diff.materialsUpdated.length + (materialsToWrite.length - diff.materialsAdded.length - diff.materialsUpdated.length),
    materialsKeptLocal,
    materialsUnchanged: diff.materialsUnchanged.length,
    memoryAdded: diff.eventsAdded.length,
    memoryUpdated: diff.eventsUpdated.length,
    memoryKeptLocal: diff.eventsKeptLocal,
    memoryUnchanged: diff.eventsUnchanged,
    mediaAdded,
    mediaExisting: diff.mediaExisting,
    skipped,
    warnings: diff.archive.warnings,
  };
}

/** Ensures `eventTimestamp` stays exported for callers that need change counting. */
export { eventTimestamp };
