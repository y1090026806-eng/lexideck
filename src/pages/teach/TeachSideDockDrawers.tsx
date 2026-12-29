/**
 * Drawer panels for `TeachSideDock`: the 1–2 column block directory drawer
 * and the grouped classroom tools drawer.
 */
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import {
  BIG_SCREEN_FONT_PRESET,
  DESKTOP_FONT_PRESET,
  PASSAGE_FONT_SIZE_MAX,
  PASSAGE_FONT_SIZE_MIN,
  QUESTION_FONT_SIZE_MAX,
  QUESTION_FONT_SIZE_MIN,
  isBigScreenFontPreset,
} from '../../app/font-settings';
import type { Material } from '../../core/schema';
import { ClassSwitcher } from '../shared/ClassSwitcher';
import { FontSizeControl } from './FontSizeControls';

const DRAWER_BUTTON =
  'min-h-[40px] rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400';
const DRAWER_IDLE = 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50';
const DRAWER_ACTIVE = 'border-sky-500 bg-sky-50 text-sky-700';

export interface DockBlocksDrawerProps {
  material: Material;
  activeBlockId: string | null;
  onSelectBlock: (blockId: string) => void;
  onClose: () => void;
}

export function DockBlocksDrawer({
  material,
  activeBlockId,
  onSelectBlock,
  onClose,
}: DockBlocksDrawerProps): ReactNode {
  return (
    <div
      data-testid="dock-blocks-drawer"
      role="dialog"
      aria-label="切换题块"
      className="max-h-[70vh] w-[min(340px,calc(100vw-88px))] overflow-y-auto rounded-2xl border border-slate-200 bg-white/98 p-3 shadow-xl backdrop-blur"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">
          切换题块（{material.blocks.length}）
        </h2>
        <button
          type="button"
          data-testid="dock-drawer-close"
          aria-label="关闭抽屉"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div
        data-testid="block-tabs"
        role="group"
        aria-label="切换题块"
        className="grid grid-cols-1 gap-2 sm:grid-cols-2"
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
              onClick={() => {
                onSelectBlock(block.id);
                onClose();
              }}
              className={[
                'min-h-[44px] rounded-xl border px-3 py-2 text-left text-xs font-medium leading-snug transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400',
                active ? DRAWER_ACTIVE : DRAWER_IDLE,
              ].join(' ')}
            >
              {block.title.trim() === '' ? block.type : block.title}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface DockToolsDrawerProps {
  passageFontSize: number;
  questionFontSize: number;
  onlyDifficult: boolean;
  showContextVocabMarks: boolean;
  isFullscreen: boolean;
  memoryCallbackCount: number;
  memoryCallbackOpen: boolean;
  onToggleOnlyDifficult: () => void;
  onToggleContextVocabMarks: () => void;
  onToggleMemoryCallback: () => void;
  onToggleBigScreenFont: () => void;
  onPassageFontDecrease: () => void;
  onPassageFontIncrease: () => void;
  onQuestionFontDecrease: () => void;
  onQuestionFontIncrease: () => void;
  onOpenHandout: () => void;
  onToggleFullscreen: () => void;
  onToggleStageMode: () => void;
  onBack: () => void;
  onClose: () => void;
}

export function DockToolsDrawer({
  passageFontSize,
  questionFontSize,
  onlyDifficult,
  showContextVocabMarks,
  isFullscreen,
  memoryCallbackCount,
  memoryCallbackOpen,
  onToggleOnlyDifficult,
  onToggleContextVocabMarks,
  onToggleMemoryCallback,
  onToggleBigScreenFont,
  onPassageFontDecrease,
  onPassageFontIncrease,
  onQuestionFontDecrease,
  onQuestionFontIncrease,
  onOpenHandout,
  onToggleFullscreen,
  onToggleStageMode,
  onBack,
  onClose,
}: DockToolsDrawerProps): ReactNode {
  return (
    <div
      data-testid="dock-tools-drawer"
      role="dialog"
      aria-label="课堂工具"
      className="max-h-[75vh] w-[min(320px,calc(100vw-88px))] space-y-3 overflow-y-auto rounded-2xl border border-slate-200 bg-white/98 p-3 shadow-xl backdrop-blur"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">课堂工具</h2>
        <button
          type="button"
          data-testid="dock-drawer-close"
          aria-label="关闭抽屉"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <section className="space-y-1.5">
        <h3 className="text-[11px] font-semibold text-slate-500">显示与筛选</h3>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            data-testid="only-difficult-toggle"
            aria-pressed={onlyDifficult}
            title="只显示评级为卡壳或提醒的题目"
            onClick={onToggleOnlyDifficult}
            className={[DRAWER_BUTTON, onlyDifficult ? DRAWER_ACTIVE : DRAWER_IDLE].join(' ')}
          >
            仅看错题
          </button>
          <button
            type="button"
            data-testid="vocab-marks-toggle"
            aria-pressed={showContextVocabMarks}
            title="在原文中为备好的重点词显示下划线标记"
            onClick={onToggleContextVocabMarks}
            className={[DRAWER_BUTTON, showContextVocabMarks ? DRAWER_ACTIVE : DRAWER_IDLE].join(' ')}
          >
            重点标记
          </button>
          {memoryCallbackCount > 0 ? (
            <button
              type="button"
              data-testid="dock-memory-callback"
              aria-expanded={memoryCallbackOpen}
              onClick={() => {
                onToggleMemoryCallback();
                onClose();
              }}
              className={[
                DRAWER_BUTTON,
                memoryCallbackOpen
                  ? DRAWER_ACTIVE
                  : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100',
              ].join(' ')}
            >
              旧词复现 ({memoryCallbackCount})
            </button>
          ) : null}
        </div>
      </section>

      <section className="space-y-2 border-t border-slate-100 pt-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-semibold text-slate-500">大屏字号</h3>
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
              DRAWER_BUTTON,
              isBigScreenFontPreset(passageFontSize, questionFontSize)
                ? DRAWER_ACTIVE
                : DRAWER_IDLE,
            ].join(' ')}
          >
            大屏字号
          </button>
        </div>
        <div className="flex flex-col gap-1.5">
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
        </div>
      </section>

      <section className="space-y-2 border-t border-slate-100 pt-2.5">
        <h3 className="text-[11px] font-semibold text-slate-500">课堂操作</h3>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            data-testid="review-handout-open"
            title="预览并打印本班本篇课堂复盘讲义"
            onClick={() => {
              onClose();
              onOpenHandout();
            }}
            className={[DRAWER_BUTTON, DRAWER_IDLE].join(' ')}
          >
            复盘讲义
          </button>
          <button
            type="button"
            data-testid="fullscreen-toggle"
            aria-pressed={isFullscreen}
            onClick={onToggleFullscreen}
            className={[DRAWER_BUTTON, isFullscreen ? DRAWER_ACTIVE : DRAWER_IDLE].join(' ')}
          >
            {isFullscreen ? '退出全屏' : '全屏'}
          </button>
          <button
            type="button"
            data-testid="dock-prep-mode"
            onClick={() => {
              onClose();
              onToggleStageMode();
            }}
            className="min-h-[40px] rounded-lg border border-sky-600 bg-sky-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            切至备课态
          </button>
          <button
            type="button"
            data-testid="dock-back"
            onClick={() => {
              onClose();
              onBack();
            }}
            className={[DRAWER_BUTTON, DRAWER_IDLE].join(' ')}
          >
            ← 返回资料库
          </button>
        </div>
        <ClassSwitcher selectTestId="dock-class-select" className="pt-1" />
      </section>
    </div>
  );
}
