import {
  MediaAssetMetaSchema,
  mediaAssetToMeta,
  migrateClassProfile,
  migrateMaterial,
  migrateMediaAsset,
  migrateMemoryEvent,
} from '../schema';
import type { ClassProfile, Material, MediaAsset, MemoryEvent } from '../schema';
import type {
  IStorageAdapter,
  MemoryQueryFilter,
  QuestionResultEvent,
  StorageBackendInfo,
} from './adapter';
import { QuarantineLog } from './quarantine';
import type { QuarantinedRecord } from './quarantine';
import {
  compareClassProfiles,
  compareEvents,
  compareMaterials,
  compareMediaAssets,
  matchesFilter,
} from './query-utils';

export const DEFAULT_LOCAL_STORE_URL = '/api/local-store';
const DEVICE_META_PREFIX = 'lexideck.deviceMeta.';

export interface FileServerAdapterOptions {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

interface HealthResponse {
  ok?: boolean;
  mode?: string;
  dataDir?: string;
  snapshotCount?: number;
  updatedAt?: number | null;
}

function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary);
}

function readDeviceStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function isDeviceScopedMetaKey(key: string): boolean {
  return key.startsWith('ui.');
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown };
    if (typeof body.error === 'string' && body.error !== '') return body.error;
  } catch {
    // Fall back to status text.
  }
  return `${response.status} ${response.statusText}`.trim();
}

/**
 * Probes whether the local Node file-store companion service is reachable.
 * Never throws: returns `false` on timeout, non-200, or invalid payload so the
 * app cleanly falls back to IndexedDB.
 */
