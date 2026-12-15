import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { ClickableText } from '../../../shared/word-engine';
import { parseGapParagraph } from '../../shared/gap-tokens';
import { formatHint } from '../display';
import type { InlineFillBlank, InlineFillParagraph } from '../display';

export interface PrintParagraphProps {
  paragraph: InlineFillParagraph;
  blockId: string;
  visibleIds: ReadonlySet<string>;
  blankByNumber: ReadonlyMap<string, InlineFillBlank>;
}

/**
 * A4 handout paragraph: visible blanks print as `36. ______ (be)`; hidden or
 * orphan gaps degrade to a plain underline so the sentence still reads without
 * leaking questions excluded by `onlyDifficult`. English still goes through
 * `<ClickableText>` for on-screen preview of the print view.
 */
export function PrintParagraph({
  paragraph,
  blockId,
  visibleIds,
  blankByNumber,
}: PrintParagraphProps): ReactNode {
  const parsed = useMemo(() => parseGapParagraph(paragraph.en), [paragraph.en]);

  return (
    <p
      data-testid={`fill-print-paragraph-${paragraph.id}`}
      data-paragraph-id={paragraph.id}
      className="text-[13px] leading-7 text-slate-900 print:text-xs print:leading-5"
    >
      {parsed.parts.map((part) => {
        if (part.kind === 'text') {
          return (
            <ClickableText
              key={`text-${part.offset}`}
              text={part.text}
              sentenceSource={parsed.plainText}
              sentenceOffset={part.offset}
              blockId={blockId}
            />
          );
        }
        const blank = blankByNumber.get(part.gapNumber);
        if (blank === undefined || !visibleIds.has(blank.id)) {
          return (
            <span
              key={`gap-${part.offset}`}
              data-testid={`fill-print-placeholder-${part.gapNumber}`}
              data-static="true"
              className="mx-0.5 tracking-widest text-slate-400"
            >
              ____
            </span>
          );
        }
        const hint = formatHint(blank.hint);
        return (
          <span
            key={`gap-${part.offset}`}
            data-testid={`fill-print-blank-${blank.id}`}
            data-blank-id={blank.id}
            className="mx-0.5 inline-flex items-baseline gap-1 align-baseline"
          >
            <span data-testid={`fill-print-number-${blank.id}`} className="font-semibold">
              {blank.number}.
            </span>
            <span aria-hidden="true" className="tracking-widest text-slate-500">
              ______
            </span>
            {hint !== null ? (
              <span data-testid={`fill-print-hint-${blank.id}`} className="text-[11px] text-slate-500">
                {hint}
              </span>
            ) : null}
          </span>
        );
      })}
    </p>
  );
}
