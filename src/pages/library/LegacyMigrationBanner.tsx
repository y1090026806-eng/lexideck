import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { FolderInput } from 'lucide-react';
import type { IStorageAdapter } from '../../core/storage/adapter';
import { useAppStore } from '../../app/useAppStore';
import {
  detectLegacyIndexedDbData,
  dismissLegacyMigrationBanner,
  migrateLegacyIndexedDbToTarget,
} from '../../core/services/backup/legacy-migrate';
import type { LegacyDataSummary } from '../../core/services/backup/legacy-migrate';

export interface LegacyMigrationBannerProps {
  storage: IStorageAdapter;
  onMigrated: (message: string) => void;
}

/**
 * Shown only on the file-server backend when older user data is still sitting
 * in the browser's IndexedDB. One click merges it safely without deleting it.
 */
export function LegacyMigrationBanner({
  storage,
  onMigrated,
}: LegacyMigrationBannerProps): ReactNode {
  const [summary, setSummary] = useState<LegacyDataSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void detectLegacyIndexedDbData(storage).then((result) => {
      if (!cancelled) setSummary(result);
    });
    return () => {
      cancelled = true;
    };
  }, [storage]);

  if (summary === null) return null;

  const handleMigrate = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await migrateLegacyIndexedDbToTarget(storage);
      const [classes, materials] = await Promise.all([
        storage.listClasses(),
        storage.listMaterials(),
      ]);
      useAppStore.getState().hydrate(classes, materials);
      setSummary(null);
      onMigrated(
        `已迁入浏览器原有数据：资料 +${result.materialsAdded} · 学情记忆 +${result.memoryAdded} · 音频 +${result.mediaAdded}（原浏览器数据已保留）`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const handleDismiss = (): void => {
    dismissLegacyMigrationBanner();
    setSummary(null);
  };

  return (
    <div
      data-testid="legacy-migration-banner"
      className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900"
    >
      <FolderInput className="h-5 w-5 shrink-0 text-sky-600" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">检测到本浏览器原有旧数据可迁入本地文件库</p>
        <p className="mt-0.5 text-xs text-sky-700">
          未迁入资料 {summary.materials} 份 · 学情记忆 {summary.memoryEvents} 条（迁入采用合并方式，不会删除原有数据）。
        </p>
        {error !== null ? <p className="mt-1 text-xs text-red-600">迁入失败：{error}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          data-testid="legacy-migrate-confirm"
          disabled={busy}
          onClick={() => void handleMigrate()}
          className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-700 disabled:opacity-50"
        >
          {busy ? '迁入中…' : '一键迁入'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={handleDismiss}
          className="rounded-lg border border-sky-300 bg-white px-2.5 py-1.5 text-xs text-sky-700 hover:bg-sky-100 disabled:opacity-50"
        >
          暂不提示
        </button>
      </div>
    </div>
  );
}
