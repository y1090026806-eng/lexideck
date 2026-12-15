import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useAppStore } from '../../app/useAppStore';
import { CURRENT_SCHEMA_VERSION } from '../../core/schema';
import {
  CLASS_PROFILE,
  CUSTOM_MATERIAL,
  EXAM_MATERIAL,
  T0,
  disposeAdapters,
  renderLibrary,
  resetLibraryState,
  visibleCards,
} from '../library/__tests__/library-fixtures';

beforeEach(() => {
  resetLibraryState();
});

afterEach(async () => {
  cleanup();
  await disposeAdapters();
});

describe('LibraryPage delete confirmation', () => {
  it('取消不删除；确认后清理媒体与批注、保留长期记忆并更新列表', async () => {
    const adapter = await renderLibrary([CUSTOM_MATERIAL, EXAM_MATERIAL]);
    await adapter.appendMemoryEvent({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id: 'lookup-1',
      type: 'WORD_LOOKUP',
      classId: CLASS_PROFILE.id,
      materialId: 'mat-custom',
      blockId: 'b-custom',
      word: 'habit',
      lemma: 'habit',
      flaggedAsTricky: false,
      createdAt: T0,
    });
    await adapter.appendMemoryEvent({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id: 'note-1',
      type: 'ANNOTATION',
      classId: CLASS_PROFILE.id,
      materialId: 'mat-custom',
      blockId: 'b-custom',
      paragraphId: 'b-custom-p1',
      startOffset: 0,
      endOffset: 5,
      style: 'highlight',
      color: 'yellow',
      createdAt: T0,
    });
    await adapter.saveMediaAsset({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id: 'media-1',
      materialId: 'mat-custom',
      fileName: 'audio.mp3',
      mimeType: 'audio/mpeg',
      blob: new Blob(['audio'], { type: 'audio/mpeg' }),
      createdAt: T0,
    });

    const card = screen.getByTestId('material-card-mat-custom');
    fireEvent.click(within(card).getByTestId('delete-material-mat-custom'));
    const dialog = within(card).getByRole('alertdialog');
    expect(dialog).toHaveTextContent('将清理该资料的媒体与批注，但保留本班长期查词与错题记忆');
    expect(within(card).queryByTestId('start-teach-mat-custom')).not.toBeInTheDocument();

    fireEvent.click(within(card).getByTestId('cancel-delete-mat-custom'));
    expect(within(card).queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(within(card).getByTestId('start-teach-mat-custom')).toBeInTheDocument();
    expect(await adapter.getMaterial('mat-custom')).toBeDefined();
    expect(await adapter.listMediaByMaterial('mat-custom')).toHaveLength(1);

    // The open teacher route points at the material being deleted: the store
    // must bounce back to the library once deletion succeeds.
    useAppStore.setState({
      route: 'teach',
      activeMaterialId: 'mat-custom',
      activeBlockId: 'b-custom',
      stageMode: 'teach',
    });
    window.history.replaceState(null, '', '/#/teach/mat-custom');

    fireEvent.click(within(card).getByTestId('delete-material-mat-custom'));
    fireEvent.click(within(card).getByTestId('confirm-delete-mat-custom'));

    await waitFor(() => {
      expect(screen.queryByTestId('material-card-mat-custom')).not.toBeInTheDocument();
    });
    expect(visibleCards()).toHaveLength(1);
    expect(screen.getByTestId('material-card-mat-exam')).toBeInTheDocument();
    expect(screen.getByTestId('library-count')).toHaveTextContent('共 1 份资料');
    expect(await adapter.getMaterial('mat-custom')).toBeUndefined();
    expect((await adapter.listMaterials()).map((item) => item.id)).toEqual(['mat-exam']);
    expect(await adapter.listMediaByMaterial('mat-custom')).toHaveLength(0);
    expect((await adapter.queryMemoryEvents({ materialId: 'mat-custom' })).map((e) => e.id)).toEqual([
      'lookup-1',
    ]);
    expect(useAppStore.getState().materials.map((item) => item.id)).toEqual(['mat-exam']);
    expect(useAppStore.getState().activeMaterialId).toBeNull();
    expect(useAppStore.getState().route).toBe('library');
    expect(window.location.hash).toBe('#/library');
  });
});
