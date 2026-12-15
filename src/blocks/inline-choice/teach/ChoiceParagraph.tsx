import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { ClickableText } from '../../../shared/word-engine/ClickableText';
import { DEFAULT_GAP_FILL, parseGapParagraph } from '../../shared';
import type { GapTokenPart } from '../../shared';
import { findOptionByLabel, formatChoiceOption } from '../model';
import type {
  ChoiceBlank,
  ChoiceParagraph as ChoiceParagraphModel,
  ChoiceResultState,
  ChoiceSelections,
} from '../types';

export interface ChoiceParagraphProps {
  blockId: string;
  paragraph: ChoiceParagraphModel;
  blanksByNumber: ReadonlyMap<string, ChoiceBlank>;
  visibleBlankIds: ReadonlySet<string>;
  selections: ChoiceSelections;
  activeId: string | null;
  showTranslation: boolean;
  resultFor: (blank: ChoiceBlank) => ChoiceResultState;
  onActivate: (blankId: string) => void;
  onSelect: (blankId: string, label: string) => void;
}

const BLANK_BASE =
  'mx-1 inline-flex flex-wrap items-baseline gap-1 rounded-md border px-1 py-0.5 align-baseline';

function resultBorder(resultState: ChoiceResultState): string {
  if (resultState === 'correct') return 'border-emerald-500 bg-emerald-50';
  if (resultState === 'wrong') return 'border-red-500 bg-red-50';
  return 'border-slate-300 bg-white';
}

/**
 * One passage paragraph with inline choice selects.
 *
 * `plainText` is rebuilt with the selected option's English text substituted
 * for each visible blank, then text slices are rendered as
 * `<ClickableText sentenceSource={plainText}>` with offsets taken from the
 * parsed parts — so word lookup context matches what is on screen and never
 * goes stale after a selection changes. A blank token whose blank is filtered
 * out (or has no matching blank) renders as a static numbered placeholder with
 * no select.
 */
export function ChoiceParagraph({
  blockId,
  paragraph,
  blanksByNumber,
  visibleBlankIds,
  selections,
  activeId,
  showTranslation,
  resultFor,
  onActivate,
  onSelect,
}: ChoiceParagraphProps): ReactNode {
  const parsed = useMemo(
    () =>
      parseGapParagraph(paragraph.en, {
        renderGap: (gapNumber) => {
          const blank = blanksByNumber.get(gapNumber);
          if (blank === undefined || !visibleBlankIds.has(blank.id)) {
            return DEFAULT_GAP_FILL;
          }
          const label = selections[blank.id];
          const option =
            label === undefined ? undefined : findOptionByLabel(blank, label);
          return option?.text ?? DEFAULT_GAP_FILL;
        },
      }),
    [paragraph.en, blanksByNumber, visibleBlankIds, selections],
  );

  const renderGapPart = (part: GapTokenPart): ReactNode => {
    const key = `gap-${part.offset}`;
    const blank = blanksByNumber.get(part.gapNumber);

    // Hidden blanks (and orphan tokens) are static: numbered placeholder, no
    // select, never a spotlight target.
    if (blank === undefined || !visibleBlankIds.has(blank.id)) {
      return (
        <span
          key={key}
          data-testid={`choice-placeholder-${part.gapNumber}`}
          data-placeholder="true"
          data-blank-number={part.gapNumber}
          data-blank-id={blank?.id}
          className="mx-1 inline-flex items-baseline gap-1 rounded border border-dashed border-slate-300 bg-slate-50 px-1 align-baseline text-slate-400"
        >
          <span
            data-testid={`choice-placeholder-number-${part.gapNumber}`}
            className="text-[11px] font-semibold"
          >
            {part.gapNumber}
          </span>
          <span aria-hidden="true">{DEFAULT_GAP_FILL}</span>
        </span>
      );
    }

    const resultState = resultFor(blank);
    const selected = selections[blank.id] ?? '';
    const isActive = activeId === blank.id;
    return (
      <span
        key={key}
        data-testid={`choice-blank-${blank.id}`}
        data-blank-id={blank.id}
        data-blank-number={blank.number}
        data-result={resultState}
        data-active={isActive ? 'true' : 'false'}
        aria-current={isActive ? 'true' : undefined}
        className={`${BLANK_BASE} ${resultBorder(resultState)} ${isActive ? 'ring-2 ring-amber-300' : ''}`}
        onClick={() => onActivate(blank.id)}
      >
        <span
          data-testid={`choice-number-${blank.id}`}
          className="rounded bg-slate-800 px-1 text-[11px] font-semibold text-white"
        >
          {blank.number}
        </span>
        <select
          data-testid={`choice-select-${blank.id}`}
          data-blank-id={blank.id}
          data-blank-number={blank.number}
          data-result={resultState}
          data-active={isActive ? 'true' : 'false'}
          aria-label={`第 ${blank.number} 题`}
          value={selected}
          className={`max-w-[16rem] rounded border bg-white px-1 py-0.5 text-[length:var(--lexi-question-fs,18px)] text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${resultBorder(resultState)} ${isActive ? 'ring-2 ring-amber-300' : ''}`}
          onClick={(event) => {
            // Stop the wrapper handler from firing a second jump; the select
            // itself reports the jump and keeps DOM focus.
            event.stopPropagation();
            onActivate(blank.id);
          }}
          onChange={(event) => onSelect(blank.id, event.target.value)}
        >
          <option value="">选择选项</option>
          {blank.options.map((option) => (
            <option key={option.label} value={option.label}>
              {formatChoiceOption(option)}
            </option>
          ))}
        </select>
      </span>
    );
  };

  return (
    <div
      data-testid={`choice-paragraph-${paragraph.id}`}
      data-paragraph-id={paragraph.id}
      className="text-[length:var(--lexi-passage-fs,20px)] leading-8 text-slate-800"
    >
      <p className="m-0">
        {parsed.parts.map((part) =>
          part.kind === 'text' ? (
            <ClickableText
              key={`text-${part.offset}`}
              text={part.text}
              sentenceSource={parsed.plainText}
              sentenceOffset={part.offset}
              blockId={blockId}
            />
          ) : (
            renderGapPart(part)
          ),
        )}
      </p>
      {showTranslation && paragraph.zh !== undefined && paragraph.zh !== '' ? (
        <p
          data-testid="paragraph-translation"
          data-paragraph-id={paragraph.id}
          lang="zh-CN"
          className="mt-1 text-[length:var(--lexi-passage-fs,20px)] leading-relaxed text-slate-500"
        >
          {paragraph.zh}
        </p>
      ) : null}
    </div>
  );
}
