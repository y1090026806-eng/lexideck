import { useEffect, useRef } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import type {
  QuestionResultSummary,
  RateQuestionHandler,
} from '../../../core/registry/step-types';
import { ClickableText } from '../../../shared/word-engine/ClickableText';
import { DifficultyRater, getKnowledgeTagLabel } from '../../shared';
import type { ChoiceBlank, ChoiceResultState } from '../types';

export interface ChoiceAnalysisCardProps {
  blockId: string;
  blank: ChoiceBlank;
  active: boolean;
  expanded: boolean;
  resultState: ChoiceResultState;
  /** Selection shown as "你的选择" once grading has happened; undefined before grading. */
  selectedLabel: string | undefined;
  resultSummary: QuestionResultSummary | undefined;
  onActivate: (blankId: string) => void;
  onToggle: (blankId: string) => void;
  onRateQuestion: RateQuestionHandler;
}

/** Controls that handle their own clicks; a click on them must not jump the spotlight. */
const INTERACTIVE_SELECTOR =
  'button, select, input, textarea, a, label, [role="button"]';

function cardTone(resultState: ChoiceResultState, active: boolean): string {
  if (resultState === 'correct') return 'border-emerald-500 bg-emerald-50/60';
  if (resultState === 'wrong') return 'border-red-500 bg-red-50/50';
  return active ? 'border-amber-400 bg-white' : 'border-slate-200 bg-white';
}

/**
 * Analysis card for one visible inline-choice blank.
 *
 * Collapsed cards show only the number, knowledge-tag badge and rater; the
 * answer badge, option meanings, correct-option marker, clue and analysis are
 * rendered only while `expanded` (auto in the `answer` beat, explicit teacher
 * toggle, or block-level 显示答案). Clicking a non-control part of the card
 * activates the blank (same as clicking the blank) but never steals focus from
 * the select; controls (rater, toggle, words handled by the word engine) never
 * re-trigger `onSpotlightJump`.
 */
export function ChoiceAnalysisCard({
  blockId,
  blank,
  active,
  expanded,
  resultState,
  selectedLabel,
  resultSummary,
  onActivate,
  onToggle,
  onRateQuestion,
}: ChoiceAnalysisCardProps): ReactNode {
  const rootRef = useRef<HTMLElement | null>(null);
  const bodyId = `choice-card-body-${blank.id}`;

  // "聚焦题卡": bring the active card into view without touching focus.
  useEffect(() => {
    if (!active) return;
    const element = rootRef.current;
    if (element !== null && typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [active]);

  const handleCardClick = (event: MouseEvent<HTMLElement>) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest(INTERACTIVE_SELECTOR) !== null) return;
    onActivate(blank.id);
  };

  const tone = cardTone(resultState, active);
  const activeTone = active ? 'ring-2 ring-amber-300 shadow-sm' : '';
  const tagLabel = getKnowledgeTagLabel(blank.knowledgeTag);

  return (
    <article
      ref={rootRef}
      data-testid={`choice-card-${blank.id}`}
      data-blank-id={blank.id}
      data-blank-number={blank.number}
      data-active={active ? 'true' : 'false'}
      data-expanded={expanded ? 'true' : 'false'}
      data-result={resultState}
      aria-current={active ? 'true' : undefined}
      aria-label={`第 ${blank.number} 题解析`}
      onClick={handleCardClick}
      className={`rounded-xl border p-3 transition-colors ${tone} ${activeTone}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          data-testid={`choice-card-number-${blank.id}`}
          className="rounded bg-slate-800 px-1.5 py-0.5 text-xs font-semibold text-white"
        >
          第 {blank.number} 题
        </span>
        {expanded ? (
          <span
            data-testid={`choice-answer-${blank.id}`}
            data-answer={blank.answer}
            className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700"
          >
            答案：{blank.answer}
          </span>
        ) : null}
        <span
          data-testid={`choice-tag-${blank.id}`}
          data-tag={blank.knowledgeTag}
          className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700"
        >
          {tagLabel}
        </span>
        <DifficultyRater
          questionId={blank.id}
          questionNumber={blank.number}
          knowledgeTag={blank.knowledgeTag}
          value={resultSummary?.difficulty}
          accuracyRate={resultSummary?.accuracyRate}
          onRateQuestion={onRateQuestion}
          className="ml-auto"
        />
        <button
          type="button"
          data-testid={`choice-card-toggle-${blank.id}`}
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={(event) => {
            event.stopPropagation();
            onToggle(blank.id);
          }}
          className="inline-flex items-center rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          {expanded ? '收起解析' : '展开解析'}
        </button>
      </div>

      {expanded ? (
        <div
          id={bodyId}
          data-testid={bodyId}
          data-card-body="true"
          className="mt-2 space-y-2 text-[length:var(--lexi-question-fs,18px)]"
        >
          <div>
            <div className="text-xs font-semibold text-slate-500">选项词义</div>
            <ul className="mt-1 space-y-1">
              {blank.options.map((option) => {
                const isAnswer = option.label === blank.answer;
                const isSelected = selectedLabel === option.label;
                const rowTone = isAnswer
                  ? 'bg-emerald-50 text-emerald-800'
                  : isSelected
                    ? 'bg-red-50 text-red-700'
                    : 'text-slate-700';
                return (
                  <li
                    key={option.label}
                    data-testid={`choice-card-option-${blank.id}-${option.label}`}
                    data-answer={isAnswer ? 'true' : 'false'}
                    data-selected={isSelected ? 'true' : 'false'}
                    className={`flex flex-wrap items-baseline gap-1.5 rounded px-1.5 py-0.5 ${rowTone}`}
                  >
                    <span className="font-semibold">{option.label}.</span>
                    <ClickableText
                      text={option.text}
                      blockId={blockId}
                      className={isAnswer ? 'font-semibold' : undefined}
                    />
                    {option.zh !== undefined && option.zh !== '' ? (
                      <span className="text-slate-500">（{option.zh}）</span>
                    ) : null}
                    {isAnswer ? (
                      <span
                        data-testid={`choice-card-option-answer-${blank.id}-${option.label}`}
                        className="text-xs font-semibold text-emerald-700"
                      >
                        正确选项
                      </span>
                    ) : null}
                    {isSelected ? (
                      <span
                        data-testid={`choice-card-option-selected-${blank.id}-${option.label}`}
                        className={`text-xs font-semibold ${isAnswer ? 'text-emerald-700' : 'text-red-600'}`}
                      >
                        你的选择
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>

          <div
            data-testid={`choice-clue-${blank.id}`}
            className="text-slate-700"
          >
            <span className="text-xs font-semibold text-slate-500">线索：</span>
            {blank.clue.trim() !== '' ? (
              <ClickableText text={blank.clue} blockId={blockId} />
            ) : (
              <span className="text-slate-400">—</span>
            )}
          </div>
        </div>
      ) : null}
    </article>
  );
}
