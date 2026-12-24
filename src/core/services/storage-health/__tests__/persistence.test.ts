import { describe, expect, it, vi } from 'vitest';
import {
  ensurePersistentStorage,
  formatBytes,
  type StorageManagerLike,
} from '../persistence';

describe('ensurePersistentStorage', () => {
  it('reports unsupported when the StorageManager API is missing', async () => {
    expect(await ensurePersistentStorage(undefined)).toEqual({ state: 'unsupported' });
    expect(await ensurePersistentStorage({})).toEqual({ state: 'unsupported' });
  });

  it('does not re-request when the origin is already persisted', async () => {
    const persist = vi.fn(async () => true);
    const manager: StorageManagerLike = {
      persisted: async () => true,
      persist,
      estimate: async () => ({ usage: 10, quota: 100 }),
    };
    expect(await ensurePersistentStorage(manager)).toEqual({
      state: 'persisted',
      usageBytes: 10,
      quotaBytes: 100,
    });
    expect(persist).not.toHaveBeenCalled();
  });

  it('requests persistence when missing and reports the real grant result', async () => {
    const granted = await ensurePersistentStorage({
      persisted: async () => false,
      persist: async () => true,
    });
    expect(granted.state).toBe('persisted');

    const denied = await ensurePersistentStorage({
      persisted: async () => false,
      persist: async () => false,
    });
    expect(denied).toEqual({ state: 'not-persisted' });
  });

  it('never throws: API errors become not-persisted and broken estimates are dropped', async () => {
    const result = await ensurePersistentStorage({
      persisted: async () => {
        throw new Error('SecurityError');
      },
      persist: async () => true,
      estimate: async () => {
        throw new Error('estimate failed');
      },
    });
    expect(result).toEqual({ state: 'not-persisted' });
  });

  it('formats byte counts for teacher-facing copy', () => {
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatBytes(3 * 1024 * 1024 * 1024)).toBe('3.0 GB');
  });
});
