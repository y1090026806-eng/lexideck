import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

/**
 * Smoothly scrolls an element into view whenever `active` transitions from
 * `false` to `true`. Safe in jsdom where `scrollIntoView` may be absent.
 */
export function useScrollActiveIntoView(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
): void {
  const prevActiveRef = useRef(false);
  useEffect(() => {
    const wasActive = prevActiveRef.current;
    prevActiveRef.current = active;
    if (!active || wasActive) {
      return;
    }
    const element = ref.current;
    if (element !== null && typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [ref, active]);
}
