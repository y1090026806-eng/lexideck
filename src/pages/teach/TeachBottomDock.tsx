/**
 * Unified teach-mode bottom command bar (replaces both the floating right side
 * dock and the overlapping stepper capsule). Organized into three calm cabins:
 * - Left: block switcher button + column view switcher (for split-pane blocks)
 * - Center: direct prev/next question navigation + on-demand locate/answer/clear
 * - Right: translation, annotation, whiteboard and the "更多" tools drawer
 *
 * Publishes its rendered height to `--lexi-stage-bar-h` so content, audio
 * bars, and the whiteboard toolbar never collide with it.
 */
import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  Eye,
  EyeOff,
  Highlighter,
  Languages,
  LayoutList,
  PenTool,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import type { SpotlightSnapshot, StageColumnView } from '../../core/registry/step-types';
import type { Material } from '../../core/schema';
import { useAnnotations } from '../../shared/annotation';
import { TeachAnnotationControls } from './TeachAnnotationControls';
import { DockBlocksDrawer, DockToolsDrawer } from './TeachSideDockDrawers';

export type BottomDockDrawer = 'blocks' | 'tools' | null;

export interface TeachBottomDockProps {
  material: Material;
  activeBlockId: string | null;
  openDrawer: BottomDockDrawer;
  onOpenDrawerChange: (drawer: BottomDockDrawer) => void;
  supportsColumnView: boolean;
  columnView: StageColumnView;
  onColumnViewChange: (view: StageColumnView) => void;
  snapshot: SpotlightSnapshot;
  activeHasEvidence: boolean;
  onPrev: () => void;
  onNext: () => void;
  onToggleEvidence: () => void;
  onToggleAnswer: () => void;
  onClear: () => void;
  passageFontSize: number;
  questionFontSize: number;
  showTranslation: boolean;
  onlyDifficult: boolean;
  showContextVocabMarks: boolean;
  isFullscreen: boolean;
  whiteboardActive: boolean;
  onSelectBlock: (blockId: string) => void;
  onToggleOnlyDifficult: () => void;
  onPassageFontDecrease: () => void;
  onPassageFontIncrease: () => void;
  onQuestionFontDecrease: () => void;
  onQuestionFontIncrease: () => void;
  onToggleBigScreenFont: () => void;
  onToggleContextVocabMarks: () => void;
  onToggleTranslation: () => void;
  onToggleFullscreen: () => void;
  onOpenHandout: () => void;
  onToggleWhiteboard: () => void;
}

const VIEW_OPTIONS: ReadonlyArray<{ value: StageColumnView; label: string }> = [
  { value: 'both', label: '双栏' },
  { value: 'passage', label: '只看原文' },
  { value: 'questions', label: '只看题目' },
];

const BAR_BTN =
  'inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-not-allowed disabled:opacity-40';
const BAR_IDLE = 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50';
const BAR_ACTIVE = 'border-sky-500 bg-sky-50 text-sky-700 shadow-sm';
const BAR_PRIMARY = 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400';

