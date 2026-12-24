/**
 * E2E: a corrupted IndexedDB row must not brick the app (real <App />, real
 * Dexie). The broken row is hidden with an honest notice, stays untouched in
 * storage, and is carried verbatim inside the next .zip backup.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import JSZip from 'jszip';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import { exportLibraryZip } from '../../core/services/backup/zip-backup';
import { createE2EAdapter, renderE2EApp, resetE2EState, teardownE2E, waitForLibrary } from './e2e-harness';

let adapter: DexieStorageAdapter | null = null;

afterEach(async () => {
  await teardownE2E(adapter);
  adapter = null;
});

describe('E2E data resilience: corrupted rows', () => {
  it('boots to the library, warns about the hidden row and keeps it in the backup', async () => {
    resetE2EState('#/library');
    adapter = createE2EAdapter();
    await adapter.db.open();
    await adapter.db.table('materials').put({
      id: 'broken-material',
      schemaVersion: 1,
      title: 12345,
      blocks: 'not-an-array',
    });

    renderE2EApp(adapter);
    const library = await waitForLibrary();

    const notice = await within(library).findByTestId('quarantine-notice');
    expect(notice.textContent).toContain('1 条本机记录已损坏');
    expect(screen.queryByTestId('app-error')).toBeNull();
    // The raw row is untouched in IndexedDB.
    expect(await adapter.db.table('materials').get('broken-material')).toMatchObject({ title: 12345 });

    const result = await exportLibraryZip(adapter);
    expect(result.quarantined).toBe(1);
    const zip = await JSZip.loadAsync(await result.blob.arrayBuffer());
    const dbEntry = zip.file('db.json');
    expect(dbEntry).not.toBeNull();
    const db = JSON.parse((await dbEntry?.async('string')) ?? '{}') as {
      quarantined?: { table: string; id: string; raw: { title: unknown } }[];
    };
    expect(db.quarantined).toEqual([
      expect.objectContaining({ table: 'materials', id: 'broken-material', raw: expect.objectContaining({ title: 12345 }) }),
    ]);
  });
});
