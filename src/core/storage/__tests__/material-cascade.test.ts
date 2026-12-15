import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  T0,
  annotationEvent,
  countRows,
  createHarness,
  disposeHarnesses,
  materialFixture,
  mediaFixture,
  questionResultEvent,
  savedSentenceEvent,
  wordLookupEvent,
} from './helpers';

afterEach(disposeHarnesses);

describe('deleteMaterial cascade', () => {
  it('removes the material, its media assets and only its ANNOTATION events', async () => {
    const h = createHarness('material-cascade');
    const { adapter } = h;
    await adapter.saveMaterial(materialFixture('m-1'));
    await adapter.saveMaterial(materialFixture('m-2'));

    await adapter.saveMediaAsset(
      mediaFixture('media-1a', 'm-1', T0, new Blob(['a'], { type: 'audio/mpeg' })),
    );
    await adapter.saveMediaAsset(
      mediaFixture('media-1b', 'm-1', T0 + 1, new Blob(['b'], { type: 'audio/mpeg' })),
    );
    await adapter.saveMediaAsset(
      mediaFixture('media-2a', 'm-2', T0, new Blob(['c'], { type: 'audio/mpeg' })),
    );

    await adapter.appendMemoryEvent(
      wordLookupEvent('e-keep-word', 'c-1', 'm-1', T0 + 10),
    );
    await adapter.appendMemoryEvent(
      questionResultEvent('e-keep-question', 'c-1', 'm-1', T0 + 20),
    );
    await adapter.appendMemoryEvent(
      savedSentenceEvent('e-keep-sentence', 'c-1', 'm-1', T0 + 30),
    );
    await adapter.appendMemoryEvent(
      annotationEvent('e-drop-annotation-1', 'c-1', 'm-1', T0 + 40),
    );
    // Same material, different class: still cascade-deleted.
    await adapter.appendMemoryEvent(
      annotationEvent('e-drop-annotation-2', 'c-2', 'm-1', T0 + 50),
    );
    await adapter.appendMemoryEvent(
      annotationEvent('e-keep-other-annotation', 'c-1', 'm-2', T0 + 60),
    );
    await adapter.appendMemoryEvent(
      wordLookupEvent('e-keep-other-word', 'c-1', 'm-2', T0 + 70),
    );

    await adapter.deleteMaterial('m-1');

    // Material and its media are gone; the other material's media remains.
    expect(await adapter.getMaterial('m-1')).toBeUndefined();
    expect((await adapter.listMaterials()).map((item) => item.id)).toEqual(['m-2']);
    expect(await adapter.getMediaAsset('media-1a')).toBeUndefined();
    expect(await adapter.getMediaAsset('media-1b')).toBeUndefined();
    expect(await adapter.listMediaAssets('m-1')).toEqual([]);
    expect((await adapter.listMediaAssets('m-2')).map((item) => item.id)).toEqual([
      'media-2a',
    ]);

    // Long-term memory of m-1 survives; only ANNOTATION events are dropped.
    const m1Events = await adapter.queryMemoryEvents({ materialId: 'm-1' });
    expect(m1Events.map((event) => event.id)).toEqual([
      'e-keep-word',
      'e-keep-question',
      'e-keep-sentence',
    ]);
    expect(m1Events.map((event) => event.type).sort()).toEqual([
      'QUESTION_RESULT',
      'SAVED_SENTENCE',
      'WORD_LOOKUP',
    ]);

    // Other materials' annotations and words are untouched.
    const m2Events = await adapter.queryMemoryEvents({ materialId: 'm-2' });
    expect(m2Events.map((event) => event.id)).toEqual([
      'e-keep-other-annotation',
      'e-keep-other-word',
    ]);
    const annotations = await adapter.queryMemoryEvents({ type: 'ANNOTATION' });
    expect(annotations.map((event) => event.id)).toEqual([
      'e-keep-other-annotation',
    ]);

    // Raw row counts confirm the exact deletions (no partial cascade):
    // 3 kept events of m-1 + 2 kept events of m-2 survive.
    expect(await countRows(h, 'materials')).toBe(1);
    expect(await countRows(h, 'media_assets')).toBe(1);
    expect(await countRows(h, 'memory_events')).toBe(5);
  });

  it('deleting a missing material is a safe no-op', async () => {
    const h = createHarness('material-delete-missing');
    const { adapter } = h;
    await adapter.saveMaterial(materialFixture('m-1'));
    await adapter.saveMediaAsset(
      mediaFixture('media-1', 'm-1', T0, new Blob(['x'], { type: 'audio/mpeg' })),
    );
    await adapter.appendMemoryEvent(
      annotationEvent('e-a1', 'c-1', 'm-1', T0 + 1),
    );
    await adapter.appendMemoryEvent(
      wordLookupEvent('e-w1', 'c-1', 'm-1', T0 + 2),
    );

    await expect(adapter.deleteMaterial('does-not-exist')).resolves.toBeUndefined();

    expect((await adapter.listMaterials()).map((item) => item.id)).toEqual(['m-1']);
    expect((await adapter.listMediaAssets('m-1')).map((item) => item.id)).toEqual([
      'media-1',
    ]);
    expect(
      (await adapter.queryMemoryEvents({ materialId: 'm-1' })).map(
        (event) => event.id,
      ),
    ).toEqual(['e-a1', 'e-w1']);
    expect(await countRows(h, 'materials')).toBe(1);
    expect(await countRows(h, 'media_assets')).toBe(1);
    expect(await countRows(h, 'memory_events')).toBe(2);
  });

  it('cleans up orphaned media and ANNOTATION rows when the material row is already gone', async () => {
    const h = createHarness('material-delete-orphan');
    const { adapter } = h;
    await adapter.saveMediaAsset(
      mediaFixture('orphan-media', 'ghost', T0, new Blob(['g'], { type: 'audio/mpeg' })),
    );
    await adapter.appendMemoryEvent(
      annotationEvent('orphan-annotation', 'c-1', 'ghost', T0 + 1),
    );
    await adapter.appendMemoryEvent(
      wordLookupEvent('orphan-word', 'c-1', 'ghost', T0 + 2),
    );

    await expect(adapter.deleteMaterial('ghost')).resolves.toBeUndefined();

    expect(await countRows(h, 'materials')).toBe(0);
    expect(await countRows(h, 'media_assets')).toBe(0);
    expect(await countRows(h, 'memory_events')).toBe(1);
    expect(
      (await adapter.queryMemoryEvents({ materialId: 'ghost' })).map((event) => event.id),
    ).toEqual(['orphan-word']);
  });
});
