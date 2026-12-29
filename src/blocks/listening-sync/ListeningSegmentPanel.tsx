import type { ReactNode } from 'react';
import { formatTime, validateSliceBounds } from '../../shared/audio-player';
import type { AnchorRange } from '../../shared/spotlight';
import { ClickableText } from '../../shared/word-engine';
import { ListeningCalibrationControls } from './ListeningCalibrationControls';
import type { ListeningCalibrationController } from './useListeningCalibration';
import type { ListeningSegment } from './types';

export interface ListeningSegmentPanelProps {
  blockId: string;
  segment: ListeningSegment | null;
  showTranscript: boolean;
  showTranslation: boolean;
  prepMode: boolean;
  /** Evidence range inside the focused segment's transcript (`answer`/`evidence` beat). */
  evidenceRange: AnchorRange | null;
  evidenceQuestionId: string | null;
  /** Play/calibration validation error for the focused segment. */
  error: string | null;
  onPlaySegment: () => void;
  calibration: ListeningCalibrationController;
  className?: string;
}

const TRANSCRIPT_CLASS = 'text-[length:var(--lexi-passage-fs,20px)] leading-8 text-slate-800';
const TRANSLATION_CLASS =
  'mt-1 text-[length:var(--lexi-passage-fs,20px)] leading-relaxed text-slate-500';
const EVIDENCE_MARK_CLASS = 'rounded-sm bg-amber-200/80 px-0.5 text-slate-900';

function formatBound(sec: number | undefined): string {
  return typeof sec === 'number' && Number.isFinite(sec) ? formatTime(sec) : '--:--';
}

interface TranscriptBodyProps {
  blockId: string;
  transcript: string;
  evidenceRange: AnchorRange | null;
  evidenceQuestionId: string | null;
}

/**
 * Renders the transcript through `ClickableText` so word lookups keep going
 * through the global word engine. With an active evidence range the text is
 * split into before / `<mark>` / after slices; each slice keeps the full
 * transcript as its `sentenceSource` so a word click still records the whole
 * sentence. A missing quote renders the plain transcript unchanged.
 */
function TranscriptBody({
  blockId,
  transcript,
  evidenceRange,
  evidenceQuestionId,
}: TranscriptBodyProps): ReactNode {
  const range =
    evidenceRange !== null &&
    evidenceRange.start >= 0 &&
    evidenceRange.end > evidenceRange.start &&
    evidenceRange.end <= transcript.length
      ? evidenceRange
      : null;

  if (range === null) {
    return (
      <div
        data-testid="listening-transcript"
        data-evidence-question-id={evidenceQuestionId ?? undefined}
        className={TRANSCRIPT_CLASS}
      >
        <ClickableText as="span" text={transcript} blockId={blockId} />
      </div>
    );
  }

  const before = transcript.slice(0, range.start);
  const quote = transcript.slice(range.start, range.end);
  const after = transcript.slice(range.end);

  return (
    <div
      data-testid="listening-transcript"
      data-evidence-question-id={evidenceQuestionId ?? undefined}
      className={TRANSCRIPT_CLASS}
    >
      {before !== '' ? (
        <ClickableText
          as="span"
          text={before}
          sentenceSource={transcript}
          sentenceOffset={0}
          blockId={blockId}
        />
      ) : null}
      <mark
        data-testid="listening-evidence-mark"
        data-question-id={evidenceQuestionId ?? undefined}
        className={EVIDENCE_MARK_CLASS}
      >
        <ClickableText
          as="span"
          text={quote}
          sentenceSource={transcript}
          sentenceOffset={range.start}
          blockId={blockId}
        />
      </mark>
      {after !== '' ? (
        <ClickableText
          as="span"
          text={after}
          sentenceSource={transcript}
          sentenceOffset={range.end}
          blockId={blockId}
        />
      ) : null}
    </div>
  );
}

/**
 * Focused segment panel: play button, time/calibration badges and (when the
 * view shows it) the transcript with evidence highlight + translation. In prep
 * mode it also hosts the "边听边标界" controls.
 */
export function ListeningSegmentPanel({
  blockId,
  segment,
  showTranscript,
  showTranslation,
  prepMode,
  evidenceRange,
  evidenceQuestionId,
  error,
  onPlaySegment,
  calibration,
  className,
}: ListeningSegmentPanelProps): ReactNode {
  const panelClassName = [
    'rounded-xl border border-slate-200 bg-white p-3 shadow-sm',
    className,
  ]
    .filter((part): part is string => part !== undefined && part !== '')
    .join(' ');

  if (segment === null) {
    return (
      <section
        data-testid="listening-segment-panel"
        className={panelClassName}
      >
        <p data-testid="listening-empty-segments" className="text-sm text-slate-500">
          该听力块暂无分段，请先在备课态补全分段与原文。
        </p>
        {error !== null ? (
          <p
            data-testid="listening-calibration-error"
            role="alert"
            className="mt-1.5 text-xs font-medium text-rose-700"
          >
            {error}
          </p>
        ) : null}
      </section>
    );
  }

  const bounds = validateSliceBounds(segment.startSec, segment.endSec);
  const playable = bounds.ok;
  const transcriptZh = segment.transcriptZh?.trim() ?? '';

  return (
    <section
      data-testid="listening-segment-panel"
      data-segment-id={segment.id}
      className={panelClassName}
    >
      <div className="flex flex-wrap items-center gap-2">
        {showTranscript ? (
          <h3 className="text-sm font-semibold text-slate-900">原文</h3>
        ) : null}
        <span className="text-xs font-medium text-slate-500">{segment.label}</span>
        <button
          type="button"
          data-testid="listening-play-segment"
          data-playable={playable ? 'true' : 'false'}
          title={playable ? '播放本段音频' : '该段尚未标定起止时间，请先在备课态标界'}
          onClick={onPlaySegment}
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium ${
            playable
              ? 'border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
              : 'border-slate-300 bg-slate-100 text-slate-400 hover:bg-slate-100'
          }`}
        >
          ▶ 播放本段
        </button>
        <span
          data-testid="listening-segment-badge"
          className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium tabular-nums text-slate-700"
        >
          {formatBound(segment.startSec)}–{formatBound(segment.endSec)}
        </span>
        <span
          data-testid="listening-calibrated-badge"
          data-calibrated={segment.calibrated ? 'true' : 'false'}
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
            segment.calibrated
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-amber-50 text-amber-800'
          }`}
        >
          {segment.calibrated ? '已校准' : '待标界'}
        </span>
      </div>

      {showTranscript ? (
        <>
          <TranscriptBody
            blockId={blockId}
            transcript={segment.transcriptEn}
            evidenceRange={evidenceRange}
            evidenceQuestionId={evidenceQuestionId}
          />
          {showTranslation && transcriptZh !== '' ? (
            <p data-testid="listening-translation" className={TRANSLATION_CLASS}>
              {transcriptZh}
            </p>
          ) : null}
        </>
      ) : null}

      {prepMode ? <ListeningCalibrationControls calibration={calibration} /> : null}

      {error !== null ? (
        <p
          data-testid="listening-calibration-error"
          role="alert"
          className="mt-1.5 text-xs font-medium text-rose-700"
        >
          {error}
        </p>
      ) : null}
    </section>
  );
}
