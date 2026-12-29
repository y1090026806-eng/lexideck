import { useRef } from 'react';
import type { ReactNode } from 'react';
import type {
  QuestionResultsMap,
  RateQuestionHandler,
} from '../../core/registry/step-types';
import { ClickableText } from '../../shared/word-engine';
import { DifficultyRater, getKnowledgeTagLabel, useScrollActiveIntoView } from '../shared';
import { findOptionByLabel } from './model';
import type { GapItem, GapMatchingBlock } from './types';

export interface GapAnalysisCardProps {
  block: GapMatchingBlock;
  gap: GapItem;
  /** True when the spotlight is pointing at this gap. */
  active: boolean;
  /** Whether the answer/analysis body is open (auto in answer beat, manual, or revealed). */
  expanded: boolean;
  /** Explicit teacher toggle for this card. */
  onToggle: (gapId: string) => void;
  questionResults: QuestionResultsMap;
  onRateQuestion: RateQuestionHandler;
}

/**
 * One gap's answer / cohesion analysis card.
 *
 * The parent owns `expanded`: it opens automatically only when the spotlight
 * lands on this gap in the `answer` phase, when the teacher toggles this card
 * by hand, or after the block-level 显示答案 action. Collapsed cards never
 * render the answer badge or body. The card itself is not a spotlight target,
 * so clicks inside never jump the presenter.
 */
export function GapAnalysisCard({
  block,
  gap,
  active,
  expanded,
  onToggle,
  questionResults,
  onRateQuestion,
}: GapAnalysisCardProps): ReactNode {
  const result = questionResults[gap.id];
  const answerOption = findOptionByLabel(block, gap.answer);
  const cardRef = useRef<HTMLElement | null>(null);
  useScrollActiveIntoView(cardRef, active);

  return (
    <section
      ref={cardRef}
      data-testid={`gap-card-${gap.id}`}
      data-gap-number={gap.number}
      data-active={active ? 'true' : 'false'}
      data-expanded={expanded ? 'true' : 'false'}
      className={`rounded-lg border p-3 transition-colors ${
        active ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-300' : 'border-slate-200 bg-white'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-semibold text-white">
            第 {gap.number} 题
          </span>
          {expanded ? (
            <span
              data-testid={`gap-answer-${gap.id}`}
              className="rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-800"
            >
              答案：{gap.answer}
            </span>
          ) : null}
          <span
            data-testid={`gap-tag-${gap.id}`}
            className="rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-medium text-sky-800"
          >
            {getKnowledgeTagLabel(gap.knowledgeTag)}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DifficultyRater
            questionId={gap.id}
            questionNumber={gap.number}
            knowledgeTag={gap.knowledgeTag}
            value={result?.difficulty}
            accuracyRate={result?.accuracyRate}
            onRateQuestion={onRateQuestion}
          />
          <button
            type="button"
            data-testid={`gap-card-toggle-${gap.id}`}
            aria-expanded={expanded}
            onClick={() => onToggle(gap.id)}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
          >
            {expanded ? '收起解析' : '展开解析'}
          </button>
        </div>
      </div>

      {expanded ? (
        <div
          data-testid={`gap-card-body-${gap.id}`}
          className="mt-2 space-y-1.5 border-t border-slate-200/70 pt-2 text-[length:var(--lexi-question-fs,18px)] text-slate-700"
        >
          {answerOption !== undefined ? (
            <p data-testid={`gap-correct-option-${gap.id}`} className="m-0">
              <span className="mr-1 text-xs font-semibold text-slate-500">正确选项：</span>
              <ClickableText
                text={answerOption.text}
                sentenceSource={answerOption.text}
                blockId={block.id}
              />
            </p>
          ) : null}
          {gap.cohesionSignals.length > 0 ? (
            <div
              data-testid={`gap-signals-${gap.id}`}
              className="flex flex-wrap items-center gap-1"
            >
              <span className="text-xs font-semibold text-slate-500">衔接信号：</span>
              {gap.cohesionSignals.map((signal) => (
                <span
                  key={signal}
                  className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-900"
                >
                  <ClickableText text={signal} sentenceSource={signal} blockId={block.id} />
                </span>
              ))}
            </div>
          ) : null}
          {gap.analysis.trim().length > 0 ? (
            <p data-testid={`gap-analysis-${gap.id}`} className="m-0 leading-6">
              <span className="mr-1 text-xs font-semibold text-slate-500">衔接分析：</span>
              <ClickableText text={gap.analysis} blockId={block.id} />
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
