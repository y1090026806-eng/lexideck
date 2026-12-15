import type { ReactNode } from 'react';
import { ClickableText } from '../../shared/word-engine';
import { getKnowledgeTagLabel } from '../shared/labels';
import type { ListeningQuestion } from './types';

/**
 * One compact printed listening question. Options are always printed; the
 * answer block (answer, optional evidence quote, analysis) only mounts when
 * `includeAnswers` is true, so a student handout never leaks answers. All
 * English text goes through `<ClickableText />`, the shared word engine.
 */
export interface PrintQuestionProps {
  question: ListeningQuestion;
  blockId: string;
  includeAnswers: boolean;
}

export function PrintQuestion({
  question,
  blockId,
  includeAnswers,
}: PrintQuestionProps): ReactNode {
  const evidenceQuote = question.evidenceQuote?.trim() ?? '';
  const analysis = question.analysis.trim();

  return (
    <li
      data-testid={`listening-print-question-${question.id}`}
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
            data-testid={`listening-print-option-${question.id}-${option.label}`}
            className="flex gap-1 text-[12px] leading-snug text-slate-700"
          >
            <span className="font-semibold text-slate-500">{option.label}.</span>
            <ClickableText text={option.text} blockId={blockId} />
          </li>
        ))}
      </ul>

      {includeAnswers ? (
        <div
          data-testid={`listening-print-answer-${question.id}`}
          className="mt-1 space-y-0.5 rounded bg-slate-50 px-1.5 py-1 text-[11.5px] leading-snug text-slate-700"
        >
          <p>
            <span className="font-semibold text-slate-900">答案：{question.answer}</span>
          </p>
          {evidenceQuote !== '' ? (
            <p data-testid={`listening-print-evidence-${question.id}`}>
              <span className="font-semibold text-slate-600">原文依据：</span>
              <ClickableText text={evidenceQuote} blockId={blockId} />
            </p>
          ) : null}
          {analysis !== '' ? (
            <p data-testid={`listening-print-analysis-${question.id}`}>
              <span className="font-semibold text-slate-600">解析：</span>
              <ClickableText text={analysis} blockId={blockId} />
            </p>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
