import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { BlockTeachProps, StageColumnView } from '../../core/registry/block-plugin';
import { AudioPlayerBar } from '../../shared/audio-player';
import type { AudioPlayerHandle } from '../../shared/audio-player';
import { validateSliceBounds } from '../../shared/audio-player/slice-controller';
import { BlockExtrasBar } from '../shared/BlockExtrasBar';
import { ListeningAudioUpload } from './ListeningAudioUpload';
import { ListeningQuestionCard } from './ListeningQuestionCard';
import { ListeningSegmentPanel } from './ListeningSegmentPanel';
import { ListeningSegmentTabs } from './ListeningSegmentTabs';
import { ListeningTopControls } from './ListeningTopControls';
import {
  findQuestionById,
  findSegmentAtTime,
  getVisibleListeningQuestions,
} from './steps';
import type { ListeningSegment } from './types';
import { useListeningAnswerState } from './useListeningAnswerState';
import { useListeningAudioUpload } from './useListeningAudioUpload';
import { useListeningCalibration } from './useListeningCalibration';
import { useListeningFocus } from './useListeningFocus';

interface ScrollRequest {
  segmentId?: string;
  questionId?: string;
  seq: number;
}

function findQuestionCard(container: HTMLElement | null, questionId: string): HTMLElement | null {
  if (container === null) return null;
  return (
    Array.from(container.querySelectorAll<HTMLElement>('article[data-question-id]')).find(
      (element) => element.dataset.questionId === questionId,
    ) ?? null
  );
}

