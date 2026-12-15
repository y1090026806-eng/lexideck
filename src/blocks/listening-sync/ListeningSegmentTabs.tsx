import type { ReactNode } from 'react';
import { formatTime } from '../../shared/audio-player';
import type { ListeningSegment } from './types';

export interface ListeningSegmentTabsProps {
  segments: readonly ListeningSegment[];
  activeSegmentId: string | null;
  onSelect: (segmentId: string) => void;
}

/**
 * Segment switcher for the listening teach view (Task 07.3).
 *
 * Tabs always list every calibrated segment so the teacher can jump between
 * transcripts even while `onlyDifficult` hides some question cards; the active
 * tab mirrors `focusedSegmentId` and clicking one only changes focus (it never
 * opens an answer panel or jumps the spotlight).
 */
export function ListeningSegmentTabs({
  segments,
  activeSegmentId,
  onSelect,
}: ListeningSegmentTabsProps): ReactNode {
  if (segments.length === 0) {
    return null;
  }
  return (
    <nav
      data-testid="listening-segment-tabs"
      aria-label="听力分段"
      className="flex gap-1.5 overflow-x-auto pb-1"
    >
      {segments.map((segment) => {
        const active = segment.id === activeSegmentId;
        const start = typeof segment.startSec === 'number' ? formatTime(segment.startSec) : '--:--';
        const end = typeof segment.endSec === 'number' ? formatTime(segment.endSec) : '--:--';
        return (
          <button
            key={segment.id}
            type="button"
            data-testid={`listening-segment-tab-${segment.id}`}
            data-active={active ? 'true' : 'false'}
            aria-pressed={active}
            onClick={() => onSelect(segment.id)}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
              active
                ? 'border-indigo-500 bg-indigo-600 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-700'
            }`}
          >
            <span>{segment.label}</span>
            <span
              className={`tabular-nums ${active ? 'text-indigo-100' : 'text-slate-400'}`}
            >{`${start}–${end}`}</span>
          </button>
        );
      })}
    </nav>
  );
}

export default ListeningSegmentTabs;
