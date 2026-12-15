import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import {
  CURRENT_SCHEMA_VERSION, MIGRATIONS, SchemaMigrationError, migrateMediaAsset,
  runMigrations, type MediaAssetMeta, type SchemaMigration,
} from '../index';

const T = 1_700_000_000_000;
const BYTES = new Uint8Array([0x49, 0x44, 0x33, 0x04]);
const blob = new Blob([BYTES], { type: 'audio/mpeg' });
const base = { id: 'a1', materialId: 'm1', fileName: 'listening-1.mp3', mimeType: 'audio/mpeg', createdAt: T };
const meta: MediaAssetMeta = { schemaVersion: 1, ...base, size: BYTES.byteLength };
const step = (from: number, to: number, migrate: SchemaMigration['migrate']): SchemaMigration => ({ from, to, migrate });

function migrationErrorOf(fn: () => unknown): SchemaMigrationError {
  try { fn(); } catch (error) { if (error instanceof SchemaMigrationError) return error; throw error; }
  throw new Error('expected SchemaMigrationError but function returned');
}

function zodIssuePathOf(fn: () => unknown): Array<string | number> {
  try { fn(); } catch (error) { if (error instanceof ZodError) return error.issues[0]?.path ?? []; throw error; }
  throw new Error('expected ZodError but function returned');
}

