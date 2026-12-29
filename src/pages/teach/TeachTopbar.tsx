/**
 * Classroom top bar with mode separation:
 * - `teach` mode: ultra-slim single-row status bar (back, title, active block
 *   badge, class switcher, optional status hints, and prep-mode toggle). All
 *   touch controls live in `TeachSideDock` at standing reach height.
 * - `prep` mode: full desktop two-row bar with all tools and scrollable block
 *   tabs for mouse/keyboard lesson preparation.
 */
import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Material } from '../../core/schema';
import {
  BIG_SCREEN_FONT_PRESET,
  DESKTOP_FONT_PRESET,
  PASSAGE_FONT_SIZE_MAX,
  PASSAGE_FONT_SIZE_MIN,
  QUESTION_FONT_SIZE_MAX,
  QUESTION_FONT_SIZE_MIN,
  isBigScreenFontPreset,
} from '../../app/font-settings';
import { ClassSwitcher } from '../shared/ClassSwitcher';
import { FontSizeControl } from './FontSizeControls';
import { TeachAnnotationControls } from './TeachAnnotationControls';
import { useAnnotations } from '../../shared/annotation';

export interface TeachTopbarProps {
  material: Material;
  activeBlockId: string | null;
  passageFontSize: number;
  questionFontSize: number;
  showTranslation: boolean;
  onlyDifficult: boolean;
  showContextVocabMarks: boolean;
  stageMode: 'teach' | 'prep';
  isFullscreen: boolean;
  memoryCallbackCount: number;
  memoryCallbackOpen: boolean;
  whiteboardActive: boolean;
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
  onOpenBlocksDrawer?: () => void;
}

const TOOL_BUTTON =
  'rounded-md border px-2 py-1 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-not-allowed disabled:opacity-40';
const IDLE_TOOL = 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50';
const ACTIVE_TOOL = 'border-sky-500 bg-sky-50 text-sky-700';

