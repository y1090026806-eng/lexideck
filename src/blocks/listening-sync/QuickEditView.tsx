import type { ChangeEvent, ReactNode } from 'react';
import type { BlockEditProps } from '../../core/registry/block-plugin';
import { EditAudioBinding } from './EditAudioBinding';
import { EditSegmentCard } from './EditSegmentCard';
import { addSegment } from './edit-helpers';

/**
 * Prep-mode quick edit form for a listening-sync block.
 *
 * Purely controlled: `block` comes from the host draft and every input calls
 * `onChange(nextBlock)` with an immutable next block (see `edit-helpers.ts`);
 * the host owns save/cancel. No storage or Dexie access happens here — audio
 * uploads go through the shared audio library behind `MediaAssetProvider`.
 *
 * Test ids
 * - audio: `listening-edit-audio`, `listening-edit-audio-name`,
 *   `listening-edit-upload-input`, `listening-edit-upload-button`,
 *   `listening-edit-audio-error`, `listening-edit-audio-hint` (no provider)
 * - header: `listening-edit`, `listening-edit-toolbar` (title + audio binding),
 *   `listening-edit-title`, `listening-edit-add-segment`, `listening-edit-empty`
 * - segment (id = segment id): `listening-edit-segment-{id}`,
 *   `listening-edit-segment-label-{id}`, `listening-edit-segment-start-{id}`,
 *   `listening-edit-segment-end-{id}`, `listening-edit-segment-en-{id}`,
 *   `listening-edit-segment-zh-{id}`, `listening-edit-segment-up-{id}`,
 *   `listening-edit-segment-down-{id}`,
 *   `listening-edit-remove-segment-{id}`,
 *   `listening-edit-add-question-{id}`, `listening-edit-segment-empty-{id}`
 * - question (id = question id, index = 0-based option index):
 *   `listening-edit-question-{id}`, `listening-edit-question-number-{id}`,
 *   `listening-edit-question-stem-{id}`,
 *   `listening-edit-question-option-{id}-{index}`,
 *   `listening-edit-question-answer-{id}`,
 *   `listening-edit-question-evidence-{id}`,
 *   `listening-edit-question-analysis-{id}`,
 *   `listening-edit-question-tag-{id}`,
 *   `listening-edit-remove-question-{id}`
 */
export type QuickEditViewProps = BlockEditProps<'listening_sync'>;

export function QuickEditView({ block, onChange }: QuickEditViewProps): ReactNode {
  const segments = block.segments;
  return (
    <div data-testid="listening-edit" className="space-y-3">
      <div data-testid="listening-edit-toolbar" className="space-y-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-500">
          本节标题
          <input
            type="text"
            data-testid="listening-edit-title"
            aria-label="本节标题"
            value={block.title}
            placeholder="如：听力精讲：校园广播"
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              onChange({ ...block, title: event.target.value })
            }
            className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none"
          />
        </label>

        <EditAudioBinding block={block} onChange={onChange} />
      </div>

      <div className="flex items-center justify-between border-t border-slate-100 pt-3">
        <h3 className="text-xs font-semibold text-slate-500">听力分段（{segments.length}）</h3>
        <button
          type="button"
          data-testid="listening-edit-add-segment"
          aria-label="添加听力分段"
          onClick={() => onChange(addSegment(block))}
          className="rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
        >
          ＋ 添加分段
        </button>
      </div>

      {segments.length === 0 ? (
        <p
          data-testid="listening-edit-empty"
          className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-center text-xs text-slate-500"
        >
          暂无听力分段。点击「添加分段」录入原文与题目，再在上方绑定音频。
        </p>
      ) : (
        <div className="space-y-2">
          {segments.map((segment, index) => (
            <EditSegmentCard
              key={segment.id}
              block={block}
              segment={segment}
              index={index}
              total={segments.length}
              onChange={onChange}
            />
          ))}
        </div>
      )}
    </div>
  );
}