describe('migrateMediaAsset 与 media_asset 迁移管线', () => {
  it('缺失 schemaVersion 按 v1 补齐并通过 Zod，保留 blob 且不修改入参', () => {
    const input = { ...base, blob };
    const result = migrateMediaAsset(input);
    expect(result.schemaVersion).toBe(1);
    expect(result).toEqual({ schemaVersion: 1, ...base, blob });
    expect(result.blob).toBe(blob);
    expect(Object.keys(result).sort()).toEqual(['blob', 'createdAt', 'fileName', 'id', 'materialId', 'mimeType', 'schemaVersion']);
    expect(input).toEqual({ ...base, blob });
    expect('schemaVersion' in input).toBe(false);
    expect(result).not.toBe(input);
  });

  it('显式 schemaVersion=1 与 size 被原样保留', () => {
    const result = migrateMediaAsset({ ...base, schemaVersion: 1, size: BYTES.byteLength, blob });
    expect(result).toEqual({ ...meta, blob });
    expect(result.blob).toBe(blob);
    expect(result.size).toBe(BYTES.byteLength);
  });

  it('migrateMediaAsset 经 Zod 剥离未知字段，runMigrations 本身保留未知字段', () => {
    const input = { ...base, blob, extra: 'keep-in-pipeline' };
    const pipeline = runMigrations('media_asset', input);
    expect(pipeline.schemaVersion).toBe(1);
    expect(pipeline.extra).toBe('keep-in-pipeline');
    expect(pipeline.blob).toBe(blob);
    expect(Object.keys(pipeline).sort()).toEqual(['blob', 'createdAt', 'extra', 'fileName', 'id', 'materialId', 'mimeType', 'schemaVersion']);
    const migrated = migrateMediaAsset(input);
    expect('extra' in migrated).toBe(false);
    expect(migrated).toEqual({ schemaVersion: 1, ...base, blob });
    expect(input.extra).toBe('keep-in-pipeline');
    expect('schemaVersion' in input).toBe(false);
  });

  it.each([
    ['缺 id', { ...base, id: undefined, blob }, ['id']],
    ['blob 为字符串', { ...base, blob: 'audio' }, ['blob']],
    ['blob 为普通对象', { ...base, blob: { size: 4, type: 'audio/mpeg', slice: () => blob } }, ['blob']],
    ['blob 为伪 tag 对象', { ...base, blob: { [Symbol.toStringTag]: 'Blob', size: 4, type: 'audio/mpeg', slice: () => blob } }, ['blob']],
    ['size 负数', { ...base, size: -1, blob }, ['size']],
  ] as Array<[string, unknown, Array<string | number>]>)('migrateMediaAsset 对非法实体抛 ZodError：%s（定位 %j）', (_name, bad, path) => {
    expect(() => migrateMediaAsset(bad)).toThrow(ZodError);
    expect(zodIssuePathOf(() => migrateMediaAsset(bad))).toEqual(path);
  });

  it.each([
    ['null', null], ['数组', []], ['字符串', 'media'], ['undefined', undefined],
  ] as Array<[string, unknown]>)('migrateMediaAsset 对非对象入参抛 SchemaMigrationError：%s', (_name, bad) => {
    const err = migrationErrorOf(() => migrateMediaAsset(bad));
    expect(err).toBeInstanceOf(SchemaMigrationError);
    expect(err.name).toBe('SchemaMigrationError');
    expect(err.kind).toBe('media_asset');
    expect(err.version).toBe(0);
    expect(err.detail).toBe('persisted record must be a plain object');
    expect(err.message).toBe('[media_asset] schema v0: persisted record must be a plain object');
  });

  it.each([
    ['0', 0, 0, 'schemaVersion must be a positive integer, received 0'],
    ['负数 -1', -1, -1, 'schemaVersion must be a positive integer, received -1'],
    ['浮点 1.5', 1.5, 1.5, 'schemaVersion must be a positive integer, received 1.5'],
    ['字符串 "1"', '1', 0, 'schemaVersion must be a positive integer, received "1"'],
  ] as Array<[string, unknown, number, string]>)('非法 schemaVersion 抛 SchemaMigrationError：%s', (_name, version, expectedVersion, detail) => {
    const input = { ...base, schemaVersion: version, blob };
    const err = migrationErrorOf(() => migrateMediaAsset(input));
    expect(err.kind).toBe('media_asset');
    expect(err.version).toBe(expectedVersion);
    expect(err.detail).toBe(detail);
    expect(err.message).toBe(`[media_asset] schema v${expectedVersion}: ${detail}`);
    expect(input.schemaVersion).toBe(version);
    expect(input.blob).toBe(blob);
  });

  it('未来版本 v2 抛 cannot downgrade，入参不修改；runMigrations 同错', () => {
    const input = { ...base, schemaVersion: 2, blob };
    const err = migrationErrorOf(() => migrateMediaAsset(input));
    expect(err).toBeInstanceOf(SchemaMigrationError);
    expect(err.kind).toBe('media_asset');
    expect(err.version).toBe(2);
    expect(err.detail).toBe('cannot downgrade from v2 to v1');
    expect(err.message).toBe('[media_asset] schema v2: cannot downgrade from v2 to v1');
    expect(input).toEqual({ ...base, schemaVersion: 2, blob });
    expect(migrationErrorOf(() => runMigrations('media_asset', input)).message).toBe(err.message);
    expect(input.schemaVersion).toBe(2);
  });

  it('默认注册表无 media_asset 迁移：targetVersion=2 报 no migration registered', () => {
    const input = { ...base, blob };
    const err = migrationErrorOf(() => runMigrations('media_asset', input, { targetVersion: 2 }));
    expect(err.kind).toBe('media_asset');
    expect(err.version).toBe(1);
    expect(err.detail).toBe('no migration registered from v1 toward v2');
    expect(err.message).toBe('[media_asset] schema v1: no migration registered from v1 toward v2');
    expect('schemaVersion' in input).toBe(false);
  });

  it('注入 media_asset 1→2 单步链：执行并盖章 v2，覆盖步骤伪造版本，入参不变', () => {
    const order: string[] = [];
    const chain: SchemaMigration[] = [step(1, 2, (data) => {
      order.push('1->2');
      return { ...data, codec: 'mp3', schemaVersion: 99 };
    })];
    const input = { ...base, blob };
    const result = runMigrations('media_asset', input, { migrations: chain, targetVersion: 2 });
    expect(order).toEqual(['1->2']);
    expect(result.schemaVersion).toBe(2);
    expect(result.codec).toBe('mp3');
    expect(result.blob).toBe(blob);
    expect(result).toEqual({ ...base, schemaVersion: 2, codec: 'mp3', blob });
    expect(input).toEqual({ ...base, blob });
    expect('schemaVersion' in input).toBe(false);
    expect('codec' in input).toBe(false);
  });

  it('注入 1→2→3 链：按 from 顺序执行并忽略无关步骤；缺省 targetVersion 时不执行', () => {
    const order: string[] = [];
    const chain: SchemaMigration[] = [
      step(2, 3, (data) => { order.push('2->3'); return { ...data, bitrateKbps: 128 }; }),
      step(5, 6, (data) => { order.push('5->6'); return data; }),
      step(1, 2, (data) => { order.push('1->2'); return { ...data, codec: 'mp3' }; }),
    ];
    const input = { ...base, blob };
    const result = runMigrations('media_asset', input, { migrations: chain, targetVersion: 3 });
    expect(order).toEqual(['1->2', '2->3']);
    expect(result.schemaVersion).toBe(3);
    expect(result).toMatchObject({ codec: 'mp3', bitrateKbps: 128 });
    expect(result.blob).toBe(blob);
    expect(input).toEqual({ ...base, blob });
    expect('schemaVersion' in input).toBe(false);
    const untouched = runMigrations('media_asset', input, { migrations: chain });
    expect(order).toEqual(['1->2', '2->3']);
    expect(untouched.schemaVersion).toBe(1);
    expect(untouched).toEqual({ ...base, schemaVersion: 1, blob });
    expect('codec' in untouched).toBe(false);
    expect('bitrateKbps' in untouched).toBe(false);
    expect(untouched.blob).toBe(blob);
    expect('schemaVersion' in input).toBe(false);
  });

  it('MIGRATIONS 基线：四类实体键齐全且 media_asset 为空', () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(1);
    expect(Object.keys(MIGRATIONS).sort()).toEqual(['class_profile', 'material', 'media_asset', 'memory_event']);
    expect(MIGRATIONS.media_asset).toEqual([]);
    expect(MIGRATIONS.media_asset).toHaveLength(0);
  });
});
