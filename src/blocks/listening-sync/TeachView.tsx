import { useCallback, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import type { BlockTeachProps } from '../../core/registry/block-plugin';
import { AudioPlayerBar } from '../../shared/audio-player';
import type { AudioPlayerHandle } from '../../shared/audio-player';
import { validateSliceBounds } from '../../shared/audio-player/slice-controller';
import { BlockExtrasBar } from '../shared/BlockExtrasBar';
import { ListeningAudioUpload } from './ListeningAudioUpload';
import { ListeningQuestionCard } from './ListeningQuestionCard';
import { ListeningSegmentPanel } from './ListeningSegmentPanel';
import { ListeningSegmentTabs } from './ListeningSegmentTabs';
import { ListeningTopControls } from './ListeningTopControls';
import { findQuestionById, getVisibleListeningQuestions } from './steps';
import { useListeningAnswerState } from './useListeningAnswerState';
import { useListeningAudioUpload } from './useListeningAudioUpload';
import { useListeningCalibration } from './useListeningCalibration';
import { useListeningFocus } from './useListeningFocus';

/**
 * Listening teach view (Task 07.3): "题目 + 原文对照" / "盲听（只看题目）" /
 * "只看原文", evidence highlight anchored to the transcript, zero-spoiler
 * answer panels, and prep-only audio binding + "边听边标界" calibration.
 *
 * Audio is owned by the shared `AudioPlayerBar`; this view only keeps the
 * latest reported playback time so calibration can mark the current second
 * even while the bar is not mounted and drives slices through its handle.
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
}: BlockTeachProps<'listening_sync'>): ReactNode {
  const prepMode = mode === 'prep';
  const focus = useListeningFocus(block, spotlight);
  const answers = useListeningAnswerState(spotlight, onSpotlightJump);
  const playerRef = useRef<AudioPlayerHandle | null>(null);
  const latestTimeRef = useRef(0);

  const handleTimeUpdate = useCallback((currentSec: number): void => {
    latestTimeRef.current = currentSec;
  }, []);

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

  const handlePlaySegment = useCallback((): void => {
    const segment = focus.focusedSegment;
    if (segment === null) return;
    const bounds = validateSliceBounds(segment.startSec, segment.endSec);
    if (!bounds.ok) {
      calibration.showError(bounds.message);
      return;
    }
    if (block.audioAssetId === undefined || block.audioAssetId === '') {
      calibration.showError('尚未绑定听力音频，请先在备课态上传音频');
      return;
    }
    calibration.clearError();
    playSlice(bounds.startSec, bounds.endSec, segment.label);
  }, [block.audioAssetId, calibration, focus.focusedSegment, playSlice]);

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

  const showTranscript = focus.view !== 'blind';
  const showQuestions = focus.view !== 'passage';
  const visibleQuestionCount = visibleQuestions.length;

  return (
    <section
      data-testid="listening-teach"
      data-mode={mode}
      data-view={focus.view}
      className="space-y-3"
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
          view={focus.view}
          onViewChange={focus.setView}
          revealAll={answers.revealAll}
          onToggleRevealAll={answers.toggleRevealAll}
          onReset={handleReset}
        />
      </header>

      <AudioPlayerBar
        ref={playerRef}
        audioAssetId={block.audioAssetId}
        activeSegmentLabel={focus.focusedSegment?.label}
        onUpload={audioUpload.upload}
        uploadBusy={audioUpload.uploadBusy}
        uploadError={audioUpload.uploadError}
        onRemove={prepMode ? audioUpload.removeAudio : undefined}
        onTimeUpdate={handleTimeUpdate}
      />

      {prepMode ? (
        <ListeningAudioUpload
          hasAudio={block.audioAssetId !== undefined && block.audioAssetId !== ''}
          uploadBusy={audioUpload.uploadBusy}
          onUpload={audioUpload.upload}
        />
      ) : null}

      <ListeningSegmentTabs
        segments={focus.segments}
        activeSegmentId={focus.focusedSegment?.id ?? null}
        onSelect={focus.focusSegment}
      />

      <div
        className={
          focus.view === 'both'
            ? 'grid grid-cols-1 items-start gap-3 lg:grid-cols-2'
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
        />

        {showQuestions ? (
          <section data-testid="listening-questions" aria-label="听力题目" className="space-y-2">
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
              visibleQuestions.map(({ question }) => (
                <ListeningQuestionCard
                  key={question.id}
                  blockId={block.id}
                  question={question}
                  questionResult={questionResults[question.id]}
                  open={answers.isOpen(question.id)}
                  active={spotlight.activeQuestionId === question.id}
                  onToggleAnswer={answers.toggle}
                  onRateQuestion={onRateQuestion}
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
    </section>
  );
}

export default TeachView;
