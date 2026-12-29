import { useRef } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import type {
  QuestionResultSummary,
  RateQuestionHandler,
} from '../../../core/registry/step-types';
import { DifficultyRater, getKnowledgeTagLabel, useScrollActiveIntoView } from '../../shared';
import { formatHint } from '../display';
import type { InlineFillBlank } from '../display';

export interface AnalysisCardProps {
  blank: InlineFillBlank;
  active: boolean;
  expanded: boolean;
  resultSummary?: QuestionResultSummary;
  onToggle: (blankId: string) => void;
  onRateQuestion: RateQuestionHandler;
}

const INTERACTIVE_SELECTOR = 'button, input, textarea, select, a, label';

/**
 * Per-blank analysis card: number + hint + knowledge-tag badge + three-tier
 * difficulty rater in the header; accepted answers and analysis in the body.
 *
 * The body and accepted answers are visible only while `expanded` (auto in the
 * `answer` beat, explicit teacher toggle, or block-level 显示答案) — focusing or
 * clicking the input never expands the card. Clicks on the rater or on the
 * expanded body never collapse the card.
 */
export function AnalysisCard({
  blank,
  active,
  expanded,
  resultSummary,
  onToggle,
  onRateQuestion,
}: AnalysisCardProps): ReactNode {
  const hint = formatHint(blank.hint);
  const bodyId = `fill-card-body-${blank.id}`;
  const cardRef = useRef<HTMLElement | null>(null);
  useScrollActiveIntoView(cardRef, active);

  const handleCardClick = (event: MouseEvent<HTMLElement>) => {
    const target = event.target as Element | null;
    if (target === null) return;
    if (target.closest(INTERACTIVE_SELECTOR) !== null) return;
    if (target.closest('[data-card-body]') !== null) return;
    onToggle(blank.id);
  };

  return (
    <article
      ref={cardRef}
      data-testid={`fill-card-${blank.id}`}
      data-blank-id={blank.id}
      data-active={active ? 'true' : 'false'}
      data-expanded={expanded ? 'true' : 'false'}
      aria-label={`第 ${blank.number} 题解析`}
      onClick={handleCardClick}
      className={`rounded-lg border bg-white px-3 py-2 transition-shadow ${
        active
          ? 'border-amber-400 shadow-sm ring-2 ring-amber-300'
          : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          data-testid={`fill-card-toggle-${blank.id}`}
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={(event) => {
            event.stopPropagation();
            onToggle(blank.id);
          }}
          className="flex min-w-0 flex-wrap items-center gap-1.5 rounded text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          <span
            data-testid={`fill-card-number-${blank.id}`}
            className="inline-flex min-w-[1.5rem] items-center justify-center rounded-full bg-slate-700 px-1 text-[11px] font-semibold leading-4 text-white"
          >
            {blank.number}
          </span>
          {hint !== null ? (
            <span className="text-xs text-slate-500">{hint}</span>
          ) : null}
          <span
            data-testid={`fill-card-tag-${blank.id}`}
            className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700"
          >
            {getKnowledgeTagLabel(blank.knowledgeTag)}
          </span>
          <span className="text-xs text-slate-400">{expanded ? '收起解析' : '展开解析'}</span>
        </button>
        <DifficultyRater
          questionId={blank.id}
          questionNumber={blank.number}
          knowledgeTag={blank.knowledgeTag}
          value={resultSummary?.difficulty}
          accuracyRate={resultSummary?.accuracyRate}
          onRateQuestion={onRateQuestion}
          className="shrink-0"
        />
      </div>

      {expanded ? (
        <div
          id={bodyId}
          data-testid={bodyId}
          data-card-body="true"
          className="mt-2 space-y-2 border-t border-slate-100 pt-2 text-[length:var(--lexi-question-fs,18px)]"
        >
          <div className="leading-6">
            <span className="text-sm font-medium text-slate-600">可接受答案：</span>
            {blank.acceptedAnswers.length > 0 ? (
              <span data-testid={`fill-card-answers-${blank.id}`} className="text-slate-800">
                {blank.acceptedAnswers.map((answer, index) => (
                  <span key={`${blank.id}-answer-${index}`}>
                    {index > 0 ? <span className="text-slate-400"> / </span> : null}
                    <span
                      data-testid={`fill-card-answer-${blank.id}-${index}`}
                      className="rounded bg-emerald-50 px-1 py-0.5 font-medium text-emerald-800"
                    >
                      {answer}
                    </span>
                  </span>
                ))}
              </span>
            ) : (
              <span className="text-slate-400">（未设置）</span>
            )}
          </div>
          <div className="leading-6">
            <span className="text-sm font-medium text-slate-600">解析：</span>
            <span
              data-testid={`fill-card-analysis-${blank.id}`}
              className="whitespace-pre-wrap text-slate-800"
            >
              {blank.analysis.trim() === '' ? '（暂无解析）' : blank.analysis}
            </span>
          </div>
        </div>
      ) : null}
    </article>
  );
}
