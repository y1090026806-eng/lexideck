import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { ClickableText } from '../../../shared/word-engine';
import { parseGapParagraph } from '../../shared/gap-tokens';
import type { InlineFillBlank, InlineFillParagraph } from '../display';
import { FillBlankToken, StaticFillPlaceholder } from './FillBlankToken';
import type { FillBlankResult } from './FillBlankToken';

export interface FillParagraphProps {
  paragraph: InlineFillParagraph;
  blockId: string;
  visibleIds: ReadonlySet<string>;
  blankByNumber: ReadonlyMap<string, InlineFillBlank>;
  answers: Readonly<Record<string, string>>;
  /** `null` until grading is requested; otherwise per-blank correctness. */
  results: Readonly<Record<string, boolean>> | null;
  activeId: string | null;
  showTranslation: boolean;
  onAnswerChange: (blankId: string, value: string) => void;
  onActivate: (blankId: string) => void;
}

/**
 * One inline-fill paragraph: plain runs go through `<ClickableText>` with the
 * full `plainText` sentence source so a word click on either side of a gap
 * still reports the complete sentence; gaps become inputs (visible blanks) or
 * static numbered placeholders (hidden/orphan gaps).
 *
 * `plainText` is computed with the parser's default `____` replacement, so
 * text offsets stay stable regardless of the student's current answers.
 */
export function FillParagraph({
  paragraph,
  blockId,
  visibleIds,
  blankByNumber,
  answers,
  results,
  activeId,
  showTranslation,
  onAnswerChange,
  onActivate,
}: FillParagraphProps): ReactNode {
  const parsed = useMemo(() => parseGapParagraph(paragraph.en), [paragraph.en]);

  return (
    <div data-testid={`fill-paragraph-block-${paragraph.id}`}>
      <p
        data-testid={`fill-paragraph-${paragraph.id}`}
        data-paragraph-id={paragraph.id}
        className="text-[length:var(--lexi-passage-fs,20px)] leading-8 text-slate-800"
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
          if (blank === undefined) {
            return <StaticFillPlaceholder key={`gap-${part.offset}`} number={part.gapNumber} />;
          }
          if (!visibleIds.has(blank.id)) {
            return (
              <StaticFillPlaceholder
                key={`gap-${part.offset}`}
                number={blank.number}
                blankId={blank.id}
              />
            );
          }
          const result: FillBlankResult =
            results === null ? undefined : results[blank.id] === true ? 'correct' : 'wrong';
          return (
            <FillBlankToken
              key={`gap-${part.offset}`}
              blank={blank}
              value={answers[blank.id] ?? ''}
              result={result}
              active={activeId === blank.id}
              onChange={(value) => onAnswerChange(blank.id, value)}
              onActivate={() => onActivate(blank.id)}
            />
          );
        })}
      </p>
      {showTranslation && paragraph.zh ? (
        <p
          data-testid={`fill-translation-${paragraph.id}`}
          data-paragraph-id={paragraph.id}
          lang="zh-CN"
          className="mt-0.5 text-[length:var(--lexi-passage-fs,20px)] leading-relaxed text-slate-500"
        >
          {paragraph.zh}
        </p>
      ) : null}
    </div>
  );
}
