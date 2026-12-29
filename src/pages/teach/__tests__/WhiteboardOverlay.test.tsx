/**
 * Temporary whiteboard overlay tests: pointer drawing / tool & colour
 * switching / undo / clear / Escape handling, plus topbar integration
 * (toggle, annotation mutual exclusion, block-switch cleanup, prep mode).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useAppStore } from '../../../app/useAppStore';
import { registerCoreBlocks } from '../../../blocks';
import { WhiteboardOverlay } from '../WhiteboardOverlay';
import {
  disposeAdapters,
  renderStage,
  resetTeachState,
} from './teach-fixtures';

// jsdom 25 has no PointerEvent; a MouseEvent subclass carries the pointer
// fields that React exposes as React.PointerEvent.
if (typeof window.PointerEvent === 'undefined') {
  class PointerEventPolyfill extends MouseEvent {
    readonly pointerId: number;
    readonly pointerType: string;
    readonly isPrimary: boolean;

    constructor(type: string, params: PointerEventInit = {}) {
      super(type, params);
      this.pointerId = params.pointerId ?? 0;
      this.pointerType = params.pointerType ?? 'mouse';
      this.isPrimary = params.isPrimary ?? true;
    }
  }
  Object.defineProperty(window, 'PointerEvent', {
    value: PointerEventPolyfill,
    configurable: true,
  });
}

const context = {
  setTransform: vi.fn(),
  translate: vi.fn(),
  clearRect: vi.fn(),
  save: vi.fn(),
  restore: vi.fn(),
  beginPath: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  quadraticCurveTo: vi.fn(),
  stroke: vi.fn(),
  arc: vi.fn(),
  fill: vi.fn(),
  globalCompositeOperation: 'source-over',
  globalAlpha: 1,
  strokeStyle: '#000000',
  fillStyle: '#000000',
  lineWidth: 1,
  lineCap: 'round',
  lineJoin: 'round',
} as unknown as CanvasRenderingContext2D;

function resetFakeContext(): void {
  context.globalCompositeOperation = 'source-over';
  context.globalAlpha = 1;
  context.strokeStyle = '#000000';
  context.fillStyle = '#000000';
  context.lineWidth = 1;
  context.lineCap = 'round';
  context.lineJoin = 'round';
}

function drawStroke(
  canvas: HTMLElement,
  points: readonly { x: number; y: number }[],
  pointerId = 1,
): void {
  const first = points[0];
  if (first === undefined) return;
  fireEvent.pointerDown(canvas, {
    pointerId,
    pointerType: 'pen',
    button: 0,
    clientX: first.x,
    clientY: first.y,
  });
  for (const point of points.slice(1)) {
    fireEvent.pointerMove(canvas, {
      pointerId,
      pointerType: 'pen',
      clientX: point.x,
      clientY: point.y,
    });
  }
  const last = points[points.length - 1];
  if (last !== undefined) {
    fireEvent.pointerUp(canvas, {
      pointerId,
      pointerType: 'pen',
      clientX: last.x,
      clientY: last.y,
    });
  }
}

beforeAll(() => {
  registerCoreBlocks();
});

beforeEach(() => {
  resetTeachState();
  resetFakeContext();
  vi.clearAllMocks();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
});

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await disposeAdapters();
});

describe('WhiteboardOverlay 画布与工具条', () => {
  it('渲染透明全屏画布、禁用触控滚动并默认选中细笔与红色', () => {
    render(<WhiteboardOverlay onExit={vi.fn()} />);

    const canvas = screen.getByTestId('whiteboard-canvas');
    expect(canvas).toBeInTheDocument();
    expect(canvas.style.touchAction).toBe('none');
    expect(canvas.style.zIndex).toBe('20');
    expect(screen.getByTestId('whiteboard-toolbar')).toHaveAttribute('role', 'toolbar');
    expect(screen.getByTestId('whiteboard-tool-fine')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('whiteboard-color-red')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('whiteboard-undo')).toBeDisabled();
  });

  it('切换工具与颜色：荧光笔默认黄色且可手动改色，画笔参数随工具变化', () => {
    render(<WhiteboardOverlay onExit={vi.fn()} />);
    const canvas = screen.getByTestId('whiteboard-canvas');

    fireEvent.click(screen.getByTestId('whiteboard-tool-thick'));
    expect(screen.getByTestId('whiteboard-tool-thick')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('whiteboard-tool-fine')).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByTestId('whiteboard-tool-highlighter'));
    expect(screen.getByTestId('whiteboard-tool-highlighter')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('whiteboard-color-yellow')).toHaveAttribute('aria-pressed', 'true');

    drawStroke(canvas, [
      { x: 10, y: 10 },
      { x: 20, y: 20 },
      { x: 30, y: 15 },
    ]);
    expect(context.globalAlpha).toBe(0.35);
    expect(context.lineWidth).toBe(18);
    expect(context.quadraticCurveTo).toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('whiteboard-color-blue'));
    expect(screen.getByTestId('whiteboard-color-blue')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('whiteboard-color-yellow')).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByTestId('whiteboard-tool-eraser'));
    drawStroke(canvas, [
      { x: 40, y: 40 },
      { x: 50, y: 50 },
      { x: 60, y: 45 },
    ]);
    expect(context.globalCompositeOperation).toBe('destination-out');
    expect(context.lineWidth).toBe(24);
  });

  it('描绘一笔后可撤销，清屏会移除全部笔画并禁用撤销', () => {
    render(<WhiteboardOverlay onExit={vi.fn()} />);
    const canvas = screen.getByTestId('whiteboard-canvas');
    const undo = screen.getByTestId('whiteboard-undo');

    drawStroke(canvas, [
      { x: 5, y: 5 },
      { x: 15, y: 15 },
      { x: 25, y: 10 },
    ]);
    expect(undo).toBeEnabled();
    fireEvent.click(undo);
    expect(undo).toBeDisabled();

    drawStroke(canvas, [
      { x: 1, y: 1 },
      { x: 9, y: 9 },
    ]);
    drawStroke(
      canvas,
      [
        { x: 2, y: 2 },
        { x: 12, y: 12 },
      ],
      2,
    );
    expect(undo).toBeEnabled();
    fireEvent.click(screen.getByTestId('whiteboard-clear'));
    expect(undo).toBeDisabled();
    expect(context.clearRect).toHaveBeenCalled();
  });

  it('笔迹记录在页面坐标中：滚屏后按滚动偏移重绘，始终贴在原文字上', () => {
    const scrollTo = (y: number): void => {
      Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
      Object.defineProperty(window, 'scrollX', { value: 0, configurable: true });
    };
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0);
      return 1;
    });
    scrollTo(200);
    render(<WhiteboardOverlay onExit={vi.fn()} />);
    const canvas = screen.getByTestId('whiteboard-canvas');

    drawStroke(canvas, [
      { x: 10, y: 50 },
      { x: 30, y: 60 },
    ]);
    // Viewport y=50 at scroll 200 is page y=250.
    expect(context.moveTo).toHaveBeenLastCalledWith(10, 250);
    expect(context.translate).toHaveBeenLastCalledWith(-0, -200);

    vi.mocked(context.translate).mockClear();
    vi.mocked(context.moveTo).mockClear();
    scrollTo(0);
    fireEvent.scroll(window);
    expect(context.translate).toHaveBeenLastCalledWith(-0, -0);
    // Same page-space point, repainted with the new offset (not re-recorded).
    expect(context.moveTo).toHaveBeenLastCalledWith(10, 250);
    scrollTo(0);
  });

  it('Esc 优先退出板书并阻止底层键盘监听，PageDown 仍可继续传递', () => {
    const onExit = vi.fn();
    render(<WhiteboardOverlay onExit={onExit} />);
    const bubbling = vi.fn();
    window.addEventListener('keydown', bubbling);
    try {
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(onExit).toHaveBeenCalledTimes(1);
      expect(bubbling).not.toHaveBeenCalled();

      fireEvent.keyDown(window, { key: 'PageDown' });
      expect(onExit).toHaveBeenCalledTimes(1);
      expect(bubbling).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener('keydown', bubbling);
    }
  });
});

describe('讲评台顶栏板书集成', () => {
  it('顶栏板书开关与批注工具互斥，再次点击会关闭并清空临时笔迹', async () => {
    await renderStage();

    fireEvent.click(screen.getByTestId('annotation-toggle'));
    expect(screen.getByTestId('annotation-controls')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('whiteboard-toggle'));
    expect(screen.getByTestId('whiteboard-canvas')).toBeInTheDocument();
    expect(screen.queryByTestId('annotation-controls')).not.toBeInTheDocument();
    expect(screen.getByTestId('annotation-toggle')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('whiteboard-toggle')).toHaveAttribute('aria-pressed', 'true');

    const canvas = screen.getByTestId('whiteboard-canvas');
    drawStroke(canvas, [
      { x: 10, y: 10 },
      { x: 20, y: 20 },
    ]);
    expect(screen.getByTestId('whiteboard-undo')).toBeEnabled();

    fireEvent.click(screen.getByTestId('whiteboard-toggle'));
    expect(screen.queryByTestId('whiteboard-canvas')).not.toBeInTheDocument();
    expect(screen.getByTestId('whiteboard-toggle')).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByTestId('whiteboard-toggle'));
    expect(screen.getByTestId('whiteboard-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('whiteboard-undo')).toBeDisabled();

    fireEvent.click(screen.getByTestId('annotation-toggle'));
    expect(screen.queryByTestId('whiteboard-canvas')).not.toBeInTheDocument();
    expect(screen.getByTestId('annotation-controls')).toBeInTheDocument();
  });

  it('切换题块与 Esc 关闭板书，Esc 不清除已推进的三拍聚焦', async () => {
    await renderStage();
    fireEvent.click(screen.getByTestId('whiteboard-toggle'));
    expect(screen.getByTestId('whiteboard-canvas')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('dock-tab-blocks'));
    fireEvent.click(screen.getByTestId('block-tab-b-a2'));
    expect(screen.queryByTestId('whiteboard-canvas')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('dock-tab-blocks'));
    fireEvent.click(screen.getByTestId('block-tab-b-a1'));
    fireEvent.keyDown(window, { key: 'PageDown' });
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-phase', 'question');

    fireEvent.click(screen.getByTestId('whiteboard-toggle'));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('whiteboard-canvas')).not.toBeInTheDocument();
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-phase', 'question');

    fireEvent.click(screen.getByTestId('whiteboard-toggle'));
    fireEvent.keyDown(window, { key: 'PageDown' });
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-phase', 'question');
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-step-index', '1');
  });

  it('备课态也可开启板书', async () => {
    await renderStage();
    fireEvent.click(screen.getByTestId('stage-mode-toggle'));
    expect(screen.getByTestId('teach-page')).toHaveAttribute('data-stage-mode', 'prep');
    expect(useAppStore.getState().stageMode).toBe('prep');

    fireEvent.click(screen.getByTestId('whiteboard-toggle'));
    expect(screen.getByTestId('whiteboard-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('whiteboard-toolbar')).toBeInTheDocument();
  });
});
