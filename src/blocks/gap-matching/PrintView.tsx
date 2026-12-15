import { useMemo } from 'react';
import type { ReactNode } from 'react';
import type { BlockPrintProps } from '../../core/registry/block-plugin';
import { ClickableText } from '../../shared/word-engine';
import { getKnowledgeTagLabel, isQuestionVisible } from '../shared';
import { findOptionByLabel } from './model';
import { PrintParagraph } from './PrintParagraph';
import type { GapMatchingBlock } from './types';

/**
 * Compact A4 handout: title, passage with numbered blanks, option bank and —
 * only when `includeAnswers` is true — an answer key with option text, signals
 * and analysis for the visible gaps. English stays clickable in print/PDF.
 */
export function GapMatchingPrintView({
  block,
  onlyDifficult,
  questionResults,
  includeAnswers,
}: BlockPrintProps<'gap_matching'>): ReactNode {
  const visibleGaps = useMemo(
    () => block.gaps.filter((gap) => isQuestionVisible(gap.id, onlyDifficult, questionResults)),
    [block.gaps, onlyDifficult, questionResults],
  );
  const visibleGapIds = useMemo(
    () => new Set(visibleGaps.map((gap) => gap.id)),
    [visibleGaps],
  );
  const hasVisible = visibleGaps.length > 0;

  return (
    <article
      data-testid="gap-print"
      data-a4="true"
      className="mx-auto w-full max-w-[210mm] space-y-2.5 bg-white p-4 text-[11px] leading-5 text-slate-900 print:max-w-none print:p-0"
    >
      <header className="space-y-0.5 border-b border-slate-300 pb-1">
        <h2 data-testid="gap-print-title" className="m-0 text-sm font-bold text-slate-900">
          {block.title}
        </h2>
        {block.subtitle ? (
          <p className="m-0 text-[10px] text-slate-600">{block.subtitle}</p>
        ) : null}
      </header>

      {!hasVisible ? (
        <div
          data-testid="gap-empty"
          role="status"
          className="rounded border border-dashed border-slate-300 px-2 py-3 text-slate-600"
        >
          当前筛选下没有可打印的题目。
        </div>
      ) : null}

      <section data-testid="gap-print-passage" className="space-y-2">
        {block.paragraphs.map((paragraph) => (
          <PrintParagraph
            key={paragraph.id}
            block={block}
            paragraph={paragraph}
            visibleGapIds={visibleGapIds}
          />
        ))}
      </section>

      {hasVisible ? (
        <section
          data-testid="gap-print-options"
          className="rounded border border-slate-300 p-2 print:break-inside-avoid"
        >
          <h3 className="mb-1 text-[11px] font-semibold">选项</h3>
          <ol className="m-0 grid list-none gap-x-4 gap-y-0.5 p-0 sm:grid-cols-2">
            {block.options.map((option) => (
              <li
                key={option.label}
                data-testid={`gap-print-option-${option.label}`}
                className="flex items-baseline gap-1"
              >
                <span className="font-semibold">{option.label}.</span>
                <ClickableText
                  text={option.text}
                  sentenceSource={option.text}
                  blockId={block.id}
                />
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {hasVisible && includeAnswers ? (
        <section
          data-testid="gap-print-answers"
          className="space-y-1.5 rounded border border-slate-300 p-2 print:break-inside-avoid"
        >
          <h3 className="mb-1 text-[11px] font-semibold">答案与解析</h3>
          {visibleGaps.map((gap) => (
            <PrintAnswerItem key={gap.id} block={block} gap={gap} />
          ))}
        </section>
      ) : null}
    </article>
  );
}

interface PrintAnswerItemProps {
  block: GapMatchingBlock;
  gap: GapMatchingBlock['gaps'][number];
}

function PrintAnswerItem({ block, gap }: PrintAnswerItemProps): ReactNode {
  const answerOption = findOptionByLabel(block, gap.answer);
  return (
    <div
      data-testid={`gap-print-answer-${gap.id}`}
      className="border-b border-dashed border-slate-200 pb-1 last:border-b-0 last:pb-0"
    >
      <p className="m-0">
        <span className="font-semibold">第 {gap.number} 题</span>
        <span className="mx-1">答案：{gap.answer}</span>
        {answerOption !== undefined ? (
          <ClickableText
            text={answerOption.text}
            sentenceSource={answerOption.text}
            blockId={block.id}
          />
        ) : null}
        <span className="ml-1 text-[10px] text-slate-500">
          考点：{getKnowledgeTagLabel(gap.knowledgeTag)}
        </span>
      </p>
      {gap.cohesionSignals.length > 0 ? (
        <p className="m-0 text-[10px] text-slate-700">
          <span className="font-semibold">衔接信号：</span>
          {gap.cohesionSignals.map((signal) => (
            <span key={signal} className="mr-1 inline-block">
              <ClickableText text={signal} sentenceSource={signal} blockId={block.id} />
            </span>
          ))}
        </p>
      ) : null}
      {gap.analysis.trim().length > 0 ? (
        <p className="m-0 text-[10px] leading-4 text-slate-700">
          <span className="font-semibold">解析：</span>
          <ClickableText text={gap.analysis} blockId={block.id} />
        </p>
      ) : null}
    </div>
  );
}
