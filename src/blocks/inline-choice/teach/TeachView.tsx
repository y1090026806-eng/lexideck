import type { ReactNode } from 'react';
import type { BlockTeachProps } from '../../../core/registry/block-plugin';
import { BlockExtrasBar } from '../../shared';
import { EMPTY_TEACH_COPY } from '../model';
import { ChoiceAnalysisCard } from './ChoiceAnalysisCard';
import { ChoiceParagraph } from './ChoiceParagraph';
import { ChoiceToolbar } from './ChoiceToolbar';
import { useChoiceTeachState } from './useChoiceTeachState';

/**
 * Teach view for inline-choice (语境选词): passage with inline selects, a
 * 批改 / 显示答案 / 重置 toolbar, and one analysis card per visible blank.
 *
 * Visibility follows the shared `isQuestionVisible` rule, so the interactive
 * selects and cards always match `getStepTargets`. Local state is keyed by
 * blank id; a different block starts from a clean slate while same-id edits
 * (QuickEdit) keep the teacher's work.
 */
export function InlineChoiceTeachView({
  block,
  showTranslation,
  onlyDifficult,
  questionResults,
  onRateQuestion,
  spotlight,
  onSpotlightJump,
  columnView = 'both',
}: BlockTeachProps<'inline_choice'>): ReactNode {
  const state = useChoiceTeachState({
    block,
    onlyDifficult,
    questionResults,
    activeQuestionId: spotlight.activeQuestionId,
    phase: spotlight.phase,
    onSpotlightJump,
  });
  const effectiveView = state.hasVisible ? columnView : 'passage';
  const showPassage = effectiveView !== 'questions';
  const showQuestions = state.hasVisible && effectiveView !== 'passage';

  return (
    <section
      data-testid="choice-teach"
      data-block-id={block.id}
      data-mode="teach"
      data-view={effectiveView}
      className="space-y-3"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 data-testid="choice-title" className="m-0 text-lg font-semibold text-slate-900">
            {block.title}
          </h2>
          {block.subtitle ? (
            <p data-testid="choice-subtitle" className="m-0 text-sm text-slate-500">
              {block.subtitle}
            </p>
          ) : null}
        </div>
        {state.hasVisible ? (
          <ChoiceToolbar
            scoreText={state.scoreText}
            correctCount={state.correctCount}
            totalCount={state.totalCount}
            hasScore={state.hasScore}
            onGrade={state.gradeNow}
            onReveal={state.reveal}
            onReset={state.reset}
          />
        ) : null}
      </header>

      {state.hasVisible ? null : (
        <div
          data-testid="choice-empty"
          role="status"
          className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-sm text-slate-600"
        >
          {EMPTY_TEACH_COPY}
        </div>
      )}

      <div
        className={
          showPassage && showQuestions
            ? 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(240px,320px)]'
            : 'space-y-4'
        }
      >
        {showPassage ? (
          <div
            data-testid="choice-passage"
            className={`space-y-3 ${
              showQuestions
                ? 'lg:sticky lg:top-14 lg:max-h-[calc(100vh-8.5rem)] lg:overflow-y-auto'
                : ''
            }`.trim()}
          >
            {block.paragraphs.map((paragraph) => (
              <ChoiceParagraph
                key={paragraph.id}
                blockId={block.id}
                paragraph={paragraph}
                blanksByNumber={state.blanksByNumber}
                visibleBlankIds={state.visibleBlankIds}
                selections={state.selections}
                activeId={state.activeId}
                showTranslation={showTranslation}
                resultFor={state.resultFor}
                onActivate={state.activate}
                onSelect={state.selectOption}
              />
            ))}
          </div>
        ) : null}
        {showQuestions ? (
          <aside
            data-testid="choice-analysis-list"
            aria-label="题目解析"
            className={
              effectiveView === 'questions' ? 'grid gap-3 sm:grid-cols-2' : 'space-y-2'
            }
          >
            {state.visibleBlanks.map((blank) => (
              <ChoiceAnalysisCard
                key={blank.id}
                blockId={block.id}
                blank={blank}
                active={state.activeId === blank.id}
                expanded={state.isExpanded(blank.id)}
                resultState={state.resultFor(blank)}
                selectedLabel={state.graded ? state.selections[blank.id] : undefined}
                resultSummary={questionResults[blank.id]}
                onActivate={state.activate}
                onToggle={state.toggleExpanded}
                onRateQuestion={onRateQuestion}
              />
            ))}
          </aside>
        ) : null}
      </div>

      <BlockExtrasBar
        structureNodes={block.structureNodes}
        keyExpressions={block.keyExpressions}
        blockId={block.id}
      />
    </section>
  );
}
