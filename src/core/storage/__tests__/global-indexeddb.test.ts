import { afterEach, describe, expect, it } from 'vitest';
import type { ClassProfile } from '../../schema/memory';
import { DexieStorageAdapter, createLexiDeckDB } from '../index';

const DB_NAME = 'lexideck-global-indexeddb-setup';
const opened: DexieStorageAdapter[] = [];

afterEach(async () => {
  for (const adapter of opened.splice(0)) {
    adapter.close();
    await adapter.db.delete();
  }
});

describe('global IndexedDB test setup', () => {
  it('provides IndexedDB without a per-file fake-indexeddb import', async () => {
    const adapter = new DexieStorageAdapter(createLexiDeckDB(DB_NAME));
    opened.push(adapter);
    const profile: ClassProfile = {
      schemaVersion: 1,
      id: 'c-global',
      name: '高一(1)班',
      grade: '高一',
      createdAt: 1,
    };

    await adapter.saveClass(profile);

    expect(await adapter.listClasses()).toEqual([profile]);
  });
});