export function TeachBottomDock({
  material,
  activeBlockId,
  openDrawer,
  onOpenDrawerChange,
  supportsColumnView,
  columnView,
  onColumnViewChange,
  snapshot,
  activeHasEvidence,
  onPrev,
  onNext,
  onToggleEvidence,
  onToggleAnswer,
  onClear,
  passageFontSize,
  questionFontSize,
  showTranslation,
  onlyDifficult,
  showContextVocabMarks,
  isFullscreen,
  whiteboardActive,
  onSelectBlock,
  onToggleOnlyDifficult,
  onPassageFontDecrease,
  onPassageFontIncrease,
  onQuestionFontDecrease,
  onQuestionFontIncrease,
  onToggleBigScreenFont,
  onToggleContextVocabMarks,
  onToggleTranslation,
  onToggleFullscreen,
  onOpenHandout,
  onToggleWhiteboard,
}: TeachBottomDockProps): ReactNode {
  const annotation = useAnnotations();
  const barRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const node = barRef.current;
    if (node === null) return undefined;
    const syncHeight = (): void => {
      const measured = Math.ceil(node.getBoundingClientRect().height);
      if (measured > 0) {
        document.documentElement.style.setProperty('--lexi-stage-bar-h', `${measured}px`);
      }
    };
    syncHeight();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncHeight) : null;
    observer?.observe(node);
    return () => {
      observer?.disconnect();
      document.documentElement.style.removeProperty('--lexi-stage-bar-h');
    };
  }, []);

  useEffect(() => {
    if (whiteboardActive) {
      onOpenDrawerChange(null);
    }
  }, [whiteboardActive, onOpenDrawerChange]);

  const activeBlockIndex = material.blocks.findIndex((block) => block.id === activeBlockId);
  const blockCounter =
    material.blocks.length === 0
      ? '0/0'
      : `${activeBlockIndex >= 0 ? activeBlockIndex + 1 : 1}/${material.blocks.length}`;
  const annotationActive = annotation !== null && annotation.tool !== 'off';

  const { activeIndex, totalTargets, phase, activeQuestionId } = snapshot;
  const hasTargets = totalTargets > 0;
  const started = activeIndex >= 0 && phase !== 'idle';
  const atStart = !hasTargets || !started || activeIndex <= 0;
  const atEnd = !hasTargets || (started && activeIndex >= totalTargets - 1);
  const progressText =
    started && hasTargets
      ? phase === 'evidence'
        ? `第 ${activeIndex + 1}/${totalTargets} 题 · 原文依据`
        : phase === 'answer'
          ? `第 ${activeIndex + 1}/${totalTargets} 题 · 答案`
          : `第 ${activeIndex + 1}/${totalTargets} 题`
      : hasTargets ? `待命（共 ${totalTargets} 题）` : '待命（暂无题目）';

  const handleToggleDrawer = (kind: Exclude<BottomDockDrawer, null>): void => {
    onOpenDrawerChange(openDrawer === kind ? null : kind);
  };

  const handleToggleAnnotation = (): void => {
    if (annotation === null) return;
    if (annotation.tool === 'off') {
      if (whiteboardActive) onToggleWhiteboard();
      onOpenDrawerChange(null);
      annotation.setTool('highlight');
    } else {
      annotation.setTool('off');
    }
  };

  const handleToggleWhiteboard = (): void => {
    if (!whiteboardActive) {
      annotation?.setTool('off');
      onOpenDrawerChange(null);
    }
    onToggleWhiteboard();
  };

  return (
    <>
      {openDrawer !== null ? (
        <div
          data-testid="dock-backdrop"
          aria-hidden="true"
          onClick={() => onOpenDrawerChange(null)}
          className="no-print fixed inset-0 z-[25] bg-slate-900/15"
        />
      ) : null}

      <aside
        ref={barRef}
        data-testid="teach-bottom-dock"
        aria-label="课堂主控栏"
        className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/90 bg-white/95 px-3 py-2 shadow-[0_-8px_24px_rgba(15,23,42,0.06)] backdrop-blur-md"
      >
        {openDrawer === 'blocks' ? (
          <div className="fixed bottom-[calc(var(--lexi-stage-bar-h,60px)+0.5rem)] left-3 z-40">
            <DockBlocksDrawer
              material={material}
              activeBlockId={activeBlockId}
              onSelectBlock={onSelectBlock}
              onClose={() => onOpenDrawerChange(null)}
            />
          </div>
        ) : null}

        {openDrawer === 'tools' ? (
          <div className="fixed bottom-[calc(var(--lexi-stage-bar-h,60px)+0.5rem)] right-3 z-40">
            <DockToolsDrawer
              passageFontSize={passageFontSize}
              questionFontSize={questionFontSize}
              onlyDifficult={onlyDifficult}
              showContextVocabMarks={showContextVocabMarks}
              isFullscreen={isFullscreen}
              onToggleOnlyDifficult={onToggleOnlyDifficult}
              onToggleContextVocabMarks={onToggleContextVocabMarks}
              onToggleBigScreenFont={onToggleBigScreenFont}
              onPassageFontDecrease={onPassageFontDecrease}
              onPassageFontIncrease={onPassageFontIncrease}
              onQuestionFontDecrease={onQuestionFontDecrease}
              onQuestionFontIncrease={onQuestionFontIncrease}
              onOpenHandout={onOpenHandout}
              onToggleFullscreen={onToggleFullscreen}
              onClose={() => onOpenDrawerChange(null)}
            />
          </div>
        ) : null}

        {annotation !== null && annotation.tool !== 'off' && openDrawer === null ? (
          <div className="fixed bottom-[calc(var(--lexi-stage-bar-h,60px)+0.5rem)] right-3 z-40">
            <TeachAnnotationControls annotation={annotation} layout="panel" />
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2 overflow-x-auto">
          {/* Left cabin: block switcher + split view controls */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-testid="dock-tab-blocks"
              aria-expanded={openDrawer === 'blocks'}
              aria-label="切换题块"
              title="切换题块目录"
              onClick={() => handleToggleDrawer('blocks')}
              className={[BAR_BTN, openDrawer === 'blocks' ? BAR_ACTIVE : BAR_IDLE].join(' ')}
            >
              <LayoutList className="h-4 w-4" aria-hidden="true" />
              <span className="tabular-nums">题块 {blockCounter}</span>
              <ChevronUp className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
            </button>

            {supportsColumnView ? (
              <div
                role="group"
                aria-label="显示方式"
                className="inline-flex shrink-0 rounded-lg border border-slate-200 bg-slate-100 p-0.5"
              >
                {VIEW_OPTIONS.map((option) => {
                  const selected = columnView === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      data-testid={`view-${option.value}`}
                      aria-pressed={selected}
                      onClick={() => onColumnViewChange(option.value)}
                      className={[
                        'min-h-[34px] rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400',
                        selected
                          ? 'bg-sky-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-white/80 hover:text-slate-900',
                      ].join(' ')}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Center cabin: direct question navigation + on-demand locate/answer */}
          {material.blocks.length > 0 && activeBlockId !== null ? (
          <div
            data-testid="stepper-capsule"
            data-phase={phase}
            data-step-index={activeIndex}
            data-step-count={totalTargets}
            data-step-phase={phase}
            data-active-question-id={activeQuestionId ?? ''}
            data-started={started ? 'true' : 'false'}
            className="flex shrink-0 items-center gap-1.5"
          >
            <button
              type="button"
              data-testid="stepper-prev"
              onClick={onPrev}
              disabled={atStart}
              aria-label="上一题"
              title="上一题（PageUp / ←）"
              className={[BAR_BTN, BAR_IDLE].join(' ')}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>上一题</span>
            </button>
            <span
              data-testid="stepper-progress"
              role="status"
              aria-live="polite"
              className="min-w-[6.5rem] px-1 text-center text-xs font-semibold tabular-nums text-slate-700 whitespace-nowrap"
            >
              {progressText}
            </span>
            <button
              type="button"
              data-testid="stepper-next"
              onClick={onNext}
              disabled={atEnd}
              aria-label="下一题"
              title="下一题（PageDown / →）"
              className={[BAR_BTN, BAR_PRIMARY].join(' ')}
            >
              <span>下一题</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-slate-200" />

            <button
              type="button"
              data-testid="stepper-locate"
              aria-pressed={phase === 'evidence'}
              disabled={!hasTargets || !activeHasEvidence}
              title={activeHasEvidence ? '定位当前题原文依据' : '当前题无原文依据'}
              onClick={onToggleEvidence}
              className={[BAR_BTN, phase === 'evidence' ? 'border-amber-400 bg-amber-50 text-amber-800 shadow-sm' : BAR_IDLE].join(' ')}
            >
              <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
              <span>定位依据</span>
            </button>
            <button
              type="button"
              data-testid="stepper-answer"
              aria-pressed={phase === 'answer'}
              disabled={!hasTargets}
              title={phase === 'answer' ? '收起当前题答案与解析' : '展开当前题答案与解析'}
              onClick={onToggleAnswer}
              className={[BAR_BTN, phase === 'answer' ? 'border-emerald-400 bg-emerald-50 text-emerald-800 shadow-sm' : BAR_IDLE].join(' ')}
            >
              {phase === 'answer' ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{phase === 'answer' ? '收起解析' : '看解析'}</span>
            </button>
            <button
              type="button"
              data-testid="stepper-clear"
              onClick={onClear}
              disabled={!started}
              aria-label="清除聚焦"
              title="清除聚焦（Esc）"
              className={[BAR_BTN, BAR_IDLE, 'px-2'].join(' ')}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>清除</span>
            </button>
          </div>
          ) : null}

          {/* Right cabin: classroom tools & more drawer */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-testid="translation-toggle"
              aria-pressed={showTranslation}
              title="显示或隐藏译文"
              onClick={onToggleTranslation}
              className={[BAR_BTN, showTranslation ? BAR_ACTIVE : BAR_IDLE].join(' ')}
            >
              <Languages className="h-4 w-4" aria-hidden="true" />
              <span>中译</span>
            </button>
            {annotation !== null ? (
              <button
                type="button"
                data-testid="annotation-toggle"
                aria-pressed={annotationActive}
                title="开启后可在正文中划词添加批注"
                onClick={handleToggleAnnotation}
                className={[BAR_BTN, annotationActive ? BAR_ACTIVE : BAR_IDLE].join(' ')}
              >
                <Highlighter className="h-4 w-4" aria-hidden="true" />
                <span>批注</span>
              </button>
            ) : null}
            <button
              type="button"
              data-testid="whiteboard-toggle"
              aria-pressed={whiteboardActive}
              title="开启临时板书画笔（退出即清空，不保存）"
              onClick={handleToggleWhiteboard}
              className={[BAR_BTN, whiteboardActive ? BAR_ACTIVE : BAR_IDLE].join(' ')}
            >
              <PenTool className="h-4 w-4" aria-hidden="true" />
              <span>板书</span>
            </button>
            <button
              type="button"
              data-testid="dock-tab-tools"
              aria-expanded={openDrawer === 'tools'}
              aria-label="更多课堂设置"
              title="字号、筛选与打印"
              onClick={() => handleToggleDrawer('tools')}
              className={[
                BAR_BTN,
                'relative',
                openDrawer === 'tools' ? BAR_ACTIVE : BAR_IDLE,
              ].join(' ')}
            >
              {onlyDifficult ? (
                <span
                  aria-hidden="true"
                  className="absolute right-1 top-1 h-2 w-2 rounded-full bg-amber-500"
                />
              ) : null}
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span>更多</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