export function TeachTopbar({
  material,
  activeBlockId,
  passageFontSize,
  questionFontSize,
  showTranslation,
  onlyDifficult,
  showContextVocabMarks,
  stageMode,
  isFullscreen,
  memoryCallbackCount,
  memoryCallbackOpen,
  whiteboardActive,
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
  onOpenBlocksDrawer,
}: TeachTopbarProps): ReactNode {
  const annotation = useAnnotations();
  const activeBlock =
    material.blocks.find((block) => block.id === activeBlockId) ?? material.blocks[0];
  const activeBlockLabel =
    activeBlock === undefined
      ? null
      : activeBlock.title.trim() === ''
        ? activeBlock.type
        : activeBlock.title;

  // Whiteboard and paragraph annotation are mutually exclusive tools: while
  // the whiteboard overlay is open, any active annotation tool is switched off.
  useEffect(() => {
    if (whiteboardActive && annotation !== null && annotation.tool !== 'off') {
      annotation.setTool('off');
    }
  }, [whiteboardActive, annotation]);

  const handleToggleWhiteboard = (): void => {
    if (!whiteboardActive) {
      annotation?.setTool('off');
    }
    onToggleWhiteboard();
  };

  return (
    <header
      data-testid="teach-topbar"
      data-stage-mode={stageMode}
      data-font-passage={passageFontSize}
      data-font-question={questionFontSize}
      className={[
        'sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur',
        isFullscreen ? 'px-2 py-1' : 'px-3 py-1.5',
      ].join(' ')}
    >
      {stageMode === 'teach' ? (
        <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap">
          <button
            type="button"
            data-testid="teach-back"
            onClick={onBack}
            className="shrink-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            ← 资料库
          </button>
          <h1
            data-testid="material-title"
            className="max-w-[14rem] shrink-0 truncate text-sm font-semibold text-slate-900"
            title={material.title}
          >
            {material.title}
          </h1>
          {activeBlockLabel !== null ? (
            <button
              type="button"
              data-testid="teach-active-block-label"
              onClick={onOpenBlocksDrawer}
              title={`点击切换题块：${activeBlockLabel}`}
              className="inline-flex max-w-[16rem] shrink-0 items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-800 hover:bg-sky-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <span className="truncate">{activeBlockLabel}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
            </button>
          ) : null}

          <ClassSwitcher className="shrink-0" />

          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            {onlyDifficult ? (
              <span
                data-testid="teach-only-difficult-badge"
                className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800"
              >
                仅看错题中
              </span>
            ) : null}
            {memoryCallbackCount > 0 ? (
              <button
                type="button"
                data-testid="memory-callback-toggle"
                aria-expanded={memoryCallbackOpen}
                title="查看本篇命中本班历史学情的旧词与薄弱考点"
                onClick={onToggleMemoryCallback}
                className={[
                  TOOL_BUTTON,
                  memoryCallbackOpen
                    ? ACTIVE_TOOL
                    : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100',
                ].join(' ')}
              >
                旧词复现 ({memoryCallbackCount})
              </button>
            ) : null}
            <button
              type="button"
              data-testid="stage-mode-toggle"
              data-stage-mode={stageMode}
              aria-pressed={false}
              onClick={onToggleStageMode}
              className="rounded-md border border-sky-600 bg-sky-600 px-2 py-1 text-xs font-medium text-white hover:bg-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              切至备课态
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid="teach-back"
              onClick={onBack}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              ← 资料库
            </button>
            <h1
              data-testid="material-title"
              className="max-w-[14rem] truncate text-sm font-semibold text-slate-900"
              title={material.title}
            >
              {material.title}
            </h1>

            <ClassSwitcher />

            <div className="ml-auto flex flex-wrap items-center gap-1">
              {memoryCallbackCount > 0 ? (
                <button
                  type="button"
                  data-testid="memory-callback-toggle"
                  aria-expanded={memoryCallbackOpen}
                  title="查看本篇命中本班历史学情的旧词与薄弱考点"
                  onClick={onToggleMemoryCallback}
                  className={[
                    TOOL_BUTTON,
                    memoryCallbackOpen
                      ? ACTIVE_TOOL
                      : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100',
                  ].join(' ')}
                >
                  旧词复现 ({memoryCallbackCount})
                </button>
              ) : null}
              <button
                type="button"
                data-testid="review-handout-open"
                title="预览并打印本班本篇课堂复盘讲义"
                onClick={onOpenHandout}
                className={[TOOL_BUTTON, IDLE_TOOL].join(' ')}
              >
                复盘讲义
              </button>
              <button
                type="button"
                data-testid="only-difficult-toggle"
                aria-pressed={onlyDifficult}
                title="只显示评级为卡壳或提醒的题目"
                onClick={onToggleOnlyDifficult}
                className={[TOOL_BUTTON, onlyDifficult ? ACTIVE_TOOL : IDLE_TOOL].join(' ')}
              >
                仅看错题
              </button>

              <FontSizeControl
                label="原文"
                value={passageFontSize}
                min={PASSAGE_FONT_SIZE_MIN}
                max={PASSAGE_FONT_SIZE_MAX}
                testIdPrefix="passage-font"
                onDecrease={onPassageFontDecrease}
                onIncrease={onPassageFontIncrease}
              />
              <FontSizeControl
                label="题目"
                value={questionFontSize}
                min={QUESTION_FONT_SIZE_MIN}
                max={QUESTION_FONT_SIZE_MAX}
                testIdPrefix="question-font"
                onDecrease={onQuestionFontDecrease}
                onIncrease={onQuestionFontIncrease}
              />
              <button
                type="button"
                data-testid="big-screen-font-toggle"
                aria-pressed={isBigScreenFontPreset(passageFontSize, questionFontSize)}
                title={
                  isBigScreenFontPreset(passageFontSize, questionFontSize)
                    ? `点击恢复标准字号（原文 ${DESKTOP_FONT_PRESET.passageFontSize}px · 题目 ${DESKTOP_FONT_PRESET.questionFontSize}px）`
                    : `一键切换教室大屏字号（原文 ${BIG_SCREEN_FONT_PRESET.passageFontSize}px · 题目 ${BIG_SCREEN_FONT_PRESET.questionFontSize}px）`
                }
                onClick={onToggleBigScreenFont}
                className={[
                  TOOL_BUTTON,
                  isBigScreenFontPreset(passageFontSize, questionFontSize)
                    ? ACTIVE_TOOL
                    : IDLE_TOOL,
                ].join(' ')}
              >
                大屏字号
              </button>

              <button
                type="button"
                data-testid="vocab-marks-toggle"
                aria-pressed={showContextVocabMarks}
                title="在原文中为备好的重点词显示下划线标记"
                onClick={onToggleContextVocabMarks}
                className={[TOOL_BUTTON, showContextVocabMarks ? ACTIVE_TOOL : IDLE_TOOL].join(' ')}
              >
                重点标记
              </button>
              <button
                type="button"
                data-testid="translation-toggle"
                aria-pressed={showTranslation}
                title="显示或隐藏译文"
                onClick={onToggleTranslation}
                className={[TOOL_BUTTON, showTranslation ? ACTIVE_TOOL : IDLE_TOOL].join(' ')}
              >
                中译
              </button>
              {annotation !== null ? (
                <>
                  <button
                    type="button"
                    data-testid="annotation-toggle"
                    aria-pressed={annotation.tool !== 'off'}
                    title="开启后可在正文中划词添加批注"
                    onClick={() => {
                      if (annotation.tool === 'off') {
                        if (whiteboardActive) onToggleWhiteboard();
                        annotation.setTool('highlight');
                      } else {
                        annotation.setTool('off');
                      }
                    }}
                    className={[
                      TOOL_BUTTON,
                      annotation.tool !== 'off' ? ACTIVE_TOOL : IDLE_TOOL,
                    ].join(' ')}
                  >
                    批注
                  </button>
                  {annotation.tool !== 'off' ? (
                    <TeachAnnotationControls annotation={annotation} layout="row" />
                  ) : null}
                </>
              ) : null}
              <button
                type="button"
                data-testid="whiteboard-toggle"
                aria-pressed={whiteboardActive}
                title="开启临时板书画笔（退出即清空，不保存）"
                onClick={handleToggleWhiteboard}
                className={[TOOL_BUTTON, whiteboardActive ? ACTIVE_TOOL : IDLE_TOOL].join(' ')}
              >
                板书
              </button>
              <button
                type="button"
                data-testid="fullscreen-toggle"
                aria-pressed={isFullscreen}
                onClick={onToggleFullscreen}
                className={[TOOL_BUTTON, isFullscreen ? ACTIVE_TOOL : IDLE_TOOL].join(' ')}
              >
                {isFullscreen ? '退出全屏' : '全屏'}
              </button>
              <button
                type="button"
                data-testid="stage-mode-toggle"
                data-stage-mode={stageMode}
                aria-pressed={true}
                onClick={onToggleStageMode}
                className="rounded-md border border-amber-500 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                回到上课态
              </button>
            </div>
          </div>

          <div
            data-testid="block-tabs"
            role="group"
            aria-label="切换题块"
            className="mt-1 flex items-center gap-1 overflow-x-auto whitespace-nowrap border-t border-slate-100 pt-1"
          >
            {material.blocks.map((block) => {
              const active = block.id === activeBlockId;
              return (
                <button
                  key={block.id}
                  type="button"
                  data-testid={`block-tab-${block.id}`}
                  data-block-type={block.type}
                  data-active={active ? 'true' : 'false'}
                  aria-pressed={active}
                  onClick={() => onSelectBlock(block.id)}
                  className={[
                    'shrink-0 max-w-[12rem] truncate rounded-md border px-2 py-1 text-xs font-medium',
                    active ? ACTIVE_TOOL : IDLE_TOOL,
                    'focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400',
                  ].join(' ')}
                >
                  {block.title.trim() === '' ? block.type : block.title}
                </button>
              );
            })}
          </div>
        </>
      )}
    </header>
  );
}
