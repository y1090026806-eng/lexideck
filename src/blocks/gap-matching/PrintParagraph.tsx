import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { ClickableText } from '../../shared/word-engine';
import { parseGapParagraph } from '../shared';
import { findGapByNumber } from './model';
import type { GapMatchingBlock, GapParagraphModel } from './types';

export interface PrintParagraphProps {
  block: GapMatchingBlock;
  paragraph: GapParagraphModel;
  visibleGapIds: ReadonlySet<string>;
}

/**
 * Print paragraph: English runs through ClickableText with the gap-filled
 * `plainText` as sentence source, while each visible gap is a compact
 * `(number)____` blank. Hidden gaps stay an unnumbered blank so no question
 * number appears without its answer in the answer key.
 */
export function PrintParagraph({
  block,
  paragraph,
  visibleGapIds,
}: PrintParagraphProps): ReactNode {
  const parsed = useMemo(() => parseGapParagraph(paragraph.en), [paragraph.en]);

  return (
    <p
      data-testid={`gap-print-paragraph-${paragraph.id}`}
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
              blockId={block.id}
            />
          );
        }
        const gap = findGapByNumber(block, part.gapNumber);
        if (gap !== undefined && visibleGapIds.has(gap.id)) {
          return (
            <span
              key={`gap-${part.offset}`}
              data-testid={`gap-print-blank-${gap.id}`}
              data-gap-number={gap.number}
              className="mx-0.5 inline-flex items-baseline gap-0.5 font-semibold"
            >
              <span className="text-[10px]">({gap.number})</span>
              <span>____</span>
            </span>
          );
        }
        return (
          <span
            key={`gap-${part.offset}`}
            data-testid={`gap-print-placeholder-${part.gapNumber}`}
            className="mx-0.5 text-slate-400"
          >
            ____
          </span>
        );
      })}
    </p>
  );
}