export async function probeLocalFileStore(
  baseUrl: string = DEFAULT_LOCAL_STORE_URL,
  timeoutMs: number = 800,
  fetchImpl?: typeof fetch,
): Promise<boolean> {
  const fetcher = fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined);
  if (fetcher === undefined) return false;
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetcher(`${baseUrl}/health`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) return false;
    const data = (await response.json()) as HealthResponse;
    return data.ok === true && data.mode === 'file-server';
  } catch {
    return false;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

/**
 * `IStorageAdapter` backed by the local loopback file-store service.
 * Keeps data in plain readable `data/` files on disk/USB while routing
 * per-device UI preferences (`ui.*`) to `localStorage` so desktop and
 * classroom big-screen font sizes stay independent.
 */
export class FileServerStorageAdapter implements IStorageAdapter {
  readonly backendKind = 'file-server' as const;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly quarantine = new QuarantineLog();

  constructor(options: FileServerAdapterOptions = {}) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_LOCAL_STORE_URL).replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? fetch.bind(globalThis);
  }

  listQuarantined(): QuarantinedRecord[] {
    return this.quarantine.list();
  }

  private async request(path: string, init?: RequestInit): Promise<Response> {
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      ...init,
      cache: 'no-store',
    });
    if (!response.ok && response.status !== 404) {
      throw new Error(`本地文件库请求失败：${await readErrorMessage(response)}`);
    }
    return response;
  }

  private async requestJson<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await this.request(path, init);
    if (response.status === 404) {
      throw new Error(`本地文件库中未找到记录：${path}`);
    }
    return (await response.json()) as T;
  }

  async getBackendInfo(): Promise<StorageBackendInfo | null> {
    try {
      const response = await this.request('/health');
      if (!response.ok) return null;
      const data = (await response.json()) as HealthResponse;
      if (data.ok !== true) return null;
      return {
        kind: 'file-server',
        dataDir: data.dataDir,
        snapshotCount: data.snapshotCount,
        updatedAt: data.updatedAt ?? null,
      };
    } catch {
      return null;
    }
  }

  async createSnapshot(reason: string = 'manual'): Promise<void> {
    await this.request('/snapshot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    });
  }

  // --- Materials ---------------------------------------------------------

  async getMaterial(id: string): Promise<Material | undefined> {
    const response = await this.request(`/materials/${encodeURIComponent(id)}`);
    if (response.status === 404) return undefined;
    return migrateMaterial(await response.json());
  }

  async listMaterials(): Promise<Material[]> {
    const raw = await this.requestJson<unknown[]>('/materials');
    return this.quarantine.migrateAll('materials', raw, migrateMaterial).sort(compareMaterials);
  }

  async saveMaterial(material: Material): Promise<void> {
    const migrated = migrateMaterial(material);
    await this.request(`/materials/${encodeURIComponent(migrated.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(migrated),
    });
    this.quarantine.resolve('materials', migrated.id);
  }

  async deleteMaterial(id: string): Promise<void> {
    await this.request(`/materials/${encodeURIComponent(id)}`, { method: 'DELETE' });
    this.quarantine.resolve('materials', id);
  }

  // --- Class profiles ----------------------------------------------------

  async listClasses(): Promise<ClassProfile[]> {
    const raw = await this.requestJson<unknown[]>('/classes');
    return this.quarantine
      .migrateAll('class_profiles', raw, migrateClassProfile)
      .sort(compareClassProfiles);
  }

  async saveClass(profile: ClassProfile): Promise<void> {
    const migrated = migrateClassProfile(profile);
    await this.request(`/classes/${encodeURIComponent(migrated.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(migrated),
    });
    this.quarantine.resolve('class_profiles', migrated.id);
  }

  async deleteClass(id: string): Promise<void> {
    await this.request(`/classes/${encodeURIComponent(id)}`, { method: 'DELETE' });
    this.quarantine.resolve('class_profiles', id);
  }

  // --- Memory events -----------------------------------------------------

  async appendMemoryEvent(event: MemoryEvent): Promise<void> {
    const migrated = migrateMemoryEvent(event);
    await this.request(`/memory-events/${encodeURIComponent(migrated.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(migrated),
    });
    this.quarantine.resolve('memory_events', migrated.id);
  }

  async queryMemoryEvents(filter: MemoryQueryFilter = {}): Promise<MemoryEvent[]> {
    const raw = await this.requestJson<unknown[]>('/memory-events');
    return this.quarantine
      .migrateAll('memory_events', raw, migrateMemoryEvent)
      .filter((event) => matchesFilter(event, filter))
      .sort(compareEvents);
  }

  async upsertQuestionResult(event: QuestionResultEvent): Promise<void> {
    const migrated = migrateMemoryEvent(event);
    if (migrated.type !== 'QUESTION_RESULT') {
      throw new TypeError(
        `upsertQuestionResult requires a QUESTION_RESULT event; received ${migrated.type}`,
      );
    }
    await this.request('/memory-events/upsert-question-result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(migrated),
    });
  }

  async deleteMemoryEvent(id: string): Promise<void> {
    await this.request(`/memory-events/${encodeURIComponent(id)}`, { method: 'DELETE' });
    this.quarantine.resolve('memory_events', id);
  }

  // --- Media assets (binary stream, never base64 in JSON) ----------------

  async saveMediaAsset(asset: MediaAsset): Promise<void> {
    const migrated = migrateMediaAsset(asset);
    const meta = mediaAssetToMeta(migrated);
    const bytes = await migrated.blob.arrayBuffer();
    await this.request(`/media/${encodeURIComponent(migrated.id)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-LexiDeck-Media-Meta': encodeBase64Utf8(JSON.stringify(meta)),
      },
      body: bytes,
    });
    this.quarantine.resolve('media_assets', migrated.id);
  }

  async getMediaAsset(id: string): Promise<MediaAsset | undefined> {
    const encoded = encodeURIComponent(id);
    const metaRes = await this.request(`/media/${encoded}/meta`);
    if (metaRes.status === 404) return undefined;
    const meta = MediaAssetMetaSchema.parse(await metaRes.json());
    const blobRes = await this.request(`/media/${encoded}/blob`);
    if (blobRes.status === 404) return undefined;
    const buffer = await blobRes.arrayBuffer();
    const blob = new Blob([buffer], { type: meta.mimeType });
    return migrateMediaAsset({ ...meta, blob });
  }

  async listMediaByMaterial(materialId: string): Promise<MediaAsset[]> {
    const metas = await this.requestJson<unknown[]>(
      `/media?materialId=${encodeURIComponent(materialId)}`,
    );
    const assets: MediaAsset[] = [];
    for (const raw of metas) {
      try {
        const parsed = MediaAssetMetaSchema.parse(raw);
        const asset = await this.getMediaAsset(parsed.id);
        if (asset !== undefined) assets.push(asset);
      } catch {
        // Skip malformed media rows cleanly.
      }
    }
    return assets.sort(compareMediaAssets);
  }

  async deleteMediaAsset(id: string): Promise<void> {
    await this.request(`/media/${encodeURIComponent(id)}`, { method: 'DELETE' });
    this.quarantine.resolve('media_assets', id);
  }

  // --- Meta (device-scoped for `ui.*`, shared file store otherwise) ------

  async getMeta(key: string): Promise<unknown | undefined> {
    if (isDeviceScopedMetaKey(key)) {
      const store = readDeviceStorage();
      const raw = store?.getItem(`${DEVICE_META_PREFIX}${key}`);
      if (raw === null || raw === undefined) return undefined;
      try {
        return JSON.parse(raw) as unknown;
      } catch {
        return undefined;
      }
    }
    const response = await this.request(`/meta/${encodeURIComponent(key)}`);
    if (response.status === 404) return undefined;
    const payload = (await response.json()) as { value?: unknown };
    return payload.value;
  }

  async setMeta(key: string, value: unknown): Promise<void> {
    if (isDeviceScopedMetaKey(key)) {
      const store = readDeviceStorage();
      try {
        store?.setItem(`${DEVICE_META_PREFIX}${key}`, JSON.stringify(value));
      } catch {
        // Ignore localStorage quota/privacy errors for UI preferences.
      }
      return;
    }
    await this.request(`/meta/${encodeURIComponent(key)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value }),
    });
  }

  async deleteMeta(key: string): Promise<void> {
    if (isDeviceScopedMetaKey(key)) {
      readDeviceStorage()?.removeItem(`${DEVICE_META_PREFIX}${key}`);
      return;
    }
    await this.request(`/meta/${encodeURIComponent(key)}`, { method: 'DELETE' });
  }
}
