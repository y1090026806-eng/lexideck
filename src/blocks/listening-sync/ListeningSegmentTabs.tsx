import { useEffect, useRef, type ReactNode } from 'react';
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
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const nav = navRef.current;
    if (nav === null || activeSegmentId === null || nav.scrollWidth <= nav.clientWidth) {
      return;
    }
    const activeTab = Array.from(nav.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.getAttribute('data-active') === 'true',
    );
    if (activeTab === undefined) {
      return;
    }
    const tabLeft = activeTab.offsetLeft;
    const tabRight = tabLeft + activeTab.offsetWidth;
    if (tabLeft < nav.scrollLeft) {
      nav.scrollLeft = tabLeft;
    } else if (tabRight > nav.scrollLeft + nav.clientWidth) {
      nav.scrollLeft = tabRight - nav.clientWidth;
    }
  }, [activeSegmentId]);

  if (segments.length === 0) {
    return null;
  }
  return (
    <nav
      ref={navRef}
      data-testid="listening-segment-tabs"
      aria-label="听力分段"
      className="lexi-slim-scroll flex items-center gap-1 overflow-x-auto pb-0.5"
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
            className={`flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-tight transition-colors ${
              active
                ? 'border-sky-600 bg-sky-600 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700'
            }`}
          >
            <span>{segment.label}</span>
            <span
              className={`text-[10px] tabular-nums ${active ? 'text-sky-100' : 'text-slate-400'}`}
            >{`${start}–${end}`}</span>
          </button>
        );
      })}
    </nav>
  );
}

export default ListeningSegmentTabs;
