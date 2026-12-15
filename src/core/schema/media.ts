import { z } from 'zod';
import { CURRENT_SCHEMA_VERSION } from './common';

/**
 * Media assets are split into two shapes on purpose:
 *
 * - `MediaAssetMeta` is the JSON-serializable manifest record (also reused by
 *   the `.zip` backup manifest in Task 09). It carries `size` instead of the
 *   binary payload.
 * - `MediaAsset` is the runtime/persisted record: the same metadata plus the
 *   actual `Blob` stored in IndexedDB.
 *
 * Blob validation is intentionally structural/realm-tolerant (tag + shape)
 * instead of a strict `instanceof Blob`, because jsdom, Node and structured
 * clone may surface different Blob constructors. The `fake-indexeddb` Blob
 * round-trip itself is covered by the test setup shim in `src/test/setup.ts`.
 */
function isBlobLike(value: unknown): value is Blob {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const tag = Object.prototype.toString.call(value);
  if (tag !== '[object Blob]' && tag !== '[object File]') {
    return false;
  }
  try {
    const candidate = value as Partial<Blob>;
    if (
      typeof candidate.size !== 'number' ||
      typeof candidate.type !== 'string' ||
      typeof candidate.slice !== 'function'
    ) {
      return false;
    }
    // Brand check: `Blob.prototype.slice` requires a real Blob internal slot.
    // It rejects plain objects that spoof `Symbol.toStringTag` / shape, and
    // also rejects `Object.create(Blob.prototype)` (whose `size` getter throws),
    // while genuine jsdom/Node Blobs and Files still pass.
    void Blob.prototype.slice.call(value, 0, 0);
    return true;
  } catch {
    return false;
  }
}

/** Shared JSON-safe metadata. `size` is optional on the runtime record. */
const MediaAssetBaseSchema = z.object({
  schemaVersion: z.number().default(CURRENT_SCHEMA_VERSION),
  id: z.string(),
  materialId: z.string(),
  fileName: z.string(),
  mimeType: z.string(),
  size: z.number().int().nonnegative().optional(),
  createdAt: z.number(),
});

/**
 * JSON-serializable manifest shape for `.zip` backups and media listings.
 * `size` is mandatory here because there is no Blob to derive it from.
 */
export const MediaAssetMetaSchema = MediaAssetBaseSchema.extend({
  size: z.number().int().nonnegative(),
});

/**
 * Runtime shape stored in `media_assets`. `size` remains accepted (and
 * preserved when supplied) for backwards/forwards compatibility, but the
 * authoritative size is always `blob.size` via `mediaAssetToMeta`.
 */
export const MediaAssetSchema = MediaAssetBaseSchema.extend({
  blob: z.custom<Blob>(isBlobLike, { message: 'Expected a Blob' }),
});

export type MediaAssetMeta = z.infer<typeof MediaAssetMetaSchema>;
export type MediaAsset = z.infer<typeof MediaAssetSchema>;

/** Derives the JSON-safe manifest record from a runtime asset. */
export function mediaAssetToMeta(asset: MediaAsset): MediaAssetMeta {
  return MediaAssetMetaSchema.parse({
    schemaVersion: asset.schemaVersion,
    id: asset.id,
    materialId: asset.materialId,
    fileName: asset.fileName,
    mimeType: asset.mimeType,
    size: asset.blob.size,
    createdAt: asset.createdAt,
  });
}

/** Rehydrates a runtime asset from a manifest record and its binary Blob. */
export function mediaAssetFromMeta(
  meta: MediaAssetMeta,
  blob: Blob,
): MediaAsset {
  return MediaAssetSchema.parse({ ...meta, blob });
}

export { isBlobLike };
