import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { BIG_SCREEN_FONT_PRESET, DESKTOP_FONT_PRESET } from '../font-settings';
import { useAppStore } from '../useAppStore';
import { exportLibraryZip } from '../../core/services/backup/zip-backup';
import {
  classProfileFixture,
  createHarness,
  disposeHarnesses,
  materialFixture,
} from '../../core/storage/__tests__/helpers';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import {
  createE2EAdapter,
  renderE2EApp,
  resetE2EState,
  teardownE2E,
  waitForLibrary,
} from './e2e-harness';

let adapter: DexieStorageAdapter | null = null;

afterEach(async () => {
  cleanup();
  await teardownE2E(adapter);
  await disposeHarnesses();
  adapter = null;
});

describe('classroom sync UI and big-screen font preset', () => {
  it('toggles one-tap big-screen font preset on and off in TeachStagePage', async () => {
    resetE2EState('#/library');
    adapter = createE2EAdapter();
    renderE2EApp(adapter);
    const library = await waitForLibrary();

    const firstStart = within(library).getAllByRole('button', { name: '开始讲评' })[0];
    expect(firstStart).toBeDefined();
    fireEvent.click(firstStart!);

    fireEvent.click(await screen.findByTestId('dock-tab-tools'));
    const toggle = await screen.findByTestId('big-screen-font-toggle');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(useAppStore.getState().passageFontSize).toBe(DESKTOP_FONT_PRESET.passageFontSize);
    expect(useAppStore.getState().questionFontSize).toBe(DESKTOP_FONT_PRESET.questionFontSize);

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(useAppStore.getState().passageFontSize).toBe(BIG_SCREEN_FONT_PRESET.passageFontSize);
    expect(useAppStore.getState().questionFontSize).toBe(BIG_SCREEN_FONT_PRESET.questionFontSize);
    expect(screen.getByTestId('passage-font-value')).toHaveTextContent(
      `${BIG_SCREEN_FONT_PRESET.passageFontSize}px`,
    );
    expect(screen.getByTestId('question-font-value')).toHaveTextContent(
      `${BIG_SCREEN_FONT_PRESET.questionFontSize}px`,
    );

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(useAppStore.getState().passageFontSize).toBe(DESKTOP_FONT_PRESET.passageFontSize);
    expect(useAppStore.getState().questionFontSize).toBe(DESKTOP_FONT_PRESET.questionFontSize);
  });

  it('opens sync drawer and previews conflict resolution on drag-and-drop .zip import', async () => {
    resetE2EState('#/library');
    adapter = createE2EAdapter();
    await adapter.saveClass(classProfileFixture('c-local', { name: '高一(1)班' }));
    await adapter.saveMaterial(
      materialFixture('m-shared', { title: '本机新版讲义', updatedAt: 9_000_000_000_000 }),
    );

    // Prepare an older package for the same material + one brand-new material.
    const packSource = createHarness('ui-drop-pack');
    await packSource.adapter.saveClass(classProfileFixture('c-local', { name: '高一(1)班' }));
    await packSource.adapter.saveMaterial(
      materialFixture('m-shared', { title: '旧版讲义', updatedAt: 1_000_000_000_000 }),
    );
    await packSource.adapter.saveMaterial(
      materialFixture('m-new', { title: '教室新增阅读', updatedAt: 5_000_000_000_000 }),
    );
    const exported = await exportLibraryZip(packSource.adapter);
    const zipFile = new File([exported.blob], exported.filename, { type: 'application/zip' });

    renderE2EApp(adapter);
    const library = await waitForLibrary();

    // Sync drawer opens from topbar.
    fireEvent.click(screen.getByTestId('open-sync-modal'));
    expect(await screen.findByTestId('sync-drawer-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '关闭同步窗口' }));

    // Drag-and-drop .zip onto the library opens the dry-run preview modal.
    fireEvent.drop(library, {
      dataTransfer: {
        types: ['Files'],
        files: [zipFile],
      },
    });

    const modal = await screen.findByTestId('backup-import-modal');
    expect(await within(modal).findByTestId('import-conflicts')).toBeInTheDocument();
    expect(within(modal).getByTestId('conflict-item-m-shared')).toHaveTextContent('本机新版讲义');

    fireEvent.click(within(modal).getByTestId('confirm-smart-import'));
    await waitFor(() => expect(screen.queryByTestId('backup-import-modal')).toBeNull());

    expect(await screen.findByTestId('library-sync-notice')).toHaveTextContent('保留本机 1');
    expect((await adapter.getMaterial('m-shared'))?.title).toBe('本机新版讲义');
    expect((await adapter.getMaterial('m-new'))?.title).toBe('教室新增阅读');
  });
});
