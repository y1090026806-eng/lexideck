import type { ReactNode } from 'react';
import type { ListeningCalibrationController } from './useListeningCalibration';

export interface ListeningCalibrationControlsProps {
  calibration: ListeningCalibrationController;
}

/**
 * Prep-only "边听边标界" strip.
 *
 * Start/end seconds are editable so a teacher can nudge a boundary by hand;
 * the two "取当前时间" buttons stamp the audio player's current time. The
 * validation/error surface lives in `ListeningSegmentPanel` so play and
 * calibration share one error region.
 */
export function ListeningCalibrationControls({
  calibration,
}: ListeningCalibrationControlsProps): ReactNode {
  return (
    <div
      data-testid="listening-calibration"
      className="mt-2 rounded-lg border border-dashed border-sky-300 bg-sky-50/60 p-2"
    >
      <p className="text-xs font-semibold text-sky-800">边听边标界（备课）</p>
      <div className="mt-1.5 flex flex-wrap items-end gap-2">
        <label className="flex items-center gap-1 text-xs text-slate-600">
          开始(秒)
          <input
            data-testid="listening-calibrate-start-input"
            type="number"
            min="0"
            step="0.1"
            inputMode="decimal"
            value={calibration.startText}
            onChange={(event) => calibration.setStartText(event.target.value)}
            className="w-20 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs text-slate-800"
          />
        </label>
        <label className="flex items-center gap-1 text-xs text-slate-600">
          结束(秒)
          <input
            data-testid="listening-calibrate-end-input"
            type="number"
            min="0"
            step="0.1"
            inputMode="decimal"
            value={calibration.endText}
            onChange={(event) => calibration.setEndText(event.target.value)}
            className="w-20 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs text-slate-800"
          />
        </label>
        <button
          type="button"
          data-testid="listening-calibrate-start"
          onClick={calibration.markStart}
          className="rounded border border-sky-300 bg-white px-2 py-1 text-xs font-medium text-sky-800 hover:bg-sky-100"
        >
          取当前时间为开始
        </button>
        <button
          type="button"
          data-testid="listening-calibrate-end"
          onClick={calibration.markEnd}
          className="rounded border border-sky-300 bg-white px-2 py-1 text-xs font-medium text-sky-800 hover:bg-sky-100"
        >
          取当前时间为结束
        </button>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="listening-calibrate-preview"
          onClick={calibration.preview}
          className="rounded border border-indigo-300 bg-white px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
        >
          试听本段
        </button>
        <button
          type="button"
          data-testid="listening-calibrate-save"
          onClick={() => {
            void calibration.save();
          }}
          disabled={calibration.saving}
          className="rounded bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {calibration.saving ? '保存中…' : '保存标界'}
        </button>
        <span className="text-xs text-slate-500">保存后该段标记为「已校准」</span>
      </div>
    </div>
  );
}