function scrollQuestionIntoView(container: HTMLElement | null, card: HTMLElement | null): void {
  if (card === null) return;
  if (container !== null && container.scrollHeight > container.clientHeight + 1) {
    const top = Math.max(
      0,
      card.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop,
    );
    if (typeof container.scrollTo === 'function') container.scrollTo({ top, behavior: 'smooth' });
    else container.scrollTop = top;
    return;
  }
  if (typeof card.scrollIntoView === 'function') card.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/**
 * Listening teach view (Task 07.3): "题目 + 原文对照" / "盲听（只看题目）" /
 * "只看原文", evidence highlight anchored to the transcript, zero-spoiler
 * answer panels, and prep-only audio binding + "边听边标界" calibration.
 *
 * Audio is owned by the shared `AudioPlayerBar`; this view tracks playback
 * transitions to follow segments/questions in teach mode (never in prep mode
 * so calibration drafts stay intact) and drives slices through its handle.
 */
export function TeachView({
  block,
  mode,
  showTranslation,
  onlyDifficult,
  questionResults,
  onRateQuestion,
  spotlight,
  onSpotlightJump,
  onUpdateBlock,
  columnView,
  onColumnViewChange,
}: BlockTeachProps<'listening_sync'>): ReactNode {
  const prepMode = mode === 'prep';
  const focus = useListeningFocus(block, spotlight);
  const { setView: setFocusView } = focus;
  const controlledView =
    columnView === undefined ? undefined : columnView === 'questions' ? 'blind' : columnView;
  const prevControlledViewRef = useRef(controlledView);
  const prevSpotlightPhaseRef = useRef(spotlight.phase);
  useEffect(() => {
    const prevView = prevControlledViewRef.current;
    const prevPhase = prevSpotlightPhaseRef.current;
    prevControlledViewRef.current = controlledView;
    prevSpotlightPhaseRef.current = spotlight.phase;
    if (controlledView === undefined) return;
    if (controlledView !== prevView) {
      setFocusView(controlledView);
      return;
    }
    const enteredEvidenceOrAnswer =
      (spotlight.phase === 'evidence' || spotlight.phase === 'answer') &&
      prevPhase !== 'evidence' &&
      prevPhase !== 'answer';
    if (enteredEvidenceOrAnswer && controlledView === 'blind') {
      onColumnViewChange?.('both');
    }
  }, [controlledView, spotlight.phase, setFocusView, onColumnViewChange]);
  const effectiveView = controlledView ?? focus.view;
  const handleViewChange = useCallback(
    (next: 'both' | 'blind' | 'passage'): void => {
      setFocusView(next);
      const mapped: StageColumnView = next === 'blind' ? 'questions' : next;
      onColumnViewChange?.(mapped);
    },
    [setFocusView, onColumnViewChange],
  );
  const answers = useListeningAnswerState(spotlight, onSpotlightJump);
  const playerRef = useRef<AudioPlayerHandle | null>(null);
  const latestTimeRef = useRef(0);
  const lastMatchedSegmentIdRef = useRef<string | null>(null);
  const questionsContainerRef = useRef<HTMLElement | null>(null);
  const bottomDockRef = useRef<HTMLDivElement | null>(null);
  const scrollSeqRef = useRef(0);
  const prevSpotlightQuestionIdRef = useRef<string | null>(spotlight.activeQuestionId);
  const [scrollRequest, setScrollRequest] = useState<ScrollRequest | null>(null);
  const [segmentsOpen, setSegmentsOpen] = useState(true);

  useEffect(() => {
    const dock = bottomDockRef.current;
    if (dock === null) return;
    const syncDockHeight = (): void => {
      const height = Math.ceil(dock.getBoundingClientRect().height);
      if (height > 0) document.documentElement.style.setProperty('--lexi-bottom-dock-h', `${height}px`);
    };
    syncDockHeight();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncDockHeight) : null;
    observer?.observe(dock);
    return () => {
      observer?.disconnect();
      document.documentElement.style.removeProperty('--lexi-bottom-dock-h');
    };
  }, []);

  useEffect(() => {
    lastMatchedSegmentIdRef.current = null;
  }, [block.id, block.audioAssetId, prepMode]);

  const requestScrollToSegment = useCallback((segmentId: string): void => {
    scrollSeqRef.current += 1;
    setScrollRequest({ segmentId, seq: scrollSeqRef.current });
  }, []);

  const handleTimeUpdate = useCallback(
    (currentSec: number): void => {
      latestTimeRef.current = currentSec;
      if (prepMode) {
        return;
      }
      const matchedId = findSegmentAtTime(focus.segments, currentSec)?.id ?? null;
      if (matchedId === lastMatchedSegmentIdRef.current) {
        return;
      }
      lastMatchedSegmentIdRef.current = matchedId;
      if (matchedId !== null) {
        focus.focusSegment(matchedId);
        requestScrollToSegment(matchedId);
      }
    },
    [prepMode, focus, requestScrollToSegment],
  );

  const getCurrentTime = useCallback((): number => {
    return playerRef.current?.getCurrentTime() ?? latestTimeRef.current;
  }, []);

  const playSlice = useCallback((startSec: number, endSec: number, label?: string): void => {
    playerRef.current?.playSlice(startSec, endSec, label);
  }, []);

  const calibration = useListeningCalibration({
    block,
    segment: focus.focusedSegment,
    onUpdateBlock,
    getCurrentTime,
    playSlice,
  });
  const audioUpload = useListeningAudioUpload(block, onUpdateBlock);

  const visibleQuestions = useMemo(
    () => getVisibleListeningQuestions(block, onlyDifficult, questionResults),
    [block, onlyDifficult, questionResults],
  );
  const totalQuestions = useMemo(
    () =>
      block.segments.reduce(
        (sum, segment) => sum + (Array.isArray(segment.questions) ? segment.questions.length : 0),
        0,
      ),
    [block.segments],
  );

  useEffect(() => {
    if (scrollRequest === null) {
      return;
    }
    const targetQuestionId =
      scrollRequest.questionId !== undefined &&
      visibleQuestions.some(({ question }) => question.id === scrollRequest.questionId)
        ? scrollRequest.questionId
        : scrollRequest.segmentId !== undefined
          ? visibleQuestions.find(({ segment }) => segment.id === scrollRequest.segmentId)?.question
              .id
          : undefined;
    if (targetQuestionId === undefined) {
      return;
    }
    scrollQuestionIntoView(
      questionsContainerRef.current,
      findQuestionCard(questionsContainerRef.current, targetQuestionId),
    );
  }, [scrollRequest, visibleQuestions]);

  useEffect(() => {
    const prevId = prevSpotlightQuestionIdRef.current;
    const nextId = spotlight.activeQuestionId;
    prevSpotlightQuestionIdRef.current = nextId;
    if (nextId !== null && nextId !== prevId) {
      scrollQuestionIntoView(
        questionsContainerRef.current,
        findQuestionCard(questionsContainerRef.current, nextId),
      );
    }
  }, [spotlight.activeQuestionId]);

  const playSegment = useCallback(
    (segment: ListeningSegment): void => {
      const bounds = validateSliceBounds(segment.startSec, segment.endSec);
      if (!bounds.ok) {
        calibration.showError(bounds.message, segment.id);
        return;
      }
      if (block.audioAssetId === undefined || block.audioAssetId === '') {
        calibration.showError('尚未绑定听力音频，请先在备课态上传音频', segment.id);
        return;
      }
      calibration.clearError();
      lastMatchedSegmentIdRef.current = segment.id;
      playSlice(bounds.startSec, bounds.endSec, segment.label);
    },
    [block.audioAssetId, calibration, playSlice],
  );

  const handlePlaySegment = useCallback((): void => {
    if (focus.focusedSegment === null) return;
    playSegment(focus.focusedSegment);
  }, [focus.focusedSegment, playSegment]);

  const handlePlayQuestionSegment = useCallback(
    (questionId: string): void => {
      const found = findQuestionById(block, questionId);
      if (found === undefined) return;
      focus.focusSegment(found.segment.id);
      playSegment(found.segment);
    },
    [block, focus, playSegment],
  );

  const handleSelectSegmentTab = useCallback(
    (segmentId: string): void => {
      focus.focusSegment(segmentId);
      requestScrollToSegment(segmentId);
    },
    [focus, requestScrollToSegment],
  );

  const handleLocate = useCallback(
    (questionId: string): void => {
      const found = findQuestionById(block, questionId);
      if (found !== undefined) {
        focus.focusSegment(found.segment.id);
      }
      onSpotlightJump(questionId, 'evidence');
    },
    [block, focus, onSpotlightJump],
  );

  const handleReset = useCallback((): void => {
    answers.reset();
    calibration.clearError();
  }, [answers, calibration]);

  const showTranscript = effectiveView !== 'blind';
  const showQuestions = effectiveView !== 'passage';
  const visibleQuestionCount = visibleQuestions.length;

  return (
    <section
      data-testid="listening-teach"
      data-mode={mode}
      data-view={effectiveView}
      className="space-y-3 pb-8"
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-tight text-slate-900">{block.title}</h2>
          {block.subtitle ? <p className="mt-0.5 text-sm text-slate-500">{block.subtitle}</p> : null}
          <p className="mt-0.5 text-xs text-slate-500">
            {`共 ${visibleQuestionCount} / ${totalQuestions} 题${
              onlyDifficult ? ' · 仅看错题（🔴🟡）' : ''
            } · 点击英文单词可查义`}
          </p>
        </div>
        <ListeningTopControls
          view={effectiveView}
          onViewChange={handleViewChange}
          revealAll={answers.revealAll}
          onToggleRevealAll={answers.toggleRevealAll}
          onReset={handleReset}
          hideViewSwitcher={mode === 'teach' && columnView !== undefined}
        />
      </header>

      {prepMode ? (
        <ListeningAudioUpload
          hasAudio={block.audioAssetId !== undefined && block.audioAssetId !== ''}
          uploadBusy={audioUpload.uploadBusy}
          onUpload={audioUpload.upload}
        />
      ) : null}

      <div
        data-testid="listening-grid"
        className={
          effectiveView === 'both'
            ? 'grid grid-cols-1 items-start gap-3 sm:grid-cols-2'
            : 'flex flex-col gap-3'
        }
      >
        <ListeningSegmentPanel
          blockId={block.id}
          segment={focus.focusedSegment}
          showTranscript={showTranscript}
          showTranslation={showTranslation}
          prepMode={prepMode}
          evidenceRange={focus.evidenceRange}
          evidenceQuestionId={focus.evidenceQuestionId}
          error={calibration.error}
          onPlaySegment={handlePlaySegment}
          calibration={calibration}
          className={
            effectiveView === 'both'
              ? 'min-w-0 sm:max-h-[calc(100vh-var(--lexi-stage-bar-h,3.5rem)-var(--lexi-bottom-dock-h,4.5rem)-7.5rem)] sm:overflow-y-auto'
              : undefined
          }
        />

        {showQuestions ? (
          <section
            ref={questionsContainerRef}
            data-testid="listening-questions"
            aria-label="听力题目"
            className={
              effectiveView === 'both'
                ? 'min-w-0 space-y-2 sm:max-h-[calc(100vh-var(--lexi-stage-bar-h,3.5rem)-var(--lexi-bottom-dock-h,4.5rem)-7.5rem)] sm:overflow-y-auto sm:pr-1'
                : 'space-y-2'
            }
          >
            {visibleQuestionCount === 0 ? (
              <p
                data-testid="listening-empty-questions"
                className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-500"
              >
                {onlyDifficult
                  ? '当前筛选下暂无题目（没有标记为“卡壳”的题目）。'
                  : '该听力块暂无题目。'}
              </p>
            ) : (
              visibleQuestions.map(({ segment, question }) => (
                <ListeningQuestionCard
                  key={question.id}
                  blockId={block.id}
                  question={question}
                  questionResult={questionResults[question.id]}
                  open={answers.isOpen(question.id)}
                  active={spotlight.activeQuestionId === question.id}
                  segmentPlayable={validateSliceBounds(segment.startSec, segment.endSec).ok}
                  inFocusedSegment={segment.id === focus.focusedSegmentId}
                  onToggleAnswer={answers.toggle}
                  onRateQuestion={onRateQuestion}
                  onPlaySegment={handlePlayQuestionSegment}
                  onLocate={handleLocate}
                />
              ))
            )}
          </section>
        ) : null}
      </div>

      <BlockExtrasBar
        structureNodes={block.structureNodes}
        keyExpressions={block.keyExpressions}
        blockId={block.id}
      />

      <div
        ref={bottomDockRef}
        data-testid="listening-bottom-dock"
        style={
          {
            '--lexi-scale': '1',
            ...(mode === 'teach' ? { bottom: 'var(--lexi-stage-bar-h, 54px)' } : {}),
          } as CSSProperties
        }
        className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200/90 bg-white/95 px-3 py-1.5 shadow-[0_-4px_14px_rgba(15,23,42,0.05)] backdrop-blur-md print:hidden lg:px-5"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <AudioPlayerBar
              ref={playerRef}
              className="min-w-0 flex-1"
              audioAssetId={block.audioAssetId}
              activeSegmentLabel={focus.focusedSegment?.label}
              onUpload={audioUpload.upload}
              uploadBusy={audioUpload.uploadBusy}
              uploadError={audioUpload.uploadError}
              onRemove={prepMode ? audioUpload.removeAudio : undefined}
              onTimeUpdate={handleTimeUpdate}
            />
            {focus.segments.length > 0 ? (
              <button
                type="button"
                data-testid="listening-segments-toggle"
                aria-expanded={segmentsOpen}
                onClick={() => setSegmentsOpen((open) => !open)}
                className="h-6 shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
              >
                {segmentsOpen ? '收起分段' : `分段(${focus.segments.length})`}
              </button>
            ) : null}
          </div>
          {segmentsOpen ? (
            <ListeningSegmentTabs
              segments={focus.segments}
              activeSegmentId={focus.focusedSegment?.id ?? null}
              onSelect={handleSelectSegmentTab}
            />
          ) : null}
        </div>
      </div>
    </section>
  );
}

export default TeachView;
