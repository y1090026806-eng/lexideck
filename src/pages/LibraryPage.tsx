import { useEffect, useMemo, useState } from 'react';
import type { DragEvent, ReactNode } from 'react';
import { useStorage } from '../app/storage-context';
import { useAppStore } from '../app/useAppStore';
import type { Material } from '../core/schema';
import { exportLessonPackZip } from '../core/services/backup/sync-pack';
import type { SmartImportSummary } from '../core/services/backup/sync-pack';
import {
  countPendingChanges,
  getLastExportAt,
  recordExportCompleted,
} from '../core/services/backup/sync-tracker';
import { BackupImportModal } from './shared/BackupImportModal';
import { downloadBlob } from './shared/download-blob';
import { LibraryFilters } from './library/LibraryFilters';
import { LegacyMigrationBanner } from './library/LegacyMigrationBanner';
import { LibraryEmptyState, LibraryNoResults } from './library/LibraryStates';
import { LibraryTopbar } from './library/LibraryTopbar';
import { MaterialCard } from './library/MaterialCard';
import { QuarantineNotice } from './library/QuarantineNotice';
import { SyncDrawerModal } from './library/SyncDrawerModal';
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
  const currentClassId = useAppStore((state) => state.currentClassId);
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
  const [syncOpen, setSyncOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [draggingZip, setDraggingZip] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [syncTick, setSyncTick] = useState(0);
  const [syncBadge, setSyncBadge] = useState<{ kind: 'file-server' | 'pending'; count?: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (storage.backendKind === 'file-server') {
      setSyncBadge({ kind: 'file-server' });
      return () => {
        cancelled = true;
      };
    }
    void countPendingChanges(storage, getLastExportAt())
      .then((counts) => {
        if (!cancelled) {
          setSyncBadge(counts.total > 0 ? { kind: 'pending', count: counts.total } : null);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [storage, materials.length, syncTick]);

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

  const handleExportLesson = async (material: Material): Promise<void> => {
    setSyncNotice(null);
    try {
      const result = await exportLessonPackZip(storage, {
        materialIds: [material.id],
        classIds: currentClassId !== null ? [currentClassId] : undefined,
      });
      downloadBlob(result.blob, result.filename);
      recordExportCompleted();
      setSyncTick((value) => value + 1);
      setSyncNotice(`已导出《${material.title}》随身包：${result.filename}`);
    } catch (cause) {
      setSyncNotice(`导出随身包失败：${cause instanceof Error ? cause.message : String(cause)}`);
    }
  };

  const handleImported = (summary: SmartImportSummary): void => {
    setImportFile(null);
    setSyncOpen(false);
    setSyncTick((value) => value + 1);
    setSyncNotice(
      `合并完成：资料 +${summary.materialsAdded} / 更新 ${summary.materialsUpdated} / 保留本机 ${summary.materialsKeptLocal} · 记忆 +${summary.memoryAdded} / 更新 ${summary.memoryUpdated} · 音频 +${summary.mediaAdded}`,
    );
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>): void => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    if (!draggingZip) setDraggingZip(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>): void => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setDraggingZip(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    setDraggingZip(false);
    const file = event.dataTransfer.files[0];
    if (file !== undefined && file.name.toLowerCase().endsWith('.zip')) {
      setImportFile(file);
    } else if (file !== undefined) {
      setSyncNotice('仅支持拖入 .zip 格式的同步包或备份文件。');
    }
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
    <div
      className="relative flex min-h-screen flex-col bg-slate-50 text-slate-800"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {draggingZip ? (
        <div
          data-testid="library-drop-overlay"
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-sky-600/15 backdrop-blur-[1px]"
        >
          <div className="rounded-2xl border-2 border-dashed border-sky-500 bg-white px-8 py-6 text-base font-semibold text-sky-700 shadow-lg">
            松手即可预览并智能合并 .zip 同步包
          </div>
        </div>
      ) : null}
      <LibraryTopbar
        onQuickPaste={() => openIngest('quick')}
        onAiIngest={() => openIngest('ai')}
        onOpenApiSettings={() => setSettingsOpen(true)}
        onOpenAnalytics={openAnalytics}
        onOpenSync={() => setSyncOpen(true)}
        syncBadge={syncBadge}
      />
      <main
        data-testid="library-page"
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6"
      >
        <section className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-sm">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">资料库</h1>
              <p className="mt-0.5 text-xs text-slate-500">
                选一份资料直接开始讲评，或把今天的练习快速导入。
              </p>
            </div>
            <p data-testid="library-count" className="text-xs font-medium text-slate-500">
              {summary}
            </p>
          </div>
          <LibraryFilters
            keyword={keyword}
            sourceFilter={sourceFilter}
            onKeywordChange={handleKeywordChange}
            onSourceFilterChange={handleSourceFilterChange}
          />
        </section>
        <QuarantineNotice storage={storage} onOpenAnalytics={openAnalytics} />
        <LegacyMigrationBanner
          storage={storage}
          onMigrated={(message) => {
            setSyncTick((value) => value + 1);
            setSyncNotice(message);
          }}
        />
        {syncNotice !== null ? (
          <p
            role="status"
            data-testid="library-sync-notice"
            className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-800"
          >
            <span>{syncNotice}</span>
            <button
              type="button"
              onClick={() => setSyncNotice(null)}
              className="rounded px-1.5 py-0.5 text-xs text-sky-700 hover:bg-sky-100"
            >
              关闭
            </button>
          </p>
        ) : null}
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
                onExportLesson={(target) => {
                  void handleExportLesson(target);
                }}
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
      {syncOpen ? (
        <SyncDrawerModal
          onClose={() => setSyncOpen(false)}
          onExported={() => setSyncTick((value) => value + 1)}
          onSelectImportFile={(file) => {
            setSyncOpen(false);
            setImportFile(file);
          }}
        />
      ) : null}
      {importFile !== null ? (
        <BackupImportModal
          file={importFile}
          onClose={() => setImportFile(null)}
          onImported={handleImported}
        />
      ) : null}
    </div>
  );
}

export default LibraryPage;
