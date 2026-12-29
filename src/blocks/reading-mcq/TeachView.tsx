import { useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { BlockTeachProps, StageColumnView } from '../../core/registry/block-plugin';
import { SpotlightParagraph } from '../../shared/spotlight';
import { BlockExtrasBar } from '../shared/BlockExtrasBar';
import { ReadingEmptyState } from './EmptyState';
import { QuestionCard } from './QuestionCard';
import { getVisibleQuestions } from './steps';
import { useAnswerOpenState } from './useAnswerOpenState';

const VIEW_OPTIONS: readonly { value: StageColumnView; label: string }[] = [
  { value: 'both', label: '双栏' },
  { value: 'passage', label: '只看原文' },
  { value: 'questions', label: '只看题目' },
];

/**
 * Teach view for reading comprehension: passage on the left, filtered question
 * cards on the right, with a local 双栏 / 只看原文 / 只看题目 switch.
 *
 * Navigation is fully delegated: a card body click jumps the stepper to
 * `(q.id, 'question')`, 「定位原文」jumps to `(q.id, 'evidence')`. The answer
 * panel auto-opens on the answer beat and can still be toggled by hand.
 */
export function ReadingTeachView({
  block,
  mode,
  showTranslation,
  onlyDifficult,
  questionResults,
  onRateQuestion,
  spotlight,
  onSpotlightJump,
  columnView,
  onColumnViewChange,
}: BlockTeachProps<'reading_mcq'>): ReactNode {
  const [localView, setLocalView] = useState<StageColumnView>('both');
  const questionsRef = useRef<HTMLElement | null>(null);
  const answerState = useAnswerOpenState(spotlight);
  const visibleQuestions = useMemo(
    () => getVisibleQuestions(block, onlyDifficult, questionResults),
    [block, onlyDifficult, questionResults],
  );
  const hasQuestions = block.questions.length > 0;
  const isPureReading = !hasQuestions && !onlyDifficult;
  const view = columnView ?? localView;
  const setView = onColumnViewChange ?? setLocalView;
  const effectiveView: StageColumnView = isPureReading ? 'passage' : view;
  const showPassage = effectiveView !== 'questions';
  const showQuestions = effectiveView !== 'passage';
  const hideLocalSwitcher = isPureReading || (mode === 'teach' && columnView !== undefined);

  return (
    <section data-testid="reading-teach" data-mode={mode} data-view={effectiveView} className="space-y-2.5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 className="text-lg font-semibold leading-tight text-slate-900">{block.title}</h2>
          {block.subtitle ? <p className="text-sm text-slate-500">{block.subtitle}</p> : null}
          <p className="text-xs text-slate-500">
            {isPureReading
              ? '纯原文阅读 · 点击英文单词可查义'
              : `共 ${visibleQuestions.length} / ${block.questions.length} 题${
                  onlyDifficult ? ' · 仅看错题（🔴🟡）' : ''
                }`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BlockExtrasBar
            structureNodes={block.structureNodes}
            keyExpressions={block.keyExpressions}
            blockId={block.id}
          />
          {hideLocalSwitcher ? null : (
            <div
              role="group"
              aria-label="显示方式"
              className="inline-flex shrink-0 rounded-lg border border-slate-200 bg-slate-100 p-0.5"
            >
              {VIEW_OPTIONS.map((option) => {
                const selected = effectiveView === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    data-testid={`view-${option.value}`}
                    aria-pressed={selected}
                    onClick={() => setView(option.value)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      selected
                        ? 'bg-sky-600 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-white/80 hover:text-slate-900'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </header>

      {effectiveView === 'both' ? (
        <div
          data-testid="reading-narrow-hint"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800 sm:hidden"
        >
          <span>当前窗口过窄，题目已排在原文下方（拉宽窗口或缩小缩放比例可左右双栏）</span>
          <button
            type="button"
            data-testid="jump-to-questions"
            onClick={() => {
              const node = questionsRef.current;
              if (node !== null && typeof node.scrollIntoView === 'function') {
                node.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }
            }}
            className="shrink-0 rounded border border-amber-300 bg-white px-2 py-0.5 font-medium text-amber-900 hover:bg-amber-100"
          >
            跳到题目 ↓
          </button>
        </div>
      ) : null}

      <div
        data-testid="reading-grid"
        className={
          effectiveView === 'both'
            ? 'grid grid-cols-1 items-start gap-4 sm:grid-cols-2'
            : 'grid grid-cols-1 items-start gap-4'
        }
      >
        {showPassage ? (
          <section
            data-testid="reading-passage"
            aria-label="原文"
            className={`min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm ${
              effectiveView === 'both'
                ? 'sm:sticky sm:top-14 sm:max-h-[calc(100vh-8.5rem)] sm:overflow-y-auto'
                : ''
            }`.trim()}
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
              <h3 className="text-sm font-semibold text-slate-800">原文</h3>
              <span className="text-[11px] text-slate-400">点击英文单词可查义</span>
            </div>
            {block.paragraphs.length === 0 ? (
              <p className="text-sm text-slate-400">暂未录入原文。</p>
            ) : (
              <div className="space-y-1.5">
                {block.paragraphs.map((paragraph) => (
                  <SpotlightParagraph
                    key={paragraph.id}
                    paragraph={paragraph}
                    spotlight={spotlight}
                    showTranslation={showTranslation}
                    blockId={block.id}
                  />
                ))}
              </div>
            )}
          </section>
        ) : null}

        {showQuestions ? (
          <section
            ref={questionsRef}
            data-testid="reading-questions"
            aria-label="题目"
            className="min-w-0 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-1">
              <h3 className="text-sm font-semibold text-slate-800">题目</h3>
              <span className="text-[11px] text-slate-400">点击题卡可定位当前题</span>
            </div>
            {visibleQuestions.length === 0 ? (
              <ReadingEmptyState hasQuestions={hasQuestions} />
            ) : (
              visibleQuestions.map((question) => (
                <QuestionCard
                  key={question.id}
                  question={question}
                  blockId={block.id}
                  questionResult={questionResults[question.id]}
                  spotlight={spotlight}
                  open={answerState.isOpen(question.id)}
                  onToggle={answerState.toggle}
                  onRateQuestion={onRateQuestion}
                  onSpotlightJump={onSpotlightJump}
                />
              ))
            )}
          </section>
        ) : null}
      </div>
    </section>
  );
}
