/**
 * Prep-mode segment calibration state for the listening teach view (Task 07.3).
 *
 * Calibration is "边听边标界": the teacher plays the audio, marks the current
 * audio time as the segment start / end, previews the draft slice, then saves.
 * The draft is local until `保存` succeeds; saving validates with the shared
 * `validateSliceBounds` and persists exactly the focused segment through
 * `onUpdateBlock`, keeping every other segment untouched.
 *
 * The draft is re-seeded from props whenever the focused segment changes or
 * its persisted bounds change, so a parent save is reflected immediately.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { validateSliceBounds } from '../../shared/audio-player/slice-controller';
import type { ListeningSegment, ListeningSyncBlock } from './types';

export interface ListeningCalibrationOptions {
  block: ListeningSyncBlock;
  segment: ListeningSegment | null;
  onUpdateBlock?: (next: ListeningSyncBlock) => void | Promise<void>;
  getCurrentTime: () => number;
  playSlice: (startSec: number, endSec: number, label?: string) => void;
}

export interface ListeningCalibrationController {
  startText: string;
  endText: string;
  error: string | null;
  saving: boolean;
  setStartText: (text: string) => void;
  setEndText: (text: string) => void;
  /** Marks the current audio time as the segment start. */
  markStart: () => void;
  /** Marks the current audio time as the segment end. */
  markEnd: () => void;
  /** Validates the draft bounds and plays that slice (no persistence). */
  preview: () => void;
  /** Validates and persists the focused segment via `onUpdateBlock`. */
  save: () => Promise<void>;
  showError: (message: string, targetSegmentId?: string) => void;
  clearError: () => void;
}

interface CalibrationDraft {
  segmentId: string;
  sourceKey: string;
  startText: string;
  endText: string;
}

interface CalibrationError {
  segmentId: string;
  message: string;
}

function numberToText(value: number | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
}

/** Parses a draft text field: empty -> undefined, garbage -> NaN (surfaced by validation). */
function parseTimeInput(text: string): number | undefined {
  const trimmed = text.trim();
  if (trimmed === '') {
    return undefined;
  }
  return Number(trimmed);
}

/** Keeps at most two decimals so marked times stay readable and precise enough. */
function roundTime(sec: number): number {
  return Number.isFinite(sec) ? Math.round(sec * 100) / 100 : 0;
}

export function useListeningCalibration({
  block,
  segment,
  onUpdateBlock,
  getCurrentTime,
  playSlice,
}: ListeningCalibrationOptions): ListeningCalibrationController {
  const segmentId = segment?.id ?? '';
  const startSec = segment?.startSec;
  const endSec = segment?.endSec;
  const sourceKey = `${typeof startSec === 'number' ? startSec : 'x'}|${typeof endSec === 'number' ? endSec : 'x'}`;

  const [draft, setDraft] = useState<CalibrationDraft | null>(null);
  const [errorState, setErrorState] = useState<CalibrationError | null>(null);
  const [saving, setSaving] = useState(false);

  // Switching segments resets the local draft; errorState stays segment-scoped
  // so cross-segment validation messages survive focusing their owning segment.
  useEffect(() => {
    setDraft(null);
  }, [segmentId]);

  const error =
    errorState !== null && errorState.segmentId === segmentId ? errorState.message : null;

  const activeDraft = draft !== null && draft.segmentId === segmentId && draft.sourceKey === sourceKey
    ? draft
    : null;
  const startText = activeDraft?.startText ?? numberToText(startSec);
  const endText = activeDraft?.endText ?? numberToText(endSec);

  const updateDraft = useCallback(
    (nextStartText: string, nextEndText: string): void => {
      setDraft({ segmentId, sourceKey, startText: nextStartText, endText: nextEndText });
    },
    [segmentId, sourceKey],
  );

  const setStartText = useCallback(
    (text: string): void => updateDraft(text, endText),
    [updateDraft, endText],
  );
  const setEndText = useCallback(
    (text: string): void => updateDraft(startText, text),
    [updateDraft, startText],
  );

  const markStart = useCallback((): void => {
    updateDraft(String(roundTime(getCurrentTime())), endText);
  }, [updateDraft, getCurrentTime, endText]);

  const markEnd = useCallback((): void => {
    updateDraft(startText, String(roundTime(getCurrentTime())));
  }, [updateDraft, startText, getCurrentTime]);

  const validateDraft = useCallback((): { ok: true; startSec: number; endSec: number } | { ok: false } => {
    const result = validateSliceBounds(parseTimeInput(startText), parseTimeInput(endText));
    if (!result.ok) {
      setErrorState({ segmentId, message: result.message });
      return { ok: false };
    }
    setErrorState(null);
    return { ok: true, startSec: result.startSec, endSec: result.endSec };
  }, [segmentId, startText, endText]);

  const preview = useCallback((): void => {
    if (segment === null) {
      return;
    }
    const bounds = validateDraft();
    if (!bounds.ok) {
      return;
    }
    playSlice(bounds.startSec, bounds.endSec, segment.label);
  }, [segment, validateDraft, playSlice]);

  const save = useCallback(async (): Promise<void> => {
    if (segment === null || saving) {
      return;
    }
    const bounds = validateDraft();
    if (!bounds.ok) {
      return;
    }
    if (onUpdateBlock === undefined) {
      setErrorState({ segmentId, message: '当前讲评台不支持保存标界，请刷新页面后重试' });
      return;
    }
    setSaving(true);
    try {
      await onUpdateBlock({
        ...block,
        segments: block.segments.map((item) =>
          item.id === segment.id
            ? { ...item, startSec: bounds.startSec, endSec: bounds.endSec, calibrated: true }
            : item,
        ),
      });
      setDraft(null);
      setErrorState(null);
    } catch {
      setErrorState({ segmentId, message: '保存标界失败，请重试' });
    } finally {
      setSaving(false);
    }
  }, [segment, segmentId, saving, validateDraft, onUpdateBlock, block]);

  const showError = useCallback(
    (message: string, targetSegmentId?: string): void => {
      setErrorState({ segmentId: targetSegmentId ?? segmentId, message });
    },
    [segmentId],
  );
  const clearError = useCallback((): void => {
    setErrorState(null);
  }, []);

  return useMemo(
    () => ({
      startText,
      endText,
      error,
      saving,
      setStartText,
      setEndText,
      markStart,
      markEnd,
      preview,
      save,
      showError,
      clearError,
    }),
    [
      startText,
      endText,
      error,
      saving,
      setStartText,
      setEndText,
      markStart,
      markEnd,
      preview,
      save,
      showError,
      clearError,
    ],
  );
}
