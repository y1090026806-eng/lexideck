import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { MemoryEventSchema } from '../../schema/memory';
import { SchemaMigrationError } from '../../schema/migrations';
import {
  T0,
  annotationEvent,
  countRows,
  createHarness,
  disposeHarnesses,
  legacyRecord,
  putRaw,
  questionResultEvent,
  savedSentenceEvent,
  wordLookupEvent,
} from './helpers';

afterEach(disposeHarnesses);

describe('legacy raw memory records read through the adapter', () => {
  it('migrates raw rows lacking schemaVersion on read', async () => {
    const h = createHarness('memory-legacy-read');
    const rows = [
      legacyRecord(wordLookupEvent('raw-word', 'c-1', 'm-1', T0 + 1, { lemma: 'feel' })),
      legacyRecord(questionResultEvent('raw-question', 'c-1', 'm-1', T0 + 2)),
      legacyRecord(savedSentenceEvent('raw-sentence', 'c-1', 'm-1', T0 + 3)),
      legacyRecord(annotationEvent('raw-annotation', 'c-1', 'm-1', T0 + 4)),
    ];
    for (const row of rows) {
      await putRaw(h, 'memory_events', row);
    }
    // The rows really are persisted without schemaVersion before reading.
    expect(await countRows(h, 'memory_events')).toBe(4);

    const all = await h.adapter.queryMemoryEvents({});
    expect(all.map((event) => event.id)).toEqual([
      'raw-word',
      'raw-question',
      'raw-sentence',
      'raw-annotation',
    ]);
    for (const event of all) {
      expect(event.schemaVersion).toBe(1);
      expect(MemoryEventSchema.parse(event)).toEqual(event);
    }

    // Filtered reads take the same migration path as unfiltered reads.
    const filtered = await h.adapter.queryMemoryEvents({ classId: 'c-1' });
    expect(filtered).toHaveLength(4);
    expect(filtered.every((event) => event.schemaVersion === 1)).toBe(true);
    const byType = await h.adapter.queryMemoryEvents({ type: 'WORD_LOOKUP' });
    expect(byType.map((event) => event.id)).toEqual(['raw-word']);
    expect(byType[0]?.schemaVersion).toBe(1);

    // Reading legacy rows must not rewrite or drop them in the database.
    expect(await countRows(h, 'memory_events')).toBe(4);
  });

  it('rejects a raw row with a future schemaVersion on read', async () => {
    const h = createHarness('memory-legacy-future');
    await putRaw(h, 'memory_events', {
      ...wordLookupEvent('raw-future', 'c-1', 'm-1', T0 + 1),
      schemaVersion: 2,
    });

    await expect(h.adapter.queryMemoryEvents({})).rejects.toBeInstanceOf(
      SchemaMigrationError,
    );
    expect(
      (await h.adapter.queryMemoryEvents({ type: 'ANNOTATION' })).length,
    ).toBe(0);
  });

  it('rejects a raw row that fails the event schema on read', async () => {
    const h = createHarness('memory-legacy-invalid');
    await putRaw(h, 'memory_events', {
      ...legacyRecord(annotationEvent('raw-bad', 'c-1', 'm-1', T0 + 1)),
      style: 'strike',
    });

    await expect(h.adapter.queryMemoryEvents({})).rejects.toBeInstanceOf(ZodError);
    await expect(
      h.adapter.queryMemoryEvents({ materialId: 'm-1' }),
    ).rejects.toBeInstanceOf(ZodError);
  });
});
