import type { ReactNode } from 'react';
import type { BlockTeachProps } from '../../core/registry/block-plugin';
import { BlockExtrasBar } from '../shared';
import { AnalysisCard } from './teach/AnalysisCard';
import { FillParagraph } from './teach/FillParagraph';
import { FillToolbar } from './teach/FillToolbar';
import { useFillTeachState } from './useFillTeachState';

/**
 * Classroom view for inline-fill: toolbar (批改 / 显示答案 / 重置), the passage
 * with one numbered input per visible blank, and analysis cards driven by the
 * page spotlight. Hidden blanks (onlyDifficult) stay in the passage as static
 * numbered placeholders without inputs, hints or cards.
 */
export function TeachView({
  block,
  mode,
  showTranslation,
  onlyDifficult,
  questionResults,
  onRateQuestion,
  spotlight,
  onSpotlightJump,
}: BlockTeachProps<'inline_fill'>): ReactNode {
  const state = useFillTeachState({
    block,
    onlyDifficult,
    questionResults,
    spotlight,
    onSpotlightJump,
  });
  const results = state.graded ? state.grade.results : null;

  return (
    <section
      data-testid="fill-teach"
      data-block-id={block.id}
      data-mode={mode}
      className="space-y-3 text-slate-800"
    >
      <header className="space-y-0.5">
        {block.title ? (
          <h3 data-testid="fill-title" className="text-base font-semibold text-slate-900">
            {block.title}
          </h3>
        ) : null}
        {block.subtitle ? (
          <p data-testid="fill-subtitle" className="text-xs text-slate-500">
            {block.subtitle}
          </p>
        ) : null}
      </header>

      {!state.hasVisible ? (
        <div
          data-testid="fill-empty"
          className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500"
        >
          当前筛选下暂无需要讲评的填空题。
        </div>
      ) : (
        <>
          <FillToolbar
            graded={state.graded}
            correctCount={state.grade.correctCount}
            total={state.grade.total}
            onGrade={state.gradeNow}
            onReveal={state.reveal}
            onReset={state.reset}
          />

          <div data-testid="fill-paragraphs" className="space-y-2">
            {block.paragraphs.map((paragraph) => (
              <FillParagraph
                key={paragraph.id}
                paragraph={paragraph}
                blockId={block.id}
                visibleIds={state.visibleIds}
                blankByNumber={state.blankByNumber}
                answers={state.answers}
                results={results}
                activeId={state.activeId}
                showTranslation={showTranslation}
                onAnswerChange={state.setAnswer}
                onActivate={state.activate}
              />
            ))}
          </div>

          <div data-testid="fill-cards" className="space-y-1.5">
            {state.visibleBlanks.map((blank) => (
              <AnalysisCard
                key={blank.id}
                blank={blank}
                active={state.activeId === blank.id}
                expanded={state.isExpanded(blank.id)}
                resultSummary={questionResults[blank.id]}
                onToggle={state.toggleExpanded}
                onRateQuestion={onRateQuestion}
              />
            ))}
          </div>
        </>
      )}

      <BlockExtrasBar
        structureNodes={block.structureNodes}
        keyExpressions={block.keyExpressions}
        blockId={block.id}
      />
    </section>
  );
}
