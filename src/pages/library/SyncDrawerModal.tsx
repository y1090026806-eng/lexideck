import { useEffect, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { Download, FolderCheck, HardDrive, Upload, X } from 'lucide-react';
import { useStorage } from '../../app/storage-context';
import { useAppStore } from '../../app/useAppStore';
import { exportLibraryZip } from '../../core/services/backup/zip-backup';
import {
  exportLessonPackZip,
  exportMemorySyncZip,
} from '../../core/services/backup/sync-pack';
import {
  countPendingChanges,
  getLastExportAt,
  recordExportCompleted,
} from '../../core/services/backup/sync-tracker';
import type { PendingChangeCounts } from '../../core/services/backup/sync-tracker';
import type { StorageBackendInfo } from '../../core/storage/adapter';
import { downloadBlob } from '../shared/download-blob';

export interface SyncDrawerModalProps {
  onClose: () => void;
  onSelectImportFile: (file: File) => void;
  onExported: () => void;
}

/**
 * Classroom sync & portable pack modal: full backup, lesson pack (for WeChat
 * or USB), today's class memory return pack, and `.zip` merge import entry.
 */
export function SyncDrawerModal({
  onClose,
  onSelectImportFile,
  onExported,
}: SyncDrawerModalProps): ReactNode {
  const storage = useStorage();
  const materials = useAppStore((state) => state.materials);
  const currentClassId = useAppStore((state) => state.currentClassId);

  const [backendInfo, setBackendInfo] = useState<StorageBackendInfo | null>(null);
  const [pending, setPending] = useState<PendingChangeCounts | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    materials.length > 0 && materials[0] !== undefined ? [materials[0].id] : [],
  );
  const [busy, setBusy] = useState<'full' | 'lesson' | 'memory' | null>(null);
  const [status, setStatus] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const refreshMeta = (): void => {
    void (storage.getBackendInfo?.() ?? Promise.resolve(null)).then(setBackendInfo).catch(() => {});
    void countPendingChanges(storage, getLastExportAt()).then(setPending).catch(() => {});
  };

  useEffect(() => {
    refreshMeta();
  }, [storage]);

  const toggleMaterial = (id: string): void => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const runExport = async (
    kind: 'full' | 'lesson' | 'memory',
    action: () => ReturnType<typeof exportLibraryZip>,
    label: string,
  ): Promise<void> => {
    if (busy !== null) return;
    setBusy(kind);
    setStatus(null);
    try {
      const result = await action();
      downloadBlob(result.blob, result.filename);
      recordExportCompleted();
      onExported();
      refreshMeta();
      setStatus({
        tone: 'ok',
        text: `已导出${label}：${result.filename}（资料 ${result.stats.materials} · 记忆 ${result.stats.memoryEvents} · 音频 ${result.stats.mediaAssets}）`,
      });
    } catch (cause: unknown) {
      setStatus({
        tone: 'error',
        text: `导出失败：${cause instanceof Error ? cause.message : String(cause)}`,
      });
    } finally {
      setBusy(null);
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file !== undefined) {
      onSelectImportFile(file);
    }
  };

  const isFileServer = backendInfo?.kind === 'file-server';

  return (
    <div
      data-testid="sync-drawer-modal"
      role="dialog"
      aria-modal="true"
      aria-label="同步与带课随身包"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">同步 / 带课随身包</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              个人电脑备课 ↔ 教室大屏上课（支持 U 盘与微信传文件）
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭同步窗口"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm text-slate-700">
          <div
            className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs ${
              isFileServer
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            {isFileServer ? (
              <FolderCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <HardDrive className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <div className="min-w-0">
              {isFileServer ? (
                <>
                  <p className="font-semibold">本地文件库已自动落盘（防清缓存 / 防冰点还原）</p>
                  <p className="mt-0.5 break-all opacity-90">
                    目录：{backendInfo.dataDir ?? 'data/'}
                    {backendInfo.snapshotCount !== undefined
                      ? ` · 自动快照 ${backendInfo.snapshotCount} 份`
                      : ''}
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold">当前为浏览器本地模式（IndexedDB）</p>
                  <p className="mt-0.5 opacity-90">
                    {pending !== null && pending.total > 0
                      ? `自上次导出以来有 ${pending.materials} 份资料、${pending.memoryEvents} 条学情记录未备份，建议导出带走。`
                      : '暂无新的未导出变更。'}
                  </p>
                </>
              )}
            </div>
          </div>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              一、带去教室 / 传回电脑（导出）
            </h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="sync-export-full"
                disabled={busy !== null}
                onClick={() =>
                  void runExport('full', () => exportLibraryZip(storage), '整库完整包')
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {busy === 'full' ? '导出中…' : '导出整库完整包 (.zip)'}
              </button>
              <button
                type="button"
                data-testid="sync-export-memory"
                disabled={busy !== null}
                onClick={() =>
                  void runExport(
                    'memory',
                    () =>
                      exportMemorySyncZip(storage, {
                        classIds: currentClassId !== null ? [currentClassId] : undefined,
                      }),
                    '今日学情回传包',
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {busy === 'memory' ? '导出中…' : '导出今日学情回传包 (.zip)'}
              </button>
            </div>

            {materials.length > 0 ? (
              <div className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-700">
                    单课/多课随身包（仅打包所选资料、对应音频与旧词记忆，微信秒传）
                  </p>
                  <button
                    type="button"
                    data-testid="sync-export-lesson"
                    disabled={busy !== null || selectedIds.length === 0}
                    onClick={() =>
                      void runExport(
                        'lesson',
                        () =>
                          exportLessonPackZip(storage, {
                            materialIds: selectedIds,
                            classIds: currentClassId !== null ? [currentClassId] : undefined,
                          }),
                        '单课随身包',
                      )
                    }
                    className="shrink-0 rounded-md bg-sky-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-700 disabled:opacity-50"
                  >
                    {busy === 'lesson' ? '导出中…' : `导出随身包 (${selectedIds.length})`}
                  </button>
                </div>
                <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto">
                  {materials.map((item) => (
                    <li key={item.id}>
                      <label className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-slate-50">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(item.id)}
                          onChange={() => toggleMaterial(item.id)}
                          className="h-3.5 w-3.5 rounded border-slate-300"
                        />
                        <span className="truncate text-slate-700">{item.title}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          <section className="space-y-2 border-t border-slate-100 pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              二、合并收到的同步包（导入）
            </h3>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-sky-300 bg-sky-50/60 px-4 py-3 text-xs font-medium text-sky-700 hover:bg-sky-50">
              <Upload className="h-4 w-4" aria-hidden="true" />
              选择 .zip 同步包 / 备份文件（导入前可预览差异并防覆盖）
              <input
                type="file"
                data-testid="sync-import-input"
                accept=".zip,application/zip"
                className="sr-only"
                onChange={handleFileChange}
              />
            </label>
          </section>

          {status !== null ? (
            <p
              data-testid="sync-status"
              role={status.tone === 'error' ? 'alert' : 'status'}
              className={`rounded-lg border px-3 py-2 text-xs ${
                status.tone === 'error'
                  ? 'border-red-200 bg-red-50 text-red-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
              }`}
            >
              {status.text}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
