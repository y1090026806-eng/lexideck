import type { MouseEvent, ReactNode } from 'react';
import type {
  QuestionResultSummary,
  RateQuestionHandler,
} from '../../core/registry/step-types';
import { ClickableText } from '../../shared/word-engine';
import { DifficultyRater } from '../shared/DifficultyRater';
import { getKnowledgeTagLabel } from '../shared/labels';
import type { ListeningQuestion } from './types';

export interface ListeningQuestionCardProps {
  blockId: string;
  question: ListeningQuestion;
  questionResult?: QuestionResultSummary;
  /** Whether the answer/analysis panel is open (manual, answer beat or block reveal). */
  open: boolean;
  /** Whether the spotlight is currently on this question (question/evidence/answer). */
  active: boolean;
  /** Whether this question's owning segment has valid calibrated bounds. */
  segmentPlayable: boolean;
  /** Whether this question belongs to the currently focused segment. */
  inFocusedSegment: boolean;
  onToggleAnswer: (questionId: string) => void;
  onRateQuestion: RateQuestionHandler;
  onPlaySegment: (questionId: string) => void;
  onLocate: (questionId: string) => void;
}

/**
 * One listening question card.
 *
 * Header (number, knowledge badge, rater, locate), stem and options are always
 * visible; the answer key, analysis and evidence quote only mount while `open`
 * is true. Nothing outside the answer panel reads `question.answer` or
 * `question.analysis`, which is what keeps the zero-spoiler guarantee structural.
 */
export function ListeningQuestionCard({
  blockId,
  question,
  questionResult,
  open,
  active,
  segmentPlayable,
  inFocusedSegment,
  onToggleAnswer,
  onRateQuestion,
  onPlaySegment,
  onLocate,
}: ListeningQuestionCardProps): ReactNode {
  const correctOption = question.options.find((option) => option.label === question.answer);
  const evidenceQuote = question.evidenceQuote?.trim() ?? '';

  const handlePlaySegment = (event: MouseEvent<HTMLButtonElement>): void => {
    event.stopPropagation();
    onPlaySegment(question.id);
  };

  const handleLocate = (event: MouseEvent<HTMLButtonElement>): void => {
    event.stopPropagation();
    onLocate(question.id);
  };

  const handleToggle = (event: MouseEvent<HTMLButtonElement>): void => {
    event.stopPropagation();
    onToggleAnswer(question.id);
  };

  return (
    <article
      data-testid={`listening-question-${question.id}`}
      data-question-id={question.id}
      data-active={active ? 'true' : 'false'}
      data-in-focused-segment={inFocusedSegment ? 'true' : 'false'}
      data-open={open ? 'true' : 'false'}
      aria-label={`第 ${question.number} 题`}
      className={`rounded-xl border p-3 shadow-sm transition-shadow ${
        active
          ? 'border-sky-400 bg-white ring-2 ring-sky-200'
          : inFocusedSegment
            ? 'border-indigo-300 bg-indigo-50/30'
            : 'border-slate-200 bg-white'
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
          data-testid={`listening-play-question-${question.id}`}
          data-playable={segmentPlayable ? 'true' : 'false'}
          title={
            segmentPlayable
              ? `播放第 ${question.number} 题所在音频段`
              : '该段尚未标定起止时间，请先在备课态标界'
          }
          onClick={handlePlaySegment}
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${
            segmentPlayable
              ? 'border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
              : 'border-slate-300 bg-slate-100 text-slate-400 hover:bg-slate-100'
          }`}
        >
          ▶ 播放本段
        </button>
        <button
          type="button"
          data-testid={`listening-locate-${question.id}`}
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
            data-testid={`listening-option-${question.id}-${option.label}`}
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
          data-testid={`listening-answer-toggle-${question.id}`}
          aria-expanded={open}
          aria-controls={open ? `listening-answer-${question.id}` : undefined}
          onClick={handleToggle}
          className="rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
        >
          {open ? '收起解析' : '查看解析'}
        </button>
      </div>

      {open ? (
        <div
          id={`listening-answer-${question.id}`}
          data-testid={`listening-answer-${question.id}`}
          className="mt-2 rounded-lg border border-slate-200 bg-slate-50/80 p-2"
        >
          <p className="text-[length:var(--lexi-question-fs,18px)] text-slate-800">
            <span className="text-xs font-semibold text-emerald-700">正确答案：</span>
            <span
              data-testid={`listening-answer-label-${question.id}`}
              className="font-semibold text-slate-900"
            >
              {question.answer}
            </span>
            {correctOption !== undefined ? (
              <span className="ml-1 text-slate-600">
                （<ClickableText text={correctOption.text} blockId={blockId} />）
              </span>
            ) : null}
          </p>
          <p
            data-testid={`listening-analysis-${question.id}`}
            className="mt-1 text-[length:var(--lexi-question-fs,18px)] leading-relaxed text-slate-700"
          >
            <span className="text-xs font-semibold text-slate-500">解析：</span>
            {question.analysis}
          </p>
          {evidenceQuote !== '' ? (
            <p className="mt-1 text-[length:var(--lexi-question-fs,18px)] leading-relaxed text-slate-600">
              <span className="text-xs font-semibold text-slate-500">原文依据：</span>
              {evidenceQuote}
            </p>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
