import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useStorage } from '../app/storage-context';
import { useAppStore } from '../app/useAppStore';
import type { Material } from '../core/schema';
import { LibraryFilters } from './library/LibraryFilters';
import { LibraryEmptyState, LibraryNoResults } from './library/LibraryStates';
import { LibraryTopbar } from './library/LibraryTopbar';
import { MaterialCard } from './library/MaterialCard';
import { QuarantineNotice } from './library/QuarantineNotice';
import { ApiSettingsModal } from './shared/ApiSettingsModal';
import {
  filterMaterials,
  isFilterActive,
  sourceFilterLabel,
} from './library/library-utils';
import type { SourceFilterValue } from './shared/material-labels';

interface DeleteErrorState {
  title: string;
  reason: string;
}

/**
 * Library home: search / filter saved materials, jump into the ingest track,
 * start teaching, create classes and delete materials with an inline confirm.
 *
 * Deletion goes through `IStorageAdapter.deleteMaterial` (cascading media and
 * annotations, preserving long-term memory) and only then updates the store,
 * so a failed write never makes the UI claim data was removed.
 */
export function LibraryPage(): ReactNode {
  const storage = useStorage();
  const materials = useAppStore((state) => state.materials);
  const openIngest = useAppStore((state) => state.openIngest);
  const openAnalytics = useAppStore((state) => state.openAnalytics);
  const openMaterial = useAppStore((state) => state.openMaterial);
  const removeMaterial = useAppStore((state) => state.removeMaterial);

  const [keyword, setKeyword] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilterValue>('all');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<DeleteErrorState | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const filterState = useMemo(() => ({ keyword, sourceFilter }), [keyword, sourceFilter]);
  const visibleMaterials = useMemo(
    () => filterMaterials(materials, filterState),
    [materials, filterState],
  );
  const filtersActive = isFilterActive(filterState);
  const libraryEmpty = materials.length === 0;
  const sourceLabel = sourceFilterLabel(sourceFilter);

  const clearDeleteState = (): void => {
    setPendingDeleteId(null);
    setDeleteError(null);
  };

  const handleKeywordChange = (next: string): void => {
    setKeyword(next);
    clearDeleteState();
  };

  const handleSourceFilterChange = (next: SourceFilterValue): void => {
    setSourceFilter(next);
    clearDeleteState();
  };

  const handleClearFilters = (): void => {
    setKeyword('');
    setSourceFilter('all');
    clearDeleteState();
  };

  const handleStartTeach = (material: Material): void => {
    openMaterial(material.id);
  };

  const handleRequestDelete = (material: Material): void => {
    setPendingDeleteId(material.id);
    setDeleteError(null);
  };

  const handleCancelDelete = (): void => {
    if (deletingId !== null) {
      return;
    }
    clearDeleteState();
  };

  const handleConfirmDelete = async (material: Material): Promise<void> => {
    if (deletingId !== null) {
      return;
    }
    setDeletingId(material.id);
    setDeleteError(null);
    try {
      await storage.deleteMaterial(material.id);
      removeMaterial(material.id);
      setPendingDeleteId((current) => (current === material.id ? null : current));
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : String(cause);
      setDeleteError({ title: material.title, reason });
    } finally {
      setDeletingId(null);
    }
  };

  const summary = libraryEmpty
    ? '还没有资料'
    : filtersActive
      ? `筛选出 ${visibleMaterials.length} / ${materials.length} 份资料`
      : `共 ${materials.length} 份资料`;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-800">
      <LibraryTopbar
        onQuickPaste={() => openIngest('quick')}
        onAiIngest={() => openIngest('ai')}
        onOpenApiSettings={() => setSettingsOpen(true)}
        onOpenAnalytics={openAnalytics}
      />
      <main
        data-testid="library-page"
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">资料库</h1>
            <p className="mt-1 text-sm text-slate-500">
              选一份资料开始讲评，或者把今天的练习贴进来。
            </p>
          </div>
          <p data-testid="library-count" className="text-sm text-slate-500">
            {summary}
          </p>
        </div>
        <LibraryFilters
          keyword={keyword}
          sourceFilter={sourceFilter}
          onKeywordChange={handleKeywordChange}
          onSourceFilterChange={handleSourceFilterChange}
        />
        <QuarantineNotice storage={storage} onOpenAnalytics={openAnalytics} />
        {deleteError !== null ? (
          <p
            role="alert"
            data-testid="delete-error"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            删除《{deleteError.title}》失败：{deleteError.reason}。资料没有被删除，请稍后重试。
          </p>
        ) : null}
        {libraryEmpty ? (
          <LibraryEmptyState
            onQuickPaste={() => openIngest('quick')}
            onAiIngest={() => openIngest('ai')}
          />
        ) : visibleMaterials.length === 0 ? (
          <LibraryNoResults
            keyword={keyword}
            sourceLabel={sourceFilter === 'all' ? '' : sourceLabel}
            onClearFilters={handleClearFilters}
            onQuickPaste={() => openIngest('quick')}
          />
        ) : (
          <ul
            data-testid="material-grid"
            className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
          >
            {visibleMaterials.map((material) => (
              <MaterialCard
                key={material.id}
                material={material}
                pendingDelete={pendingDeleteId === material.id}
                deleting={deletingId === material.id}
                onStartTeach={handleStartTeach}
                onRequestDelete={handleRequestDelete}
                onCancelDelete={handleCancelDelete}
                onConfirmDelete={(target) => {
                  void handleConfirmDelete(target);
                }}
              />
            ))}
          </ul>
        )}
      </main>
      {settingsOpen ? <ApiSettingsModal onClose={() => setSettingsOpen(false)} /> : null}
    </div>
  );
}

export default LibraryPage;
