import type { ReactNode } from 'react';
import { ClickableText } from '../../shared/word-engine';
import { getKnowledgeTagLabel } from '../shared/labels';
import type { ReadingQuestion } from './types';

export interface PrintQuestionProps {
  question: ReadingQuestion;
  blockId: string;
  includeAnswers: boolean;
}

/**
 * One compact printed question. Options are always printed; the answer and
 * analysis block only mounts when `includeAnswers` is true, so a student
 * handout never leaks answers. All English text uses `<ClickableText />`.
 */
export function PrintQuestion({
  question,
  blockId,
  includeAnswers,
}: PrintQuestionProps): ReactNode {
  const { analysis } = question;
  const whyCorrect = analysis.whyCorrect.trim();
  const takeaway = analysis.takeaway?.trim() ?? '';

  return (
    <li
      data-testid={`print-question-${question.id}`}
      data-question-id={question.id}
      className="break-inside-avoid border-b border-dashed border-slate-200 pb-1.5 last:border-b-0"
    >
      <div className="flex items-baseline gap-1.5">
        <span className="shrink-0 font-semibold text-slate-900">{question.number}.</span>
        <span className="min-w-0 flex-1 font-medium text-slate-900">
          <ClickableText text={question.stem} blockId={blockId} />
        </span>
        <span className="shrink-0 text-[10px] text-slate-400">
          {getKnowledgeTagLabel(question.knowledgeTag)}
        </span>
      </div>

      <ul className="mt-0.5 grid list-none grid-cols-1 gap-x-4 gap-y-0.5 pl-4 sm:grid-cols-2">
        {question.options.map((option) => (
          <li
            key={option.label}
            data-testid={`print-option-${question.id}-${option.label}`}
            className="flex gap-1 text-[12px] leading-snug text-slate-700"
          >
            <span className="font-semibold text-slate-500">{option.label}.</span>
            <ClickableText text={option.text} blockId={blockId} />
          </li>
        ))}
      </ul>

      {includeAnswers ? (
        <div
          data-testid={`print-answer-${question.id}`}
          className="mt-1 space-y-0.5 rounded bg-slate-50 px-1.5 py-1 text-[11.5px] leading-snug text-slate-700"
        >
          <p>
            <span className="font-semibold text-emerald-700">答案：</span>
            <span className="font-semibold text-slate-900">{question.answer}</span>
          </p>
          {whyCorrect !== '' ? (
            <p>
              <span className="font-semibold text-slate-800">解析：</span>
              <ClickableText text={analysis.whyCorrect} blockId={blockId} />
            </p>
          ) : null}
          {analysis.distractors.length > 0 ? (
            <p>
              <span className="font-semibold text-slate-800">干扰项：</span>
              {analysis.distractors.map((item) => (
                <span key={item.label} className="mr-2 inline-block">
                  <span className="font-semibold text-slate-700">{item.label}</span>{' '}
                  <ClickableText text={item.reason} blockId={blockId} />
                </span>
              ))}
            </p>
          ) : null}
          {takeaway !== '' ? (
            <p>
              <span className="font-semibold text-slate-800">规律：</span>
              <ClickableText text={analysis.takeaway ?? ''} blockId={blockId} />
            </p>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
