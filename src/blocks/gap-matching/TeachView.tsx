import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { BlockTeachProps } from '../../core/registry/block-plugin';
import { BlockExtrasBar, isQuestionVisible } from '../shared';
import { GapAnalysisCard } from './GapAnalysisCard';
import { GapParagraph } from './GapParagraph';
import { GapToolbar } from './GapToolbar';
import { OptionsPanel } from './OptionsPanel';
import { collectSignals } from './signals';
import type { GapResults, GapSelections } from './types';

const EMPTY_COPY =
  '当前筛选下没有需要讲评的题目。关闭「仅看错题」可查看全部题目；只有 🔴 重灾 / 🟡 易错 的题目会出现在讲评中。';

/**
 * Teach view for gap-matching: passage with inline selects, A–G option bank,
 * grading / reveal / reset toolbar, signal highlighting and analysis cards.
 * Local state is keyed by gap id; visibility always follows the shared
 * `isQuestionVisible` rule so the interactive selects match `getStepTargets`.
 */
export function GapMatchingTeachView({
  block,
  showTranslation,
  onlyDifficult,
  questionResults,
  onRateQuestion,
  spotlight,
  onSpotlightJump,
  columnView = 'both',
}: BlockTeachProps<'gap_matching'>): ReactNode {
  const [selections, setSelections] = useState<GapSelections>({});
  const [results, setResults] = useState<GapResults>({});
  const [signalsOn, setSignalsOn] = useState(false);
  const [revealed, setRevealed] = useState(false);
  // Per-card explicit teacher overrides; `undefined` follows auto/reveal.
  const [manualOpen, setManualOpen] = useState<Record<string, boolean>>({});

  // A different block starts from a clean slate; same-id edits (QuickEdit)
  // keep the teacher's work.
  useEffect(() => {
    setSelections({});
    setResults({});
    setRevealed(false);
    setManualOpen({});
  }, [block.id]);

  const visibleGaps = useMemo(
    () => block.gaps.filter((gap) => isQuestionVisible(gap.id, onlyDifficult, questionResults)),
    [block.gaps, onlyDifficult, questionResults],
  );
  const visibleGapIds = useMemo(
    () => new Set(visibleGaps.map((gap) => gap.id)),
    [visibleGaps],
  );
  const signals = useMemo(() => collectSignals(visibleGaps), [visibleGaps]);

  const activeQuestionId = spotlight.activeQuestionId;
  const autoAnswerId =
    spotlight.phase === 'answer' && activeQuestionId !== null && visibleGapIds.has(activeQuestionId)
      ? activeQuestionId
      : null;
  const previousAutoRef = useRef<string | null>(autoAnswerId);

  // Entering/leaving the answer beat re-arms the automatic expansion; manual
  // overrides attached to the old or new auto target are dropped.
  useEffect(() => {
    const previous = previousAutoRef.current;
    if (previous === autoAnswerId) return;
    previousAutoRef.current = autoAnswerId;
    setManualOpen((prev) => {
      const next = { ...prev };
      if (previous !== null) delete next[previous];
      if (autoAnswerId !== null) delete next[autoAnswerId];
      return next;
    });
  }, [autoAnswerId]);

  const isExpanded = useCallback(
    (gapId: string): boolean => {
      const override = manualOpen[gapId];
      return override !== undefined ? override : autoAnswerId === gapId || revealed;
    },
    [manualOpen, autoAnswerId, revealed],
  );

  const toggleGap = useCallback(
    (gapId: string): void => {
      setManualOpen((prev) => {
        const override = prev[gapId];
        const current = override !== undefined ? override : autoAnswerId === gapId || revealed;
        return { ...prev, [gapId]: !current };
      });
    },
    [autoAnswerId, revealed],
  );

  const hasVisible = visibleGaps.length > 0;
  const correctCount = visibleGaps.reduce(
    (count, gap) => count + (results[gap.id] === true ? 1 : 0),
    0,
  );
  const hasGrade = visibleGaps.some((gap) => results[gap.id] !== undefined);

  const handleSelect = useCallback((gapId: string, label: string) => {
    setSelections((prev) => {
      const next: Record<string, string> = { ...prev };
      if (label === '') delete next[gapId];
      else next[gapId] = label;
      return next;
    });
    setResults((prev) => {
      // Changing a choice invalidates its stale grading.
      if (prev[gapId] === undefined) return prev;
      const next: Record<string, boolean> = { ...prev };
      delete next[gapId];
      return next;
    });
  }, []);

  const handleGrade = useCallback(() => {
    const next: Record<string, boolean> = {};
    for (const gap of visibleGaps) next[gap.id] = selections[gap.id] === gap.answer;
    setResults(next);
  }, [selections, visibleGaps]);

  const handleReveal = useCallback(() => {
    const nextSelections: Record<string, string> = { ...selections };
    const nextResults: Record<string, boolean> = {};
    for (const gap of visibleGaps) {
      nextSelections[gap.id] = gap.answer;
      nextResults[gap.id] = true;
    }
    setSelections(nextSelections);
    setResults(nextResults);
    setRevealed(true);
    setManualOpen({});
  }, [selections, visibleGaps]);

  const handleReset = useCallback(() => {
    setSelections({});
    setResults({});
    setRevealed(false);
    setManualOpen({});
  }, []);

  const handleToggleSignals = useCallback(() => setSignalsOn((prev) => !prev), []);
  const effectiveView = hasVisible ? columnView : 'passage';
  const showPassage = effectiveView !== 'questions';
  const showAnalysis = hasVisible && effectiveView !== 'passage';

  return (
    <section
      data-testid="gap-teach"
      data-block-id={block.id}
      data-mode="teach"
      data-view={effectiveView}
      className="space-y-3"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 data-testid="gap-title" className="m-0 text-lg font-semibold text-slate-900">
            {block.title}
          </h2>
          {block.subtitle ? <p className="m-0 text-sm text-slate-500">{block.subtitle}</p> : null}
        </div>
        {hasVisible ? (
          <GapToolbar
            signalsOn={signalsOn}
            hasGrade={hasGrade}
            correctCount={correctCount}
            visibleCount={visibleGaps.length}
            onGrade={handleGrade}
            onReveal={handleReveal}
            onReset={handleReset}
            onToggleSignals={handleToggleSignals}
          />
        ) : null}
      </header>

      {hasVisible ? null : (
        <div
          data-testid="gap-empty"
          role="status"
          className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-sm text-slate-600"
        >
          {EMPTY_COPY}
        </div>
      )}

      <div
        className={
          showPassage && showAnalysis
            ? 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(240px,320px)]'
            : !showPassage && showAnalysis
              ? 'grid gap-4 lg:grid-cols-2'
              : 'space-y-4'
        }
      >
        {showPassage ? (
          <div className="space-y-4">
            <div data-testid="gap-passage" className="space-y-3">
              {block.paragraphs.map((paragraph) => (
                <GapParagraph
                  key={paragraph.id}
                  block={block}
                  paragraph={paragraph}
                  visibleGapIds={visibleGapIds}
                  selections={selections}
                  results={results}
                  signals={signals}
                  signalsOn={signalsOn}
                  showTranslation={showTranslation}
                  onSelect={handleSelect}
                  onSpotlightJump={onSpotlightJump}
                />
              ))}
            </div>
            {hasVisible ? (
              <OptionsPanel
                block={block}
                signals={signals}
                signalsOn={signalsOn}
                showTranslation={showTranslation}
              />
            ) : null}
          </div>
        ) : hasVisible ? (
          <OptionsPanel
            block={block}
            signals={signals}
            signalsOn={signalsOn}
            showTranslation={showTranslation}
          />
        ) : null}
        {showAnalysis ? (
          <aside data-testid="gap-analysis-list" aria-label="题目解析" className="space-y-2">
            {visibleGaps.map((gap) => (
              <GapAnalysisCard
                key={gap.id}
                block={block}
                gap={gap}
                active={activeQuestionId === gap.id}
                expanded={isExpanded(gap.id)}
                onToggle={toggleGap}
                questionResults={questionResults}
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
