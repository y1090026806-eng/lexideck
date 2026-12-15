/**
 * Loads QUESTION_RESULT memory events for the active class + material.
 *
 * The result map is keyed by `classId:materialId` so switching class or
 * material never shows the previous cohort's ratings while the next query is
 * still in flight. Every load carries a request token + `cancelled` flag; a
 * stale response can never overwrite the current identity's results.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MemoryEvent } from '../../core/schema';
import type { QuestionResultsMap } from '../../core/registry/step-types';
import type { IStorageAdapter } from '../../core/storage/adapter';

const EMPTY_RESULTS: QuestionResultsMap = {};

interface ResultsState {
  identity: string;
  results: QuestionResultsMap;
}

function buildResultsMap(events: readonly MemoryEvent[]): QuestionResultsMap {
  const results: Record<string, { difficulty: 'critical' | 'warning' | 'mastered'; accuracyRate?: number }> = {};
  for (const event of events) {
    if (event.type !== 'QUESTION_RESULT') continue;
    results[event.questionId] = {
      difficulty: event.difficulty,
      ...(event.accuracyRate === undefined ? {} : { accuracyRate: event.accuracyRate }),
    };
  }
  return results;
}

export interface QuestionResultsHandle {
  results: QuestionResultsMap;
  /** Re-read storage for the current class/material (called after a write). */
  refresh: () => void;
}

export function useQuestionResults(
  storage: IStorageAdapter,
  classId: string | null,
  materialId: string | null,
): QuestionResultsHandle {
  const identity = classId !== null && materialId !== null ? `${classId}:${materialId}` : null;
  const [state, setState] = useState<ResultsState>({ identity: '', results: EMPTY_RESULTS });
  const [version, setVersion] = useState(0);
  const requestRef = useRef(0);

  useEffect(() => {
    if (identity === null || classId === null || materialId === null) return undefined;
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    let cancelled = false;

    storage
      .queryMemoryEvents({ classId, materialId, type: 'QUESTION_RESULT' })
      .then((events) => {
        if (cancelled || requestRef.current !== requestId) return;
        setState({ identity, results: buildResultsMap(events) });
      })
      .catch(() => {
        if (cancelled || requestRef.current !== requestId) return;
        setState({ identity, results: EMPTY_RESULTS });
      });

    return () => {
      cancelled = true;
    };
  }, [storage, classId, materialId, identity, version]);

  const refresh = useCallback((): void => {
    setVersion((value) => value + 1);
  }, []);

  const current = identity !== null && state.identity === identity ? state.results : EMPTY_RESULTS;
  return useMemo(() => ({ results: current, refresh }), [current, refresh]);
}
