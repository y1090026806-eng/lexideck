import { useMemo } from 'react';
import type { ReactNode } from 'react';
import type { BlockPrintProps } from '../../../core/registry/block-plugin';
import { ClickableText } from '../../../shared/word-engine/ClickableText';
import { getKnowledgeTagLabel } from '../../shared';
import {
  EMPTY_PRINT_COPY,
  findOptionByLabel,
  getVisibleBlanks,
  indexBlanksByNumber,
} from '../model';
import type { ChoiceBlank } from '../types';
import { PrintParagraph } from './PrintParagraph';

/**
 * Compact A4 handout: title, passage with numbered blanks and one A–D option
 * row per visible blank. Answers, option glosses and clues are printed only
 * when `includeAnswers` is true. English stays clickable in print/PDF.
 */
export function InlineChoicePrintView({
  block,
  onlyDifficult,
  questionResults,
  includeAnswers,
}: BlockPrintProps<'inline_choice'>): ReactNode {
  const visibleBlanks = useMemo(
    () => getVisibleBlanks(block, onlyDifficult, questionResults),
    [block, onlyDifficult, questionResults],
  );
  const visibleBlankIds = useMemo(
    () => new Set(visibleBlanks.map((blank) => blank.id)),
    [visibleBlanks],
  );
  const blanksByNumber = useMemo(() => indexBlanksByNumber(block), [block]);
  const hasVisible = visibleBlanks.length > 0;

  return (
    <article
      data-testid="choice-print"
      data-a4="true"
      data-include-answers={includeAnswers ? 'true' : 'false'}
      className="mx-auto w-full max-w-[210mm] space-y-2.5 bg-white p-4 text-[11px] leading-5 text-slate-900 print:max-w-none print:p-0"
    >
      <header className="space-y-0.5 border-b border-slate-300 pb-1">
        <h2 data-testid="choice-print-title" className="m-0 text-sm font-bold text-slate-900">
          {block.title}
        </h2>
        {block.subtitle ? (
          <p className="m-0 text-[10px] text-slate-600">{block.subtitle}</p>
        ) : null}
      </header>

      {!hasVisible ? (
        <div
          data-testid="choice-empty"
          role="status"
          className="rounded border border-dashed border-slate-300 px-2 py-3 text-slate-600"
        >
          {EMPTY_PRINT_COPY}
        </div>
      ) : null}

      <section data-testid="choice-print-passage" className="space-y-2">
        {block.paragraphs.map((paragraph) => (
          <PrintParagraph
            key={paragraph.id}
            blockId={block.id}
            paragraph={paragraph}
            blanksByNumber={blanksByNumber}
            visibleBlankIds={visibleBlankIds}
          />
        ))}
      </section>

      {hasVisible ? (
        <section
          data-testid="choice-print-options"
          className="rounded border border-slate-300 p-2 print:break-inside-avoid"
        >
          <h3 className="mb-1 text-[11px] font-semibold">选项</h3>
          <div className="space-y-1">
            {visibleBlanks.map((blank) => (
              <div
                key={blank.id}
                data-testid={`choice-print-options-${blank.id}`}
                data-blank-id={blank.id}
                data-blank-number={blank.number}
                className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5"
              >
                <span className="font-semibold">({blank.number})</span>
                {blank.options.map((option) => (
                  <span
                    key={option.label}
                    data-testid={`choice-print-option-${blank.id}-${option.label}`}
                    data-blank-id={blank.id}
                    data-option-label={option.label}
                    className="inline-flex items-baseline gap-1"
                  >
                    <span className="font-semibold">{option.label}.</span>
                    <ClickableText
                      text={option.text}
                      sentenceSource={option.text}
                      blockId={block.id}
                    />
                    {includeAnswers && option.zh !== undefined && option.zh !== '' ? (
                      <span className="text-slate-500">（{option.zh}）</span>
                    ) : null}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {hasVisible && includeAnswers ? (
        <section
          data-testid="choice-print-answers"
          className="space-y-1.5 rounded border border-slate-300 p-2 print:break-inside-avoid"
        >
          <h3 className="mb-1 text-[11px] font-semibold">答案与线索</h3>
          {visibleBlanks.map((blank) => (
            <PrintAnswerItem key={blank.id} blockId={block.id} blank={blank} />
          ))}
        </section>
      ) : null}
    </article>
  );
}

interface PrintAnswerItemProps {
  blockId: string;
  blank: ChoiceBlank;
}

function PrintAnswerItem({ blockId, blank }: PrintAnswerItemProps): ReactNode {
  const answerOption = findOptionByLabel(blank, blank.answer);
  return (
    <div
      data-testid={`choice-print-answer-${blank.id}`}
      data-blank-id={blank.id}
      data-blank-number={blank.number}
      className="border-b border-dashed border-slate-200 pb-1 last:border-b-0 last:pb-0"
    >
      <p className="m-0">
        <span className="font-semibold">第 {blank.number} 题</span>
        <span className="mx-1">答案：{blank.answer}</span>
        {answerOption !== undefined ? (
          <ClickableText
            text={answerOption.text}
            sentenceSource={answerOption.text}
            blockId={blockId}
          />
        ) : null}
        {answerOption?.zh !== undefined && answerOption.zh !== '' ? (
          <span className="ml-1">（{answerOption.zh}）</span>
        ) : null}
        <span className="ml-1 text-[10px] text-slate-500">
          考点：{getKnowledgeTagLabel(blank.knowledgeTag)}
        </span>
      </p>
      <p
        data-testid={`choice-print-clue-${blank.id}`}
        className="m-0 text-[10px] leading-4 text-slate-700"
      >
        <span className="font-semibold">线索：</span>
        {blank.clue.trim() !== '' ? (
          <ClickableText text={blank.clue} blockId={blockId} />
        ) : (
          <span className="text-slate-400">—</span>
        )}
      </p>
    </div>
  );
}
