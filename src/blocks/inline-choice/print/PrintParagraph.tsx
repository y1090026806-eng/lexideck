import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { ClickableText } from '../../../shared/word-engine/ClickableText';
import { parseGapParagraph } from '../../shared';
import type {
  ChoiceBlank,
  ChoiceParagraph as ChoiceParagraphModel,
} from '../types';

export interface PrintParagraphProps {
  blockId: string;
  paragraph: ChoiceParagraphModel;
  blanksByNumber: ReadonlyMap<string, ChoiceBlank>;
  visibleBlankIds: ReadonlySet<string>;
}

/**
 * Print paragraph: English runs through ClickableText with the gap-filled
 * `plainText` as sentence source, while each visible blank is a compact
 * `(number) ____` placeholder. Hidden blanks (and orphan tokens) stay an
 * unnumbered `____` so no question number appears without its answer key entry.
 */
export function PrintParagraph({
  blockId,
  paragraph,
  blanksByNumber,
  visibleBlankIds,
}: PrintParagraphProps): ReactNode {
  // Every blank token becomes an unnumbered `____` in the sentence source; the
  // printed blank itself carries the number.
  const parsed = useMemo(() => parseGapParagraph(paragraph.en), [paragraph.en]);

  return (
    <p
      data-testid={`choice-print-paragraph-${paragraph.id}`}
      data-paragraph-id={paragraph.id}
      className="m-0 text-[11px] leading-5 text-slate-900"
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
        const blank = blanksByNumber.get(part.gapNumber);
        if (blank !== undefined && visibleBlankIds.has(blank.id)) {
          return (
            <span
              key={`gap-${part.offset}`}
              data-testid={`choice-print-blank-${blank.id}`}
              data-blank-id={blank.id}
              data-blank-number={blank.number}
              className="mx-0.5 inline-flex items-baseline gap-0.5 font-semibold"
            >
              <span
                data-testid={`choice-print-blank-number-${blank.id}`}
                className="text-[10px]"
              >
                ({blank.number})
              </span>
              <span>____</span>
            </span>
          );
        }
        return (
          <span
            key={`gap-${part.offset}`}
            data-testid={`choice-print-placeholder-${part.gapNumber}`}
            data-blank-number={part.gapNumber}
            className="mx-0.5 text-slate-400"
          >
            ____
          </span>
        );
      })}
    </p>
  );
}
