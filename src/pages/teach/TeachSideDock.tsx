/**
 * Teach-mode waist-height floating side dock (standing reach zone on classroom
 * interactive whiteboards). Supports left/right edge flipping, collapse to a
 * slim ear tab, a 1–2 column block directory drawer, a grouped tools drawer,
 * and an inline annotation style panel while annotating.
 */
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Highlighter,
  Languages,
  LayoutList,
  PenTool,
  SlidersHorizontal,
} from 'lucide-react';
import type { TeachDockSide } from '../../app/useAppStore';
import type { Material } from '../../core/schema';
import { useAnnotations } from '../../shared/annotation';
import { TeachAnnotationControls } from './TeachAnnotationControls';
import { DockBlocksDrawer, DockToolsDrawer } from './TeachSideDockDrawers';

export interface TeachSideDockProps {
  material: Material;
  activeBlockId: string | null;
  side: TeachDockSide;
  passageFontSize: number;
  questionFontSize: number;
  showTranslation: boolean;
  onlyDifficult: boolean;
  showContextVocabMarks: boolean;
  isFullscreen: boolean;
  memoryCallbackCount: number;
  memoryCallbackOpen: boolean;
  whiteboardActive: boolean;
  onFlipSide: () => void;
  onBack: () => void;
  onToggleMemoryCallback: () => void;
  onOpenHandout: () => void;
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
  onToggleStageMode: () => void;
  onToggleWhiteboard: () => void;
}

type DrawerKind = 'blocks' | 'tools' | null;

const CAPSULE_BUTTON =
  'relative flex w-full min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1 text-[11px] font-medium leading-tight transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400';
const CAPSULE_IDLE = 'border-transparent bg-slate-50 text-slate-700 hover:bg-slate-100';
const CAPSULE_ACTIVE = 'border-sky-400 bg-sky-50 text-sky-700 shadow-sm';

