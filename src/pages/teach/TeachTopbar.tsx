/**
 * Compact two-row teaching top bar: row 1 = back / title / class / tools,
 * row 2 = single-line horizontally scrollable block tabs. No import,
 * statistics or config controls live here. Fullscreen tightens padding.
 */
import { useEffect } from 'react';
import type { ReactNode } from 'react';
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
import { useAnnotations } from '../../shared/annotation';
import type { AnnotationColor, AnnotationStyle } from '../../shared/annotation';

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
}

const TOOL_BUTTON =
  'rounded-md border px-2 py-1 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-not-allowed disabled:opacity-40';
const IDLE_TOOL = 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50';
const ACTIVE_TOOL = 'border-sky-500 bg-sky-50 text-sky-700';

const ANNOTATION_STYLES: readonly { value: AnnotationStyle; label: string }[] = [
  { value: 'highlight', label: '高亮' },
  { value: 'underline', label: '下划线' },
  { value: 'wavy', label: '波浪线' },
];
const ANNOTATION_COLORS: readonly { value: AnnotationColor; label: string; swatch: string }[] = [
  { value: 'yellow', label: '黄', swatch: 'bg-yellow-300 border-yellow-500' },
  { value: 'red', label: '红', swatch: 'bg-red-300 border-red-500' },
  { value: 'green', label: '绿', swatch: 'bg-emerald-300 border-emerald-500' },
  { value: 'blue', label: '蓝', swatch: 'bg-sky-300 border-sky-500' },
];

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
}: TeachTopbarProps): ReactNode {
  const annotation = useAnnotations();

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
      data-font-passage={passageFontSize}
      data-font-question={questionFontSize}
      className={[
        'sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur',
        isFullscreen ? 'px-2 py-1' : 'px-3 py-1.5',
      ].join(' ')}
    >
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
              isBigScreenFontPreset(passageFontSize, questionFontSize) ? ACTIVE_TOOL : IDLE_TOOL,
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
                <div
                  data-testid="annotation-controls"
                  className="flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-1 py-0.5"
                >
                  {ANNOTATION_STYLES.map((style) => (
                    <button
                      key={style.value}
                      type="button"
                      data-testid={`annotation-style-${style.value}`}
                      aria-pressed={annotation.tool === style.value}
                      onClick={() => annotation.setTool(style.value)}
                      className={[
                        'rounded px-1.5 py-0.5 text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400',
                        annotation.tool === style.value
                          ? 'bg-sky-600 text-white'
                          : 'bg-white text-slate-700 hover:bg-slate-50',
                      ].join(' ')}
                    >
                      {style.label}
                    </button>
                  ))}
                  {ANNOTATION_COLORS.map((color) => (
                    <button
                      key={color.value}
                      type="button"
                      data-testid={`annotation-color-${color.value}`}
                      aria-label={`批注颜色：${color.label}`}
                      aria-pressed={annotation.color === color.value}
                      title={color.label}
                      onClick={() => annotation.setColor(color.value)}
                      className={[
                        'h-4 w-4 rounded-full border focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400',
                        color.swatch,
                        annotation.color === color.value ? 'ring-2 ring-sky-500' : '',
                      ].join(' ')}
                    />
                  ))}
                  <button
                    type="button"
                    data-testid="annotation-close"
                    onClick={() => annotation.setTool('off')}
                    title="关闭批注工具"
                    className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs text-slate-600 hover:bg-slate-50"
                  >
                    关闭
                  </button>
                </div>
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
            aria-pressed={stageMode === 'prep'}
            onClick={onToggleStageMode}
            className={[
              'rounded-md border px-2 py-1 text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400',
              stageMode === 'prep'
                ? 'border-amber-500 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700',
            ].join(' ')}
          >
            {stageMode === 'prep' ? '回到上课态' : '切至备课态'}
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
    </header>
  );
}
