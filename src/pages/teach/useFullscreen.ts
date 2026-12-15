/**
 * jsdom-safe fullscreen toggle for the teaching top bar.
 *
 * Browsers (and jsdom) may not implement `requestFullscreen` /
 * `exitFullscreen`, and both can reject (permissions, untrusted gesture). All
 * of those paths are treated as "state unchanged" instead of throwing.
 */
import { useCallback, useEffect, useState } from 'react';

interface FullscreenHandle {
  isFullscreen: boolean;
  toggle: () => Promise<void>;
}

function readFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  return document.fullscreenElement !== null && document.fullscreenElement !== undefined;
}

export function useFullscreen(): FullscreenHandle {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(readFullscreen);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') {
      return undefined;
    }
    const handleChange = (): void => {
      setIsFullscreen(readFullscreen());
    };
    document.addEventListener('fullscreenchange', handleChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleChange);
    };
  }, []);

  const toggle = useCallback(async (): Promise<void> => {
    try {
      if (readFullscreen()) {
        if (typeof document.exitFullscreen === 'function') {
          await document.exitFullscreen();
        }
      } else if (typeof document.documentElement.requestFullscreen === 'function') {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fullscreen rejection is non-fatal: fall back to the real DOM state.
    } finally {
      setIsFullscreen(readFullscreen());
    }
  }, []);

  return { isFullscreen, toggle };
}