export function TeachSideDock({
  material,
  activeBlockId,
  side,
  passageFontSize,
  questionFontSize,
  showTranslation,
  onlyDifficult,
  showContextVocabMarks,
  isFullscreen,
  memoryCallbackCount,
  memoryCallbackOpen,
  whiteboardActive,
  onFlipSide,
  onBack,
  onToggleMemoryCallback,
  onOpenHandout,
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
  onToggleStageMode,
  onToggleWhiteboard,
}: TeachSideDockProps): ReactNode {
  const annotation = useAnnotations();
  const [collapsed, setCollapsed] = useState(false);
  const [openDrawer, setOpenDrawer] = useState<DrawerKind>(null);

  useEffect(() => {
    setOpenDrawer(null);
  }, [material.id]);

  useEffect(() => {
    if (whiteboardActive) {
      setOpenDrawer(null);
    }
  }, [whiteboardActive]);

  const activeIndex = material.blocks.findIndex((block) => block.id === activeBlockId);
  const blockCounter =
    material.blocks.length === 0
      ? '0/0'
      : `${activeIndex >= 0 ? activeIndex + 1 : 1}/${material.blocks.length}`;
  const annotationActive = annotation !== null && annotation.tool !== 'off';
  const hasToolsHint = onlyDifficult || memoryCallbackCount > 0;
  const sidePosition = side === 'right' ? 'right-2' : 'left-2';

  const handleToggleDrawer = (kind: Exclude<DrawerKind, null>): void => {
    setOpenDrawer((current) => (current === kind ? null : kind));
  };

  const handleToggleAnnotation = (): void => {
    if (annotation === null) return;
    if (annotation.tool === 'off') {
      if (whiteboardActive) onToggleWhiteboard();
      setOpenDrawer(null);
      annotation.setTool('highlight');
    } else {
      annotation.setTool('off');
    }
  };

  const handleToggleWhiteboard = (): void => {
    if (!whiteboardActive) {
      annotation?.setTool('off');
      setOpenDrawer(null);
    }
    onToggleWhiteboard();
  };

  if (collapsed) {
    return (
      <button
        type="button"
        data-testid="dock-expand"
        data-dock-side={side}
        aria-label="展开课堂工具栏"
        title="展开课堂工具栏"
        onClick={() => setCollapsed(false)}
        className={[
          'no-print fixed top-[58%] z-30 flex min-h-[72px] w-10 -translate-y-1/2 flex-col items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white/95 text-slate-700 shadow-lg backdrop-blur hover:bg-sky-50 hover:text-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400',
          sidePosition,
        ].join(' ')}
      >
        {side === 'right' ? (
          <ChevronLeft className="h-4 w-4" />
        ) : (
          <ChevronRight className="h-4 w-4" />
        )}
        <span className="text-[11px] font-medium [writing-mode:vertical-rl]">工具</span>
      </button>
    );
  }

  return (
    <>
      {openDrawer !== null ? (
        <div
          data-testid="dock-backdrop"
          aria-hidden="true"
          onClick={() => setOpenDrawer(null)}
          className="no-print fixed inset-0 z-[25] bg-slate-900/10"
        />
      ) : null}

      <aside
        data-testid="teach-side-dock"
        data-dock-side={side}
        aria-label="课堂侧边工具栏"
        className={[
          'no-print fixed top-[58%] z-30 flex -translate-y-1/2 items-center gap-2',
          side === 'right' ? 'right-2 flex-row-reverse' : 'left-2 flex-row',
        ].join(' ')}
      >
        <div className="flex w-[62px] flex-col gap-1 rounded-2xl border border-slate-200 bg-white/95 p-1.5 shadow-lg backdrop-blur">
          <button
            type="button"
            data-testid="dock-tab-blocks"
            aria-expanded={openDrawer === 'blocks'}
            aria-label="展开题块目录"
            title="题块目录"
            onClick={() => handleToggleDrawer('blocks')}
            className={[
              CAPSULE_BUTTON,
              'min-h-[48px]',
              openDrawer === 'blocks' ? CAPSULE_ACTIVE : CAPSULE_IDLE,
            ].join(' ')}
          >
            <LayoutList className="h-4 w-4" />
            <span>题块</span>
            <span className="text-[10px] tabular-nums text-slate-500">{blockCounter}</span>
          </button>

          <button
            type="button"
            data-testid="translation-toggle"
            aria-pressed={showTranslation}
            title="显示或隐藏译文"
            onClick={onToggleTranslation}
            className={[CAPSULE_BUTTON, showTranslation ? CAPSULE_ACTIVE : CAPSULE_IDLE].join(' ')}
          >
            <Languages className="h-4 w-4" />
            <span>中译</span>
          </button>

          {annotation !== null ? (
            <button
              type="button"
              data-testid="annotation-toggle"
              aria-pressed={annotationActive}
              title="开启后可在正文中划词添加批注"
              onClick={handleToggleAnnotation}
              className={[CAPSULE_BUTTON, annotationActive ? CAPSULE_ACTIVE : CAPSULE_IDLE].join(' ')}
            >
              <Highlighter className="h-4 w-4" />
              <span>批注</span>
            </button>
          ) : null}

          <button
            type="button"
            data-testid="whiteboard-toggle"
            aria-pressed={whiteboardActive}
            title="开启临时板书画笔（退出即清空，不保存）"
            onClick={handleToggleWhiteboard}
            className={[CAPSULE_BUTTON, whiteboardActive ? CAPSULE_ACTIVE : CAPSULE_IDLE].join(' ')}
          >
            <PenTool className="h-4 w-4" />
            <span>板书</span>
          </button>

          <button
            type="button"
            data-testid="dock-tab-tools"
            aria-expanded={openDrawer === 'tools'}
            aria-label="展开课堂工具"
            title="更多课堂工具"
            onClick={() => handleToggleDrawer('tools')}
            className={[
              CAPSULE_BUTTON,
              'min-h-[48px]',
              openDrawer === 'tools' ? CAPSULE_ACTIVE : CAPSULE_IDLE,
            ].join(' ')}
          >
            {hasToolsHint ? (
              <span
                aria-hidden="true"
                className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-500"
              />
            ) : null}
            <SlidersHorizontal className="h-4 w-4" />
            <span>工具</span>
          </button>

          <div className="mt-0.5 flex items-center justify-between gap-1 border-t border-slate-100 pt-1">
            <button
              type="button"
              data-testid="dock-flip-side"
              aria-label={side === 'right' ? '移到左侧' : '移到右侧'}
              title={side === 'right' ? '移到左侧' : '移到右侧'}
              onClick={onFlipSide}
              className="flex h-7 flex-1 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-testid="dock-collapse"
              aria-label="收起课堂工具栏"
              title="收起工具栏"
              onClick={() => {
                setOpenDrawer(null);
                setCollapsed(true);
              }}
              className="flex h-7 flex-1 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              {side === 'right' ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronLeft className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {annotation !== null && annotation.tool !== 'off' && openDrawer === null ? (
          <TeachAnnotationControls annotation={annotation} layout="panel" />
        ) : null}

        {openDrawer === 'blocks' ? (
          <DockBlocksDrawer
            material={material}
            activeBlockId={activeBlockId}
            onSelectBlock={onSelectBlock}
            onClose={() => setOpenDrawer(null)}
          />
        ) : null}

        {openDrawer === 'tools' ? (
          <DockToolsDrawer
            passageFontSize={passageFontSize}
            questionFontSize={questionFontSize}
            onlyDifficult={onlyDifficult}
            showContextVocabMarks={showContextVocabMarks}
            isFullscreen={isFullscreen}
            memoryCallbackCount={memoryCallbackCount}
            memoryCallbackOpen={memoryCallbackOpen}
            onToggleOnlyDifficult={onToggleOnlyDifficult}
            onToggleContextVocabMarks={onToggleContextVocabMarks}
            onToggleMemoryCallback={onToggleMemoryCallback}
            onToggleBigScreenFont={onToggleBigScreenFont}
            onPassageFontDecrease={onPassageFontDecrease}
            onPassageFontIncrease={onPassageFontIncrease}
            onQuestionFontDecrease={onQuestionFontDecrease}
            onQuestionFontIncrease={onQuestionFontIncrease}
            onOpenHandout={onOpenHandout}
            onToggleFullscreen={onToggleFullscreen}
            onToggleStageMode={onToggleStageMode}
            onBack={onBack}
            onClose={() => setOpenDrawer(null)}
          />
        ) : null}
      </aside>
    </>
  );
}
