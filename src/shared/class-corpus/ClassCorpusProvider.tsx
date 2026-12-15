import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { MemoryEvent } from '../../core/schema';
import type { IStorageAdapter } from '../../core/storage/adapter';

export type SavedSentenceEvent = Extract<MemoryEvent, { type: 'SAVED_SENTENCE' }>;

export interface ClassCorpusContextValue {
  /** All SAVED_SENTENCE events of the current class, newest first. */
  sentences: SavedSentenceEvent[];
  loading: boolean;
  refresh: () => void;
}

export interface ClassCorpusProviderProps {
  storage: IStorageAdapter;
  classId: string | null;
  children: ReactNode;
}

const ClassCorpusContext = createContext<ClassCorpusContextValue | null>(null);

/**
 * Read-only "class corpus" provider for writing-lab recall.
 *
 * It loads the current class's SAVED_SENTENCE history through the storage
 * adapter so blocks never talk to storage directly (blocks stay zero-Dexie).
 */
export function ClassCorpusProvider({
  storage,
  classId,
  children,
}: ClassCorpusProviderProps): ReactNode {
  const [sentences, setSentences] = useState<SavedSentenceEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((value) => value + 1), []);

  useEffect(() => {
    setSentences([]);
    if (classId === null || classId === '') {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    storage
      .queryMemoryEvents({ classId, type: 'SAVED_SENTENCE' })
      .then((events) => {
        if (cancelled) return;
        const list = events.filter(
          (event): event is SavedSentenceEvent => event.type === 'SAVED_SENTENCE',
        );
        list.sort((a, b) => b.createdAt - a.createdAt);
        setSentences(list);
      })
      .catch(() => {
        if (!cancelled) setSentences([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [storage, classId, tick]);

  const value = useMemo<ClassCorpusContextValue>(
    () => ({ sentences, loading, refresh }),
    [sentences, loading, refresh],
  );

  return <ClassCorpusContext.Provider value={value}>{children}</ClassCorpusContext.Provider>;
}

/** Returns null outside a ClassCorpusProvider so consumers can degrade gracefully. */
export function useClassCorpus(): ClassCorpusContextValue | null {
  return useContext(ClassCorpusContext);
}

export default ClassCorpusProvider;
