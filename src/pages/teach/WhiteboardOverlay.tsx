/**
 * Temporary classroom whiteboard: a transparent, full-viewport canvas overlay
 * plus a bottom-centred pen toolbar.
 *
 * Everything here is deliberately ephemeral: strokes live only in component
 * memory and vanish when the overlay unmounts. Pointer Events (pen / touch /
 * mouse), a DPR-scaled backing store and midpoint-quadratic smoothing keep
 * handwriting crisp and natural on classroom touchscreens.
 *
 * Strokes are stored in PAGE coordinates (viewport point + window scroll) and
 * repainted with the current scroll offset, so ink stays on the words it was
 * written over when the page scrolls, instead of floating over new content.
 * The canvas itself stays viewport-sized to keep memory bounded on long pages.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';

export type WhiteboardTool = 'fine' | 'thick' | 'highlighter' | 'eraser';
export type WhiteboardColor = 'red' | 'blue' | 'black' | 'yellow';

export interface WhiteboardOverlayProps {
  onExit: () => void;
}

interface WhiteboardPoint {
  x: number;
  y: number;
}

interface WhiteboardStroke {
  tool: WhiteboardTool;
  color: WhiteboardColor;
  points: WhiteboardPoint[];
}

const TOOL_WIDTHS: Record<WhiteboardTool, number> = {
  fine: 3,
  thick: 6,
  highlighter: 18,
  eraser: 24,
};

const HIGHLIGHTER_ALPHA = 0.35;

const COLOR_VALUES: Record<WhiteboardColor, string> = {
  red: '#dc2626',
  blue: '#2563eb',
  black: '#111827',
  yellow: '#facc15',
};

const TOOLS: readonly { value: WhiteboardTool; label: string }[] = [
  { value: 'fine', label: '细笔' },
  { value: 'thick', label: '粗笔' },
  { value: 'highlighter', label: '荧光笔' },
  { value: 'eraser', label: '橡皮擦' },
];

const COLORS: readonly { value: WhiteboardColor; label: string; swatch: string }[] = [
  { value: 'red', label: '红', swatch: 'bg-red-500 border-red-600' },
  { value: 'blue', label: '蓝', swatch: 'bg-blue-500 border-blue-600' },
  { value: 'black', label: '黑', swatch: 'bg-slate-900 border-slate-900' },
  { value: 'yellow', label: '黄', swatch: 'bg-yellow-300 border-yellow-500' },
];

const TOOL_BUTTON =
  'min-h-[40px] rounded-lg border px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-not-allowed disabled:opacity-40';
const IDLE_TOOL = 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50';
const ACTIVE_TOOL = 'border-sky-500 bg-sky-50 text-sky-700';

/** Paint one whole stroke; also used to repaint after undo / clear / resize. */
function paintStroke(ctx: CanvasRenderingContext2D, stroke: WhiteboardStroke): void {
  const first = stroke.points[0];
  if (first === undefined) return;
  const width = TOOL_WIDTHS[stroke.tool];

  ctx.save();
  ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
  ctx.globalAlpha = stroke.tool === 'highlighter' ? HIGHLIGHTER_ALPHA : 1;
  ctx.strokeStyle = COLOR_VALUES[stroke.color];
  ctx.fillStyle = COLOR_VALUES[stroke.color];
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (stroke.points.length === 1) {
    // A single tap still leaves a dot.
    ctx.beginPath();
    ctx.arc(first.x, first.y, Math.max(width / 2, 1), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  // Midpoint quadratic smoothing: each sample becomes the control point while
  // consecutive samples are joined at their midpoints, so corners round off.
  for (let index = 1; index < stroke.points.length - 1; index += 1) {
    const current = stroke.points[index];
    const next = stroke.points[index + 1];
    if (current === undefined || next === undefined) continue;
    ctx.quadraticCurveTo(
      current.x,
      current.y,
      (current.x + next.x) / 2,
      (current.y + next.y) / 2,
    );
  }
  const last = stroke.points[stroke.points.length - 1];
  if (last !== undefined) {
    ctx.lineTo(last.x, last.y);
  }
  ctx.stroke();
  ctx.restore();
}

export function WhiteboardOverlay({ onExit }: WhiteboardOverlayProps): ReactNode {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<WhiteboardStroke[]>([]);
  const activeStrokeRef = useRef<WhiteboardStroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const [strokeCount, setStrokeCount] = useState(0);
  const [tool, setTool] = useState<WhiteboardTool>('fine');
  const [color, setColor] = useState<WhiteboardColor>('red');

  const redraw = useCallback((): void => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const ctx = canvas.getContext('2d');
    if (ctx === null) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    // Page-space strokes are drawn relative to the current scroll position.
    ctx.translate(-window.scrollX, -window.scrollY);
    for (const stroke of strokesRef.current) paintStroke(ctx, stroke);
  }, []);

  // Undo / clear / stroke end all bump strokeCount and repaint here.
  useEffect(() => {
    redraw();
  }, [strokeCount, redraw]);

  // Keep the vector board when the window resizes or the page enters/leaves
  // fullscreen by refitting the backing store and repainting from memory.
  useEffect(() => {
    const handleResize = (): void => redraw();
    let frame: number | null = null;
    const handleScroll = (): void => {
      if (frame !== null) return;
      frame = window.requestAnimationFrame(() => {
        frame = null;
        redraw();
      });
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('fullscreenchange', handleResize);
    const canvas = canvasRef.current;
    let observer: ResizeObserver | null = null;
    if (canvas !== null && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(handleResize);
      observer.observe(canvas);
    }
    redraw();
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('fullscreenchange', handleResize);
      if (frame !== null) window.cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [redraw]);

  // Capture phase so Escape exits the whiteboard before the spotlight stepper
  // or the word-engine popover can treat it as "clear focus / close popup".
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' && event.key !== 'Esc') return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      onExit();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onExit]);

  const pointFromEvent = (event: ReactPointerEvent<HTMLCanvasElement>): WhiteboardPoint => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: event.clientX - rect.left + window.scrollX,
      y: event.clientY - rect.top + window.scrollY,
    };
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const canvas = event.currentTarget;
    if (typeof canvas.setPointerCapture === 'function') {
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic events in tests / older browsers have no active pointer.
      }
    }
    const stroke: WhiteboardStroke = {
      tool,
      color,
      points: [pointFromEvent(event)],
    };
    activeStrokeRef.current = stroke;
    activePointerIdRef.current = event.pointerId;
    strokesRef.current.push(stroke);
    setStrokeCount(strokesRef.current.length);
    redraw();
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const active = activeStrokeRef.current;
    if (active === null || activePointerIdRef.current !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    active.points.push(pointFromEvent(event));
    redraw();
  };

  const finishStroke = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const active = activeStrokeRef.current;
    if (active === null || activePointerIdRef.current !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    const canvas = event.currentTarget;
    if (typeof canvas.releasePointerCapture === 'function') {
      try {
        canvas.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore: the pointer may already have been released by the browser.
      }
    }
    setStrokeCount(strokesRef.current.length);
    redraw();
  };

  const handleUndo = (): void => {
    if (activeStrokeRef.current !== null || strokesRef.current.length === 0) return;
    strokesRef.current.pop();
    setStrokeCount(strokesRef.current.length);
    redraw();
  };

  const handleClear = (): void => {
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    strokesRef.current = [];
    setStrokeCount(0);
    redraw();
  };

  const handleSelectTool = (nextTool: WhiteboardTool): void => {
    setTool(nextTool);
    if (nextTool === 'highlighter') setColor('yellow');
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        data-testid="whiteboard-canvas"
        aria-label="临时板书画布"
        className="fixed inset-0 h-full w-full cursor-crosshair select-none bg-transparent"
        style={{ touchAction: 'none', zIndex: 20 }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
        onContextMenu={(event) => event.preventDefault()}
        onDragStart={(event) => event.preventDefault()}
      />
      <div
        data-testid="whiteboard-toolbar"
        role="toolbar"
        aria-label="板书工具"
        style={{ bottom: 'calc(var(--lexi-stage-bar-h, 60px) + 0.75rem)' }}
        className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4"
      >
        <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white/95 px-3 py-2 shadow-lg backdrop-blur">
          {TOOLS.map((item) => (
            <button
              key={item.value}
              type="button"
              data-testid={`whiteboard-tool-${item.value}`}
              aria-pressed={tool === item.value}
              title={item.label}
              onClick={() => handleSelectTool(item.value)}
              className={[TOOL_BUTTON, tool === item.value ? ACTIVE_TOOL : IDLE_TOOL].join(' ')}
            >
              {item.label}
            </button>
          ))}
          <span className="mx-1 h-6 w-px bg-slate-200" aria-hidden="true" />
          {COLORS.map((item) => (
            <button
              key={item.value}
              type="button"
              data-testid={`whiteboard-color-${item.value}`}
              aria-label={`板书颜色：${item.label}`}
              aria-pressed={color === item.value}
              title={item.label}
              onClick={() => setColor(item.value)}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <span className={`block h-5 w-5 rounded-full border ${item.swatch}`} />
            </button>
          ))}
          <span className="mx-1 h-6 w-px bg-slate-200" aria-hidden="true" />
          <button
            type="button"
            data-testid="whiteboard-undo"
            onClick={handleUndo}
            disabled={strokeCount === 0}
            title="撤销上一笔"
            className={[TOOL_BUTTON, IDLE_TOOL].join(' ')}
          >
            撤销
          </button>
          <button
            type="button"
            data-testid="whiteboard-clear"
            onClick={handleClear}
            title="清空当前板书"
            className={[TOOL_BUTTON, IDLE_TOOL].join(' ')}
          >
            清屏
          </button>
          <button
            type="button"
            data-testid="whiteboard-exit"
            onClick={onExit}
            title="退出板书（Esc）"
            className={[
              TOOL_BUTTON,
              'border-slate-300 bg-white text-slate-700 hover:bg-red-50 hover:text-red-700',
            ].join(' ')}
          >
            退出板书
          </button>
        </div>
      </div>
    </>
  );
}

export default WhiteboardOverlay;
