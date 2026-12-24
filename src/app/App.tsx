import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { IStorageAdapter } from '../core/storage/adapter';
import { bootstrapApp } from './bootstrap';
import { StorageProvider, useStorage } from './storage-context';
import { useAppStore } from './useAppStore';
import { LibraryPage } from '../pages/LibraryPage';
import { IngestWorkbench } from '../pages/IngestWorkbench';
import { TeachStagePage } from '../pages/TeachStagePage';
import { AnalyticsPage } from '../pages/AnalyticsPage';
import { FONT_PREFS_META_KEY } from './font-settings';

type BootStatus = 'loading' | 'ready' | 'error';

function BootScreen({ message }: { message: string }): ReactNode {
  return (
    <div
      data-testid="app-loading"
      role="status"
      className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-slate-600"
    >
      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-sky-500 border-t-transparent"
        />
        <span className="text-sm">{message}</span>
      </div>
    </div>
  );
}

function BootError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}): ReactNode {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div
        data-testid="app-error"
        role="alert"
        className="w-full max-w-lg rounded-xl border border-red-200 bg-white p-5 shadow-sm"
      >
        <h1 className="text-base font-semibold text-red-700">LexiDeck 启动失败</h1>
        <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{message}</p>
        <button
          type="button"
          data-testid="app-retry"
          onClick={onRetry}
          className="mt-4 rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          重试
        </button>
      </div>
    </div>
  );
}

function AppRoot(): ReactNode {
  const [status, setStatus] = useState<BootStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const route = useAppStore((state) => state.route);
  const storageFromContext = useStorage();

  useEffect(() => {
    let cancelled = false;
    const onHashChange = (): void => {
      useAppStore.getState().syncFromHash();
    };
    window.addEventListener('hashchange', onHashChange);
    setStatus('loading');
    setError(null);
    bootstrapApp(storageFromContext)
      .then((result) => {
        if (cancelled) {
          return;
        }
        const store = useAppStore.getState();
        store.hydrate(result.classes, result.materials);
        if (result.fontPrefs !== null) {
          store.setPassageFontSize(result.fontPrefs.passageFontSize);
          store.setQuestionFontSize(result.fontPrefs.questionFontSize);
        }
        store.syncFromHash();
        setStatus('ready');
      })
      .catch((cause: unknown) => {
        if (cancelled) {
          return;
        }
        setError(cause instanceof Error ? cause.message : String(cause));
        setStatus('error');
      });
    return () => {
      cancelled = true;
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [storageFromContext, attempt]);

  // Remember the teacher's font sizes across reloads (meta table, via the adapter).
  useEffect(() => {
    if (status !== 'ready' || storageFromContext.setMeta === undefined) return undefined;
    return useAppStore.subscribe((state, previous) => {
      if (
        state.passageFontSize === previous.passageFontSize &&
        state.questionFontSize === previous.questionFontSize
      ) {
        return;
      }
      void storageFromContext
        .setMeta?.(FONT_PREFS_META_KEY, {
          passageFontSize: state.passageFontSize,
          questionFontSize: state.questionFontSize,
        })
        .catch(() => undefined);
    });
  }, [status, storageFromContext]);

  if (status === 'loading') {
    return <BootScreen message="正在加载 LexiDeck…" />;
  }
  if (status === 'error') {
    return (
      <BootError
        message={error ?? '未知错误'}
        onRetry={() => {
          setAttempt((value) => value + 1);
        }}
      />
    );
  }
  if (route === 'ingest') {
    return <IngestWorkbench />;
  }
  if (route === 'teach') {
    return <TeachStagePage />;
  }
  if (route === 'analytics') {
    return <AnalyticsPage />;
  }
  return <LibraryPage />;
}

export interface AppProps {
  /** Optional adapter injection for tests (defaults to the shared browser adapter). */
  storage?: IStorageAdapter;
}

/**
 * v0.1 application shell: storage context, one-time bootstrap and hash routing.
 */
export function App({ storage }: AppProps = {}): ReactNode {
  return (
    <StorageProvider storage={storage}>
      <AppRoot />
    </StorageProvider>
  );
}

export default App;
