import { useRef } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import type {
  QuestionResultSummary,
  RateQuestionHandler,
  SpotlightSnapshot,
  StepPhase,
} from '../../core/registry/step-types';
import { ClickableText } from '../../shared/word-engine';
import { DifficultyRater } from '../shared/DifficultyRater';
import { getKnowledgeTagLabel } from '../shared/labels';
import { useScrollActiveIntoView } from '../shared/useScrollActiveIntoView';
import { AnalysisTabs } from './AnalysisTabs';
import type { ReadingQuestion } from './types';

/**
 * Interactive islands inside the card: native controls, clickable word tokens
 * (`role="button"`), the rater group and the answer panel (`data-no-jump`).
 * Clicking any of them must never fire the card's spotlight jump; only the
 * card body / stem / option prose does.
 */
const NO_JUMP_SELECTOR = 'button, a, input, textarea, select, [role="button"], [data-no-jump]';

function isInteractiveClick(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(NO_JUMP_SELECTOR) !== null;
}

export interface QuestionCardProps {
  question: ReadingQuestion;
  blockId: string;
  questionResult?: QuestionResultSummary;
  spotlight: SpotlightSnapshot;
  /** Whether the answer/analysis panel is open (auto or manual). */
  open: boolean;
  onToggle: (questionId: string) => void;
  onRateQuestion: RateQuestionHandler;
  onSpotlightJump: (questionId: string, phase?: StepPhase) => void;
}

/**
 * One reading question card: number, Chinese knowledge-tag badge, difficulty
 * rater, locate-evidence button, stem/options via ClickableText and the answer
 * area with three analysis tabs. The answer area only mounts while `open`.
 */
export function QuestionCard({
  question,
  blockId,
  questionResult,
  spotlight,
  open,
  onToggle,
  onRateQuestion,
  onSpotlightJump,
}: QuestionCardProps): ReactNode {
  const active = spotlight.activeQuestionId === question.id;
  const correctOption = question.options.find((option) => option.label === question.answer);
  const cardRef = useRef<HTMLElement | null>(null);
  useScrollActiveIntoView(cardRef, active);

  const handleCardClick = (event: MouseEvent<HTMLElement>): void => {
    if (isInteractiveClick(event.target)) {
      return;
    }
    onSpotlightJump(question.id, 'question');
  };

  const handleLocate = (event: MouseEvent<HTMLButtonElement>): void => {
    event.stopPropagation();
    onSpotlightJump(question.id, 'evidence');
  };

  const handleToggle = (event: MouseEvent<HTMLButtonElement>): void => {
    event.stopPropagation();
    onToggle(question.id);
  };

  return (
    <article
      ref={cardRef}
      data-testid={`reading-question-${question.id}`}
      data-question-id={question.id}
      data-active={active ? 'true' : 'false'}
      data-open={open ? 'true' : 'false'}
      aria-label={`第 ${question.number} 题`}
      onClick={handleCardClick}
      className={`cursor-pointer rounded-xl border bg-white p-3 shadow-sm transition-shadow ${
        active ? 'border-sky-400 ring-2 ring-sky-200' : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      <header className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-slate-900 px-1.5 text-xs font-semibold text-white">
          {question.number}
        </span>
        <span
          data-testid={`knowledge-tag-${question.id}`}
          className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700"
        >
          {getKnowledgeTagLabel(question.knowledgeTag)}
        </span>
        <DifficultyRater
          questionId={question.id}
          questionNumber={question.number}
          knowledgeTag={question.knowledgeTag}
          value={questionResult?.difficulty}
          accuracyRate={questionResult?.accuracyRate}
          onRateQuestion={onRateQuestion}
          className="ml-auto"
        />
        <button
          type="button"
          data-testid={`locate-${question.id}`}
          title={`第 ${question.number} 题定位原文依据`}
          onClick={handleLocate}
          className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
        >
          定位原文
        </button>
      </header>

      <div
        data-testid={`stem-${question.id}`}
        className="mt-2 text-[length:var(--lexi-question-fs,18px)] font-medium leading-relaxed text-slate-900"
      >
        <ClickableText text={question.stem} blockId={blockId} />
      </div>

      <ul className="mt-2 space-y-1">
        {question.options.map((option) => (
          <li
            key={option.label}
            data-testid={`reading-option-${question.id}-${option.label}`}
            data-option-label={option.label}
            className="flex gap-1.5 text-[length:var(--lexi-question-fs,18px)] leading-snug text-slate-700"
          >
            <span className="font-semibold text-slate-500">{option.label}.</span>
            <ClickableText text={option.text} blockId={blockId} />
          </li>
        ))}
      </ul>

      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          data-testid={`answer-toggle-${question.id}`}
          aria-expanded={open}
          aria-controls={open ? `reading-answer-${question.id}` : undefined}
          onClick={handleToggle}
          className="rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
        >
          {open ? '收起解析' : '查看解析'}
        </button>
      </div>

      {open ? (
        <div
          id={`reading-answer-${question.id}`}
          data-testid={`answer-${question.id}`}
          data-no-jump="true"
          onClick={(event) => event.stopPropagation()}
          className="mt-2 rounded-lg border border-slate-200 bg-slate-50/80 p-2"
        >
          <p className="text-[length:var(--lexi-question-fs,18px)] text-slate-800">
            <span className="text-xs font-semibold text-emerald-700">正确答案：</span>
            <span data-testid={`answer-label-${question.id}`} className="font-semibold text-slate-900">
              {question.answer}
            </span>
            {correctOption !== undefined ? (
              <span className="ml-1 text-slate-600">
                （<ClickableText text={correctOption.text} blockId={blockId} />）
              </span>
            ) : null}
          </p>
          <AnalysisTabs
            questionId={question.id}
            questionNumber={question.number}
            analysis={question.analysis}
            blockId={blockId}
          />
        </div>
      ) : null}
    </article>
  );
}
