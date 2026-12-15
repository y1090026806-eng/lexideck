import { CURRENT_SCHEMA_VERSION } from './common';
import { MaterialSchema, type Material } from './material';
import { MediaAssetSchema, type MediaAsset } from './media';
import {
  ClassProfileSchema,
  MemoryEventSchema,
  type ClassProfile,
  type MemoryEvent,
} from './memory';

export type PersistedEntityKind =
  | 'material'
  | 'class_profile'
  | 'memory_event'
  | 'media_asset';

/**
 * A single forward migration. Migrations are pure data transforms; the
 * pipeline owns `schemaVersion` stamping so a step can never forget it.
 */
export interface SchemaMigration {
  readonly from: number;
  readonly to: number;
  migrate(data: Record<string, unknown>): Record<string, unknown>;
}

export class SchemaMigrationError extends Error {
  constructor(
    readonly kind: PersistedEntityKind,
    readonly version: number,
    readonly detail: string,
  ) {
    super(`[${kind}] schema v${version}: ${detail}`);
    this.name = 'SchemaMigrationError';
  }
}

/**
 * Registry of structural migrations. When CURRENT_SCHEMA_VERSION is bumped,
 * add the matching `from -> to` step here AND add a migration test.
 * v1 is the initial baseline, so no structural steps exist yet.
 */
export const MIGRATIONS: Record<PersistedEntityKind, readonly SchemaMigration[]> =
  {
    material: [],
    class_profile: [],
    memory_event: [],
    media_asset: [],
  };

export interface RunMigrationsOptions {
  /** Override the registry (used by tests/fixtures). Defaults to MIGRATIONS[kind]. */
  readonly migrations?: readonly SchemaMigration[];
  /** Override the destination version (used by tests). Defaults to CURRENT_SCHEMA_VERSION. */
  readonly targetVersion?: number;
}

const BASELINE_VERSION = 1;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readVersion(
  kind: PersistedEntityKind,
  record: Record<string, unknown>,
): number {
  const raw = record.schemaVersion;
  if (raw === undefined) {
    // Data persisted before schemaVersion existed is treated as the v1 baseline.
    return BASELINE_VERSION;
  }
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 1) {
    throw new SchemaMigrationError(
      kind,
      typeof raw === 'number' ? raw : 0,
      `schemaVersion must be a positive integer, received ${JSON.stringify(raw)}`,
    );
  }
  return raw;
}

/**
 * Runs the forward migration chain for a persisted entity and stamps the
 * resulting object with its final schemaVersion. Input is never mutated.
 */
export function runMigrations(
  kind: PersistedEntityKind,
  input: unknown,
  options: RunMigrationsOptions = {},
): Record<string, unknown> {
  if (!isPlainRecord(input)) {
    throw new SchemaMigrationError(
      kind,
      0,
      'persisted record must be a plain object',
    );
  }

  const targetVersion = options.targetVersion ?? CURRENT_SCHEMA_VERSION;
  if (!Number.isInteger(targetVersion) || targetVersion < 1) {
    throw new SchemaMigrationError(
      kind,
      targetVersion,
      'targetVersion must be a positive integer',
    );
  }

  const migrations = options.migrations ?? MIGRATIONS[kind];
  let currentVersion = readVersion(kind, input);

  if (currentVersion > targetVersion) {
    throw new SchemaMigrationError(
      kind,
      currentVersion,
      `cannot downgrade from v${currentVersion} to v${targetVersion}`,
    );
  }

  let current: Record<string, unknown> = {
    ...input,
    schemaVersion: currentVersion,
  };
  const applied = new Set<number>();

  while (currentVersion < targetVersion) {
    if (applied.has(currentVersion)) {
      throw new SchemaMigrationError(
        kind,
        currentVersion,
        'migration loop detected',
      );
    }

    const step = migrations.find(
      (migration) => migration.from === currentVersion,
    );
    if (!step) {
      throw new SchemaMigrationError(
        kind,
        currentVersion,
        `no migration registered from v${currentVersion} toward v${targetVersion}`,
      );
    }
    if (!Number.isInteger(step.to) || step.to <= currentVersion) {
      throw new SchemaMigrationError(
        kind,
        currentVersion,
        `migration must advance to a higher version, received v${step.to}`,
      );
    }
    if (step.to > targetVersion) {
      throw new SchemaMigrationError(
        kind,
        currentVersion,
        `migration v${step.from} -> v${step.to} overshoots target v${targetVersion}`,
      );
    }

    applied.add(currentVersion);
    const migrated = step.migrate({ ...current });
    if (!isPlainRecord(migrated)) {
      throw new SchemaMigrationError(
        kind,
        currentVersion,
        `migration v${step.from} -> v${step.to} must return a plain object`,
      );
    }

    current = { ...migrated, schemaVersion: step.to };
    currentVersion = step.to;
  }

  return current;
}

export function migrateMaterial(input: unknown): Material {
  return MaterialSchema.parse(runMigrations('material', input));
}

export function migrateClassProfile(input: unknown): ClassProfile {
  return ClassProfileSchema.parse(runMigrations('class_profile', input));
}

export function migrateMemoryEvent(input: unknown): MemoryEvent {
  return MemoryEventSchema.parse(runMigrations('memory_event', input));
}

export function migrateMediaAsset(input: unknown): MediaAsset {
  return MediaAssetSchema.parse(runMigrations('media_asset', input));
}
