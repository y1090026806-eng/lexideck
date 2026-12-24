import { useEffect, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { Download, Upload } from 'lucide-react';
import { useStorage } from '../../app/storage-context';
import { useAppStore } from '../../app/useAppStore';
import { exportLibraryZip, importLibraryZip } from '../../core/services/backup/zip-backup';
import { formatBytes, getStorageHealth } from '../../core/services/storage-health/persistence';
import type { StorageHealth } from '../../core/services/storage-health/persistence';

interface BackupStatus {
  tone: 'ok' | 'error';
  text: string;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export interface AnalyticsBackupBarProps {
  onImported: () => void;
}

const HEALTH_COPY: Record<StorageHealth['state'], { tone: string; text: string }> = {
  persisted: {
    tone: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    text: '浏览器已将本机资料标记为持久保存，不会因磁盘空间紧张被自动清理；手动清除浏览器数据仍会删除资料，请定期导出备份。',
  },
  'not-persisted': {
    tone: 'border-amber-200 bg-amber-50 text-amber-800',
    text: '浏览器未授予持久保存：磁盘空间紧张时，浏览器可能自动清理本机资料与学情记录。请定期导出 .zip 备份；把本页加入书签通常能提高授权概率。',
  },
  unsupported: {
    tone: 'border-amber-200 bg-amber-50 text-amber-800',
    text: '当前浏览器不支持持久保存标记，本机资料可能被浏览器自动清理，请定期导出 .zip 备份。',
  },
};

function StorageHealthNote(): ReactNode {
  const [health, setHealth] = useState<StorageHealth | null>(null);
  useEffect(() => {
    let cancelled = false;
    void getStorageHealth().then((result) => {
      if (!cancelled) setHealth(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  if (health === null) return null;
  const copy = HEALTH_COPY[health.state];
  const usage =
    health.usageBytes !== undefined && health.quotaBytes !== undefined
      ? `（已用 ${formatBytes(health.usageBytes)} / 可用约 ${formatBytes(health.quotaBytes)}）`
      : '';
  return (
    <p
      data-testid="storage-health"
      data-storage-state={health.state}
      className={`rounded-lg border px-3 py-2 text-xs ${copy.tone}`}
    >
      {copy.text}
      {usage}
    </p>
  );
}

/** Teaching-library .zip export/import controls for the analytics center. */
export function AnalyticsBackupBar({ onImported }: AnalyticsBackupBarProps): ReactNode {
  const storage = useStorage();
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [details, setDetails] = useState<string[]>([]);

  const handleExport = async (): Promise<void> => {
    if (busy !== null) {
      return;
    }
    setBusy('export');
    setStatus(null);
    setDetails([]);
    try {
      const result = await exportLibraryZip(storage);
      if (typeof URL.createObjectURL !== 'function') {
        throw new Error('当前环境不支持浏览器文件下载');
      }
      const url = URL.createObjectURL(result.blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = result.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus({
        tone: 'ok',
        text: `已导出 ${result.filename}（班级 ${result.stats.classes} · 资料 ${result.stats.materials} · 记忆 ${result.stats.memoryEvents} · 音频 ${result.stats.mediaAssets}${result.quarantined > 0 ? ` · 另含 ${result.quarantined} 条损坏记录原样存档` : ''}）`,
      });
    } catch (error) {
      setStatus({ tone: 'error', text: `导出失败：${describeError(error)}` });
    } finally {
      setBusy(null);
    }
  };

  const handleImport = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file === undefined || busy !== null) {
      return;
    }
    setBusy('import');
    setStatus(null);
    setDetails([]);
    try {
      const summary = await importLibraryZip(storage, file);
      const [classes, materials] = await Promise.all([
        storage.listClasses(),
        storage.listMaterials(),
      ]);
      useAppStore.getState().hydrate(classes, materials);
      onImported();
      const nextDetails = [
        ...summary.skipped.map((item) => `跳过：${item}`),
        ...summary.warnings.map((item) => `告警：${item}`),
      ];
      setDetails(nextDetails);
      setStatus({
        tone: 'ok',
        text: `导入完成：班级 ${summary.classes} · 资料 ${summary.materials} · 记忆 ${summary.memoryEvents} · 音频 ${summary.mediaAssets}${summary.skipped.length > 0 ? ` · 跳过 ${summary.skipped.length} 条` : ''}`,
      });
    } catch (error) {
      setStatus({ tone: 'error', text: `导入失败：${describeError(error)}` });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div data-testid="analytics-backup" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="backup-export"
          disabled={busy !== null}
          onClick={() => void handleExport()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          {busy === 'export' ? '正在导出…' : '导出 .zip 备份'}
        </button>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-within:ring-2 focus-within:ring-sky-400">
          <Upload className="h-4 w-4" aria-hidden="true" />
          {busy === 'import' ? '正在恢复…' : '导入 .zip 恢复'}
          <input
            type="file"
            data-testid="backup-import-input"
            accept=".zip,application/zip"
            disabled={busy !== null}
            className="sr-only"
            onChange={(event) => void handleImport(event)}
          />
        </label>
      </div>
      <p className="text-xs text-slate-500">
        备份仅包含班级、资料、学情记忆与音频文件，不包含本地 API Key。
      </p>
      <StorageHealthNote />
      {status !== null ? (
        <p
          data-testid="backup-status"
          role={status.tone === 'error' ? 'alert' : 'status'}
          className={`rounded-lg border px-3 py-2 text-sm ${
            status.tone === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          {status.text}
        </p>
      ) : null}
      {details.length > 0 ? (
        <ul
          data-testid="backup-details"
          className="max-h-36 space-y-1 overflow-auto rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
        >
          {details.map((item, index) => (
            <li key={`${index}-${item}`}>{item}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
