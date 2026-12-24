import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { useStorage } from '../../app/storage-context';
import { useAppStore } from '../../app/useAppStore';
import { inspectBackupZip, smartImportBackupZip } from '../../core/services/backup/sync-pack';
import type { BackupInspectResult, SmartImportSummary } from '../../core/services/backup/sync-pack';
import type { BackupPackType } from '../../core/services/backup/zip-backup';

const PACK_LABELS: Record<BackupPackType, string> = {
  full: '整库完整包',
  lesson: '单课随身包',
  memory: '课堂学情回传包',
};

function formatTime(value: number | string): string {
  const date = typeof value === 'number' ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export interface BackupImportModalProps {
  file: File;
  onClose: () => void;
  onImported: (summary: SmartImportSummary) => void;
}

/**
 * Dry-run preview & conflict resolution dialog for `.zip` sync/backup imports.
 * Protects newer local preparations by default while uniting memory events.
 */
export function BackupImportModal({
  file,
  onClose,
  onImported,
}: BackupImportModalProps): ReactNode {
  const storage = useStorage();
  const [inspect, setInspect] = useState<BackupInspectResult | null>(null);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [decisions, setDecisions] = useState<Record<string, 'keep-local' | 'use-incoming'>>({});
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setInspect(null);
    setInspectError(null);
    setImportError(null);
    setDecisions({});
    inspectBackupZip(storage, file)
      .then((result) => {
        if (cancelled) return;
        setInspect(result);
        const initial: Record<string, 'keep-local' | 'use-incoming'> = {};
        for (const conflict of result.materials.conflicts) {
          initial[conflict.id] = 'keep-local';
        }
        setDecisions(initial);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setInspectError(cause instanceof Error ? cause.message : String(cause));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [storage, file]);

  const setAllConflicts = (choice: 'keep-local' | 'use-incoming'): void => {
    if (inspect === null) return;
    const next: Record<string, 'keep-local' | 'use-incoming'> = {};
    for (const conflict of inspect.materials.conflicts) {
      next[conflict.id] = choice;
    }
    setDecisions(next);
  };

  const handleConfirm = async (): Promise<void> => {
    if (importing || inspect === null) return;
    setImporting(true);
    setImportError(null);
    try {
      const summary = await smartImportBackupZip(storage, file, {
        conflictStrategy: 'keep-newer',
        materialDecisions: decisions,
      });
      const [classes, materials] = await Promise.all([
        storage.listClasses(),
        storage.listMaterials(),
      ]);
      useAppStore.getState().hydrate(classes, materials);
      onImported(summary);
    } catch (cause: unknown) {
      setImportError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      data-testid="backup-import-modal"
      role="dialog"
      aria-modal="true"
      aria-label="导入差异预览与智能合并"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">导入差异预览与智能合并</h2>
            <p className="mt-0.5 truncate text-xs text-slate-500">{file.name}</p>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            aria-label="关闭导入预览"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm text-slate-700">
          {inspect === null && inspectError === null ? (
            <p className="py-6 text-center text-slate-500">正在检查备份内容并对比本机资料…</p>
          ) : null}

          {inspectError !== null ? (
            <p
              role="alert"
              data-testid="inspect-error"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700"
            >
              无法预览该文件：{inspectError}
            </p>
          ) : null}

          {inspect !== null ? (
            <>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
                <span className="font-semibold text-slate-800">
                  {PACK_LABELS[inspect.packType]}
                </span>
                <span className="mx-2 text-slate-300">|</span>
                <span>导出时间：{formatTime(inspect.exportedAt)}</span>
                {inspect.note ? (
                  <>
                    <span className="mx-2 text-slate-300">|</span>
                    <span>{inspect.note}</span>
                  </>
                ) : null}
              </div>

              <div
                data-testid="import-diff-summary"
                className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
              >
                <div className="rounded-lg border border-slate-200 p-2.5">
                  <p className="text-xs text-slate-500">资料</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    +{inspect.materials.added.length} / 更新 {inspect.materials.updated.length}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    未变 {inspect.materials.unchanged.length} · 冲突 {inspect.materials.conflicts.length}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-2.5">
                  <p className="text-xs text-slate-500">学情记忆</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    +{inspect.memoryEvents.added} / 更新 {inspect.memoryEvents.updated}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    未变 {inspect.memoryEvents.unchanged} · 保留较新 {inspect.memoryEvents.keptLocalNewer}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-2.5">
                  <p className="text-xs text-slate-500">班级</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    +{inspect.classes.added}
                  </p>
                  <p className="text-[11px] text-slate-400">已有 {inspect.classes.existing}</p>
                </div>
                <div className="rounded-lg border border-slate-200 p-2.5">
                  <p className="text-xs text-slate-500">听力音频</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    +{inspect.mediaAssets.added}
                  </p>
                  <p className="text-[11px] text-slate-400">已有 {inspect.mediaAssets.existing}</p>
                </div>
              </div>

              {inspect.materials.conflicts.length > 0 ? (
                <section
                  data-testid="import-conflicts"
                  className="rounded-xl border border-amber-200 bg-amber-50 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                      <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                      检测到 {inspect.materials.conflicts.length} 份本机版本更新的资料（默认保留本机）
                    </p>
                    <div className="flex gap-1.5 text-xs">
                      <button
                        type="button"
                        data-testid="conflict-keep-all-local"
                        onClick={() => setAllConflicts('keep-local')}
                        className="rounded border border-amber-300 bg-white px-2 py-0.5 text-amber-800 hover:bg-amber-100"
                      >
                        全部保留本机
                      </button>
                      <button
                        type="button"
                        data-testid="conflict-use-all-incoming"
                        onClick={() => setAllConflicts('use-incoming')}
                        className="rounded border border-amber-300 bg-white px-2 py-0.5 text-amber-800 hover:bg-amber-100"
                      >
                        全部用导入包覆盖
                      </button>
                    </div>
                  </div>
                  <ul className="mt-2 space-y-2">
                    {inspect.materials.conflicts.map((conflict) => {
                      const choice = decisions[conflict.id] ?? 'keep-local';
                      return (
                        <li
                          key={conflict.id}
                          data-testid={`conflict-item-${conflict.id}`}
                          className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs"
                        >
                          <p className="font-semibold text-slate-900">{conflict.localTitle}</p>
                          <p className="mt-0.5 text-slate-500">
                            本机：{formatTime(conflict.localUpdatedAt)}（较新） · 导入包：
                            {formatTime(conflict.incomingUpdatedAt)}
                          </p>
                          <div className="mt-1.5 flex gap-3">
                            <label className="flex cursor-pointer items-center gap-1">
                              <input
                                type="radio"
                                name={`conflict-${conflict.id}`}
                                checked={choice === 'keep-local'}
                                onChange={() =>
                                  setDecisions((prev) => ({ ...prev, [conflict.id]: 'keep-local' }))
                                }
                              />
                              保留本机较新
                            </label>
                            <label className="flex cursor-pointer items-center gap-1">
                              <input
                                type="radio"
                                name={`conflict-${conflict.id}`}
                                data-testid={`conflict-overwrite-${conflict.id}`}
                                checked={choice === 'use-incoming'}
                                onChange={() =>
                                  setDecisions((prev) => ({ ...prev, [conflict.id]: 'use-incoming' }))
                                }
                              />
                              用导入包覆盖
                            </label>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ) : (
                <p className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  未发现版本冲突，导入将安全合并新资料与多班学情记录，不会丢失本机已有内容。
                </p>
              )}

              {inspect.skipped.length > 0 || inspect.warnings.length > 0 ? (
                <ul className="max-h-28 space-y-1 overflow-y-auto rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {inspect.skipped.map((item, idx) => (
                    <li key={`skip-${idx}`}>跳过：{item}</li>
                  ))}
                  {inspect.warnings.map((item, idx) => (
                    <li key={`warn-${idx}`}>告警：{item}</li>
                  ))}
                </ul>
              ) : null}

              {importError !== null ? (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  合并导入失败：{importError}
                </p>
              ) : null}
            </>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            取消
          </button>
          <button
            type="button"
            data-testid="confirm-smart-import"
            disabled={inspect === null || importing}
            onClick={() => void handleConfirm()}
            className="rounded-lg bg-sky-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50"
          >
            {importing ? '正在合并导入…' : '确认合并导入'}
          </button>
        </div>
      </div>
    </div>
  );
}
