import type { ReactNode } from 'react';
import type { BlockPrintProps } from '../../core/registry/block-plugin';
import { ClickableText } from '../../shared/word-engine';
import { ReadingEmptyState } from './EmptyState';
import { PrintQuestion } from './PrintQuestion';
import { getVisibleQuestions } from './steps';

/**
 * Compact A4 handout for the reading block. Questions follow the same
 * `onlyDifficult` filter as the clicker; answers/analysis are only rendered
 * when `includeAnswers` is true. The passage is printed alongside the questions
 * (no Chinese translation here — keep the sheet compact for the classroom).
 */
export function ReadingPrintView({
  block,
  onlyDifficult,
  questionResults,
  includeAnswers,
}: BlockPrintProps<'reading_mcq'>): ReactNode {
  const visibleQuestions = getVisibleQuestions(block, onlyDifficult, questionResults);
  const hasQuestions = block.questions.length > 0;

  return (
    <article
      data-testid="reading-print"
      data-include-answers={includeAnswers ? 'true' : 'false'}
      className="mx-auto w-full max-w-[820px] bg-white p-4 text-[13px] leading-snug text-slate-900 print:max-w-none print:p-0"
    >
      <header className="mb-2 border-b border-slate-300 pb-1.5">
        <h2 className="text-base font-semibold leading-tight">{block.title}</h2>
        {block.subtitle ? <p className="text-xs text-slate-500">{block.subtitle}</p> : null}
        <p className="mt-0.5 text-[11px] text-slate-500">
          阅读理解 · {visibleQuestions.length} 题
          {onlyDifficult ? ' · 仅错题（🔴🟡）' : ''}
          {includeAnswers ? ' · 含答案与解析' : ' · 不含答案'}
        </p>
      </header>

      {visibleQuestions.length === 0 ? (
        <ReadingEmptyState hasQuestions={hasQuestions} />
      ) : (
        <>
          {block.paragraphs.length > 0 ? (
            <section data-testid="print-passage" aria-label="原文" className="mb-2.5 space-y-1">
              {block.paragraphs.map((paragraph, index) => (
                <p key={paragraph.id} className="text-[12.5px] leading-relaxed">
                  <span className="mr-1 align-baseline text-[10px] font-semibold text-slate-400">
                    P{index + 1}
                  </span>
                  <ClickableText text={paragraph.en} blockId={block.id} />
                </p>
              ))}
            </section>
          ) : null}

          <ol data-testid="print-questions" className="list-none space-y-2 pl-0">
            {visibleQuestions.map((question) => (
              <PrintQuestion
                key={question.id}
                question={question}
                blockId={block.id}
                includeAnswers={includeAnswers}
              />
            ))}
          </ol>
        </>
      )}
    </article>
  );
}
