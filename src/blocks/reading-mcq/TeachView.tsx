import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { BlockTeachProps } from '../../core/registry/block-plugin';
import { SpotlightParagraph } from '../../shared/spotlight';
import { BlockExtrasBar } from '../shared/BlockExtrasBar';
import { ReadingEmptyState } from './EmptyState';
import { QuestionCard } from './QuestionCard';
import { getVisibleQuestions } from './steps';
import { useAnswerOpenState } from './useAnswerOpenState';

type ViewMode = 'both' | 'passage' | 'questions';

const VIEW_OPTIONS: readonly { value: ViewMode; label: string }[] = [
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
}: BlockTeachProps<'reading_mcq'>): ReactNode {
  const [view, setView] = useState<ViewMode>('both');
  const answerState = useAnswerOpenState(spotlight);
  const visibleQuestions = useMemo(
    () => getVisibleQuestions(block, onlyDifficult, questionResults),
    [block, onlyDifficult, questionResults],
  );
  const hasQuestions = block.questions.length > 0;
  const isPureReading = !hasQuestions && !onlyDifficult;
  const effectiveView: ViewMode = isPureReading ? 'passage' : view;
  const showPassage = effectiveView !== 'questions';
  const showQuestions = effectiveView !== 'passage';

  return (
    <section data-testid="reading-teach" data-mode={mode} data-view={effectiveView} className="space-y-3">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-tight text-slate-900">{block.title}</h2>
          {block.subtitle ? <p className="mt-0.5 text-sm text-slate-500">{block.subtitle}</p> : null}
          <p className="mt-0.5 text-xs text-slate-500">
            {isPureReading
              ? '纯原文阅读 · 点击英文单词可查义'
              : `共 ${visibleQuestions.length} / ${block.questions.length} 题${
                  onlyDifficult ? ' · 仅看错题（🔴🟡）' : ''
                }`}
          </p>
        </div>
        <div
          role="group"
          aria-label="显示方式"
          className={`inline-flex shrink-0 rounded-lg border border-slate-200 bg-slate-50 p-0.5 ${
            isPureReading ? 'hidden' : ''
          }`}
          hidden={isPureReading}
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
                  selected ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </header>

      <BlockExtrasBar
        structureNodes={block.structureNodes}
        keyExpressions={block.keyExpressions}
        blockId={block.id}
      />

      <div
        className={
          effectiveView === 'both'
            ? 'grid grid-cols-1 items-start gap-4 lg:grid-cols-2'
            : 'grid grid-cols-1 items-start gap-4'
        }
      >
        {showPassage ? (
          <section
            data-testid="reading-passage"
            aria-label="原文"
            className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
          >
            <div className="mb-2 flex items-center justify-between">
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
          <section data-testid="reading-questions" aria-label="题目" className="space-y-3">
            <div className="flex items-center justify-between">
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
