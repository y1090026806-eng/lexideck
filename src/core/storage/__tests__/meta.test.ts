import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  T0,
  countRows,
  createHarness,
  createPlainHarness,
  disposeHarnesses,
  materialFixture,
  readRaw,
  storesWithoutMeta,
} from './helpers';

afterEach(disposeHarnesses);

describe('meta store: set / get / delete', () => {
  it('sets, reads, overwrites and deletes values; missing keys read as undefined', async () => {
    const h = createHarness('meta-crud');
    const { adapter } = h;
    expect(await adapter.getMeta('missing')).toBeUndefined();
    expect(await countRows(h, 'meta')).toBe(0);

    await adapter.setMeta('seed:marker', { version: 1, seededAt: T0 });
    expect(await adapter.getMeta('seed:marker')).toEqual({
      version: 1,
      seededAt: T0,
    });

    // Overwriting the same key replaces the value in place.
    await adapter.setMeta('seed:marker', { version: 2, seededAt: T0 + 5 });
    expect(await adapter.getMeta('seed:marker')).toEqual({
      version: 2,
      seededAt: T0 + 5,
    });
    expect(await countRows(h, 'meta')).toBe(1);

    await adapter.setMeta('other', 'plain string');
    expect(await adapter.getMeta('other')).toBe('plain string');
    expect(await countRows(h, 'meta')).toBe(2);

    await adapter.deleteMeta('seed:marker');
    expect(await adapter.getMeta('seed:marker')).toBeUndefined();
    expect(await adapter.getMeta('other')).toBe('plain string');
    expect(await countRows(h, 'meta')).toBe(1);

    await expect(adapter.deleteMeta('missing')).resolves.toBeUndefined();
    expect(await countRows(h, 'meta')).toBe(1);
  });

  it('round-trips JSON-like values and preserves a stored null as null', async () => {
    const h = createHarness('meta-values');
    const { adapter } = h;
    const value = {
      list: [1, 'two', { three: true }],
      nested: { unicode: '晨读', flag: null },
    };

    await adapter.setMeta('object', value);
    await adapter.setMeta('number', 42);
    await adapter.setMeta('boolean', false);
    await adapter.setMeta('empty-string', '');
    await adapter.setMeta('null-value', null);

    expect(await adapter.getMeta('object')).toEqual(value);
    expect(await adapter.getMeta('number')).toBe(42);
    expect(await adapter.getMeta('boolean')).toBe(false);
    expect(await adapter.getMeta('empty-string')).toBe('');
    expect(await adapter.getMeta('null-value')).toBeNull();
    expect(await adapter.getMeta('never-set')).toBeUndefined();
  });

  it('persists values as versioned meta records', async () => {
    const h = createHarness('meta-record');
    const before = Date.now();
    await h.adapter.setMeta('k', { nested: [1, 2, 3] });
    const after = Date.now();

    const raw = await readRaw(h, 'meta', 'k');
    expect(raw).toBeDefined();
    expect(raw?.key).toBe('k');
    expect(raw?.value).toEqual({ nested: [1, 2, 3] });
    expect(raw?.schemaVersion).toBe(1);
    expect(typeof raw?.updatedAt).toBe('number');
    expect(raw?.updatedAt as number).toBeGreaterThanOrEqual(before);
    expect(raw?.updatedAt as number).toBeLessThanOrEqual(after);
  });

  it('keeps meta isolated per database', async () => {
    const a = createHarness('meta-isolation-a');
    const b = createHarness('meta-isolation-b');

    await a.adapter.setMeta('shared-key', 'only-in-a');

    expect(await a.adapter.getMeta('shared-key')).toBe('only-in-a');
    expect(await b.adapter.getMeta('shared-key')).toBeUndefined();
    expect(await countRows(a, 'meta')).toBe(1);
    expect(await countRows(b, 'meta')).toBe(0);
  });
});

describe('meta store without a meta table', () => {
  it('treats get/set/delete as no-ops when the database has no meta store', async () => {
    const h = createPlainHarness('meta-missing-table', storesWithoutMeta());
    const { adapter } = h;

    expect(await adapter.getMeta('anything')).toBeUndefined();
    await expect(adapter.setMeta('anything', { version: 1 })).resolves.toBeUndefined();
    await expect(adapter.deleteMeta('anything')).resolves.toBeUndefined();
    expect(await adapter.getMeta('anything')).toBeUndefined();

    // Meta no-ops never break the ordinary stores.
    const material = materialFixture('m-1', { title: '无 meta 表也可用' });
    await adapter.saveMaterial(material);
    expect(await adapter.getMaterial('m-1')).toEqual(material);
    expect(await countRows(h, 'materials')).toBe(1);
  });

  it('a plain Dexie database whose meta table is empty behaves like an empty meta store', async () => {
    const h = createPlainHarness('meta-empty-table');
    expect(await h.adapter.getMeta('missing')).toBeUndefined();
    await h.adapter.setMeta('k', 'v');
    expect(await h.adapter.getMeta('k')).toBe('v');
    await h.adapter.deleteMeta('k');
    expect(await h.adapter.getMeta('k')).toBeUndefined();
    await h.adapter.deleteMeta('k');
    expect(await countRows(h, 'meta')).toBe(0);
  });
});
