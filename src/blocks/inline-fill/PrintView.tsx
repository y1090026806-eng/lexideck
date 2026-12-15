import { useMemo } from 'react';
import type { ReactNode } from 'react';
import type { BlockPrintProps } from '../../core/registry/block-plugin';
import { getKnowledgeTagLabel } from '../shared';
import { indexBlanksByNumber } from './display';
import { PrintParagraph } from './print/PrintParagraph';
import { getVisibleFillBlanks } from './targets';

/**
 * Compact A4 print view for inline-fill.
 *
 * - `onlyDifficult` filters blanks exactly like TeachView / getStepTargets;
 *   hidden gaps stay in the passage as plain underlines.
 * - Visible blanks print as numbered underlines with their hints.
 * - Accepted answers, knowledge tag and analysis are emitted only when
 *   `includeAnswers` is true.
 * - English runs use `<ClickableText>` so words remain look-up-able in the
 *   on-screen preview / print pipeline.
 */
export function PrintView({
  block,
  onlyDifficult,
  questionResults,
  includeAnswers,
}: BlockPrintProps<'inline_fill'>): ReactNode {
  const visibleBlanks = useMemo(
    () => getVisibleFillBlanks(block, { onlyDifficult, questionResults }),
    [block, onlyDifficult, questionResults],
  );
  const visibleIds = useMemo(
    () => new Set(visibleBlanks.map((blank) => blank.id)),
    [visibleBlanks],
  );
  const blankByNumber = useMemo(() => indexBlanksByNumber(block.blanks), [block.blanks]);
  const hasVisible = visibleBlanks.length > 0;

  return (
    <section
      data-testid="fill-print"
      data-block-id={block.id}
      data-include-answers={includeAnswers ? 'true' : 'false'}
      className="space-y-2 text-sm leading-6 text-slate-900 print:space-y-1 print:text-xs print:leading-5"
    >
      <header className="space-y-0.5 border-b border-slate-200 pb-1">
        {block.title ? (
          <h3 data-testid="fill-print-title" className="text-sm font-semibold text-slate-900 print:text-xs">
            {block.title}
          </h3>
        ) : null}
        {block.subtitle ? (
          <p data-testid="fill-print-subtitle" className="text-xs text-slate-500">
            {block.subtitle}
          </p>
        ) : null}
      </header>

      {!hasVisible ? (
        <div
          data-testid="fill-print-empty"
          className="rounded border border-dashed border-slate-300 px-3 py-3 text-center text-xs text-slate-500"
        >
          <span data-testid="fill-empty">当前筛选下暂无需要讲评的填空题。</span>
        </div>
      ) : (
        <>
          <div data-testid="fill-print-paragraphs" className="space-y-1">
            {block.paragraphs.map((paragraph) => (
              <PrintParagraph
                key={paragraph.id}
                paragraph={paragraph}
                blockId={block.id}
                visibleIds={visibleIds}
                blankByNumber={blankByNumber}
              />
            ))}
          </div>

          {includeAnswers ? (
            <div
              data-testid="fill-print-answers"
              className="space-y-1 border-t border-slate-300 pt-1.5"
            >
              <h4 className="text-xs font-semibold text-slate-700">答案与解析</h4>
              {visibleBlanks.map((blank) => (
                <div
                  key={blank.id}
                  data-testid={`fill-print-answer-${blank.id}`}
                  className="text-xs leading-5"
                >
                  <span className="font-semibold text-slate-800">{blank.number}.</span>{' '}
                  <span
                    data-testid={`fill-print-answer-text-${blank.id}`}
                    className="font-medium text-emerald-800"
                  >
                    {blank.acceptedAnswers.length > 0
                      ? blank.acceptedAnswers.join(' / ')
                      : '（未设置）'}
                  </span>
                  <span
                    data-testid={`fill-print-answer-tag-${blank.id}`}
                    className="ml-1 rounded bg-indigo-50 px-1 text-[10px] text-indigo-700"
                  >
                    {getKnowledgeTagLabel(blank.knowledgeTag)}
                  </span>
                  {blank.analysis.trim() !== '' ? (
                    <span
                      data-testid={`fill-print-analysis-${blank.id}`}
                      className="ml-1 text-slate-700"
                    >
                      解析：{blank.analysis}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
