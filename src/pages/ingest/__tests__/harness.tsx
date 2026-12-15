import type { ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { Dexie } from 'dexie';
import { StorageProvider, createStorageAdapter } from '../../../app/storage-context';
import { useAppStore } from '../../../app/useAppStore';
import type { IngestTab } from '../../../app/useAppStore';
import { registerCoreBlocks } from '../../../blocks';
import type { Material } from '../../../core/schema';
import type { DexieStorageAdapter } from '../../../core/storage/dexie-adapter';
import { IngestWorkbench } from '../../IngestWorkbench';

const adapters: DexieStorageAdapter[] = [];

export function newAdapter(): DexieStorageAdapter {
  const adapter = createStorageAdapter(
    `lexideck-ingest-${adapters.length + 1}-${Date.now().toString(36)}`,
  );
  adapters.push(adapter);
  return adapter;
}

/** Close and delete every Dexie database opened by this test file. */
export async function disposeAdapters(): Promise<void> {
  for (const adapter of adapters.splice(0)) {
    if (adapter.db.isOpen()) {
      adapter.db.close();
    }
    await Dexie.delete(adapter.dbName);
  }
}

/** Reset the global zustand store to a clean ingest-route state (real store, no mocks). */
export function resetStore(ingestTab: IngestTab = 'ai'): void {
  window.history.replaceState(null, '', '/');
  useAppStore.setState({
    route: 'ingest',
    classes: [],
    currentClassId: null,
    materials: [],
    activeMaterialId: null,
    activeBlockId: null,
    stageMode: 'teach',
    ingestTab,
  });
}

export interface RenderedWorkbench {
  adapter: DexieStorageAdapter;
  storedMaterials: () => Promise<Material[]>;
  storedMaterial: (id: string) => Promise<Material | undefined>;
}

/** Render the real IngestWorkbench against a unique real Dexie database. */
export function renderWorkbench(initialTab: IngestTab = 'ai'): RenderedWorkbench {
  registerCoreBlocks();
  const adapter = newAdapter();
  resetStore(initialTab);
  render(
    <StorageProvider storage={adapter}>
      <IngestWorkbench />
    </StorageProvider>,
  );
  return {
    adapter,
    storedMaterials: () => adapter.listMaterials(),
    storedMaterial: (id) => adapter.getMaterial(id),
  };
}

/**
 * Minimal route host mirroring App.tsx: renders the workbench only while the
 * store route is `ingest`, otherwise a sentinel standing in for the library.
 */
function RouteHost(): ReactNode {
  const route = useAppStore((state) => state.route);
  return route === 'ingest' ? <IngestWorkbench /> : <div data-testid="route-library-sentinel" />;
}

/** Same as `renderWorkbench`, but with a route switch so `openLibrary()` is observable in the DOM. */
export function renderWorkbenchWithRouteHost(initialTab: IngestTab = 'ai'): RenderedWorkbench {
  registerCoreBlocks();
  const adapter = newAdapter();
  resetStore(initialTab);
  render(
    <StorageProvider storage={adapter}>
      <RouteHost />
    </StorageProvider>,
  );
  return {
    adapter,
    storedMaterials: () => adapter.listMaterials(),
    storedMaterial: (id) => adapter.getMaterial(id),
  };
}

/** Paste `raw` into the AI textarea and click "解析并进入快校台". */
export function submitAiRaw(raw: string): void {
  fireEvent.change(screen.getByTestId('ai-raw-input'), { target: { value: raw } });
  fireEvent.click(screen.getByTestId('parse-ai-material'));
}

/** The material title input, scoped to `material-meta` (material-level testids use the `material-*` namespace). */
export function materialTitleInput(): HTMLInputElement {
  return within(screen.getByTestId('material-meta')).getByTestId(
    'material-title-input',
  ) as HTMLInputElement;
}
