import { useEffect, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import {
  addQuestion,
  formatSecondsInput,
  moveSegment,
  parseOptionalSeconds,
  patchSegmentLabel,
  patchSegmentTimes,
  patchSegmentTranscriptEn,
  patchSegmentTranscriptZh,
  removeSegment,
} from './edit-helpers';
import { EditQuestionCard } from './EditQuestionCard';
import type { ListeningSegment, ListeningSyncBlock } from './types';

/**
 * One editable listening segment: label, optional calibration bounds, English
 * transcript, optional Chinese transcript and its nested question cards.
 *
 * Calibration bounds are kept as local text while typing, because `1.` / `1.5`
 * must not be rejected half-way through (the schema only accepts finite
 * non-negative numbers, or no key at all). Valid parses propagate immediately;
 * blank/invalid input clears the bound; blur normalises junk back to the
 * committed value. Test ids are documented on `QuickEditView`.
 */
export interface EditSegmentCardProps {
  block: ListeningSyncBlock;
  segment: ListeningSegment;
  index: number;
  total: number;
  onChange: (next: ListeningSyncBlock) => void;
}

const FIELD_CLASS =
  'w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none';
const LABEL_CLASS = 'flex flex-col gap-1 text-xs font-medium text-slate-500';
const SMALL_BUTTON_CLASS =
  'rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40';
const DANGER_BUTTON_CLASS =
  'rounded-md border border-rose-200 bg-white px-2 py-1 text-xs text-rose-600 hover:bg-rose-50';

/** Local text draft for one optional-seconds input. */
function useSecondsDraft(
  value: number | undefined,
  commit: (parsed: number | undefined) => void,
): {
  text: string;
  handleChange: (raw: string) => void;
  handleBlur: () => void;
} {
  const [text, setText] = useState<string>(() => formatSecondsInput(value));
  useEffect(() => {
    // Keep the draft when it already parses to the committed value, so trailing
    // text such as `1.` or `1.50` survives the parent's re-render.
    setText((previous) =>
      parseOptionalSeconds(previous) === value ? previous : formatSecondsInput(value),
    );
  }, [value]);
  return {
    text,
    handleChange: (raw: string) => {
      setText(raw);
      const parsed = parseOptionalSeconds(raw);
      if (parsed !== value) commit(parsed);
    },
    handleBlur: () => {
      if (parseOptionalSeconds(text) !== value) setText(formatSecondsInput(value));
    },
  };
}

export function EditSegmentCard({
  block,
  segment,
  index,
  total,
  onChange,
}: EditSegmentCardProps): ReactNode {
  const commitTimes = (patch: { startSec?: number | undefined; endSec?: number | undefined }): void => {
    onChange(patchSegmentTimes(block, segment.id, patch));
  };
  const start = useSecondsDraft(segment.startSec, (parsed) => commitTimes({ startSec: parsed }));
  const end = useSecondsDraft(segment.endSec, (parsed) => commitTimes({ endSec: parsed }));

  return (
    <section
      data-testid={`listening-edit-segment-${segment.id}`}
      data-calibrated={segment.calibrated ? 'true' : 'false'}
      className="rounded-xl border border-slate-200 bg-white p-3"
    >
      <div className="flex flex-wrap items-end gap-2">
        <label className={`${LABEL_CLASS} min-w-[9rem] flex-1`}>
          段标题
          <input
            type="text"
            data-testid={`listening-edit-segment-label-${segment.id}`}
            aria-label={`第 ${index + 1} 段标题`}
            value={segment.label}
            placeholder={`Text ${index + 1}`}
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              onChange(patchSegmentLabel(block, segment.id, event.target.value))
            }
            className={FIELD_CLASS}
          />
        </label>
        <label className={`${LABEL_CLASS} w-24 shrink-0`}>
          起始（秒）
          <input
            type="text"
            inputMode="decimal"
            data-testid={`listening-edit-segment-start-${segment.id}`}
            aria-label={`第 ${index + 1} 段起始秒`}
            value={start.text}
            placeholder="如 0"
            onChange={(event: ChangeEvent<HTMLInputElement>) => start.handleChange(event.target.value)}
            onBlur={start.handleBlur}
            className={FIELD_CLASS}
          />
        </label>
        <label className={`${LABEL_CLASS} w-24 shrink-0`}>
          结束（秒）
          <input
            type="text"
            inputMode="decimal"
            data-testid={`listening-edit-segment-end-${segment.id}`}
            aria-label={`第 ${index + 1} 段结束秒`}
            value={end.text}
            placeholder="如 45.5"
            onChange={(event: ChangeEvent<HTMLInputElement>) => end.handleChange(event.target.value)}
            onBlur={end.handleBlur}
            className={FIELD_CLASS}
          />
        </label>
        <span className="pb-2 text-[11px] text-slate-400" aria-hidden="true">
          {segment.calibrated ? '已标界' : '未标界'}
        </span>
        <div className="flex items-center gap-1 pb-1">
          <button
            type="button"
            data-testid={`listening-edit-segment-up-${segment.id}`}
            aria-label={`上移第 ${index + 1} 段`}
            disabled={index === 0}
            onClick={() => onChange(moveSegment(block, segment.id, 'up'))}
            className={SMALL_BUTTON_CLASS}
          >
            上移
          </button>
          <button
            type="button"
            data-testid={`listening-edit-segment-down-${segment.id}`}
            aria-label={`下移第 ${index + 1} 段`}
            disabled={index >= total - 1}
            onClick={() => onChange(moveSegment(block, segment.id, 'down'))}
            className={SMALL_BUTTON_CLASS}
          >
            下移
          </button>
          <button
            type="button"
            data-testid={`listening-edit-remove-segment-${segment.id}`}
            aria-label={`删除第 ${index + 1} 段`}
            onClick={() => onChange(removeSegment(block, segment.id))}
            className={DANGER_BUTTON_CLASS}
          >
            删除本段
          </button>
        </div>
      </div>

      <div className="mt-3 grid gap-2 lg:grid-cols-2">
        <label className={LABEL_CLASS}>
          英文原文
          <textarea
            rows={3}
            data-testid={`listening-edit-segment-en-${segment.id}`}
            aria-label={`第 ${index + 1} 段英文原文`}
            value={segment.transcriptEn}
            onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
              onChange(patchSegmentTranscriptEn(block, segment.id, event.target.value))
            }
            className={FIELD_CLASS}
          />
        </label>
        <label className={LABEL_CLASS}>
          中文对照（可选）
          <textarea
            rows={3}
            data-testid={`listening-edit-segment-zh-${segment.id}`}
            aria-label={`第 ${index + 1} 段中文对照`}
            value={segment.transcriptZh ?? ''}
            placeholder="可选：留空则讲评时不显示中文对照"
            onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
              onChange(patchSegmentTranscriptZh(block, segment.id, event.target.value))
            }
            className={FIELD_CLASS}
          />
        </label>
      </div>

      <div className="mt-3 border-t border-dashed border-slate-200 pt-3">
        <div className="mb-1.5 flex items-center justify-between">
          <h4 className="text-xs font-semibold text-slate-500">
            本段题目（{segment.questions.length}）
          </h4>
          <button
            type="button"
            data-testid={`listening-edit-add-question-${segment.id}`}
            aria-label={`为第 ${index + 1} 段添加题目`}
            onClick={() => onChange(addQuestion(block, segment.id))}
            className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
          >
            ＋ 添加题目
          </button>
        </div>
        {segment.questions.length === 0 ? (
          <p
            data-testid={`listening-edit-segment-empty-${segment.id}`}
            className="rounded-md bg-slate-50 px-2 py-1.5 text-xs text-slate-500"
          >
            本段暂无题目，点击「添加题目」补充。
          </p>
        ) : (
          <ul className="space-y-2">
            {segment.questions.map((question) => (
              <EditQuestionCard
                key={question.id}
                block={block}
                question={question}
                onChange={onChange}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
