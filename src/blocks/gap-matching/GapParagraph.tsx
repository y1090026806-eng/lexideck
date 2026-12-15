import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { parseGapParagraph } from '../shared';
import type { GapTokenPart } from '../shared';
import { findGapByNumber, findOptionByLabel, resolveGapFillText } from './model';
import { SignalText } from './SignalText';
import type {
  GapMatchingBlock,
  GapParagraphModel,
  GapResults,
  GapSelections,
} from './types';

export interface GapParagraphProps {
  block: GapMatchingBlock;
  paragraph: GapParagraphModel;
  visibleGapIds: ReadonlySet<string>;
  selections: GapSelections;
  results: GapResults;
  signals: readonly string[];
  signalsOn: boolean;
  showTranslation: boolean;
  onSelect: (gapId: string, label: string) => void;
  onSpotlightJump: (questionId: string) => void;
}

const BLANK_BASE =
  'mx-1 inline-flex flex-wrap items-baseline gap-1 rounded-md border px-1 py-0.5 align-baseline';

/**
 * One passage paragraph with inline gap controls.
 *
 * `plainText` is rebuilt with the selected option text substituted for each
 * visible gap, then text slices and the inline preview are rendered as
 * `<ClickableText sentenceSource={plainText}>` with offsets taken from the
 * parsed parts — so lookup context always matches what is on screen, and never
 * goes stale after a selection changes.
 */
export function GapParagraph({
  block,
  paragraph,
  visibleGapIds,
  selections,
  results,
  signals,
  signalsOn,
  showTranslation,
  onSelect,
  onSpotlightJump,
}: GapParagraphProps): ReactNode {
  const parsed = useMemo(
    () =>
      parseGapParagraph(paragraph.en, {
        renderGap: (gapNumber) =>
          resolveGapFillText(block, gapNumber, selections, visibleGapIds),
      }),
    [block, paragraph.en, selections, visibleGapIds],
  );

  const renderGapPart = (part: GapTokenPart): ReactNode => {
    const key = `gap-${part.offset}`;
    const gap = findGapByNumber(block, part.gapNumber);

    // Hidden gaps (and orphan placeholders) are static: no select, no preview.
    if (gap === undefined || !visibleGapIds.has(gap.id)) {
      return (
        <span
          key={key}
          data-testid={`gap-placeholder-${part.gapNumber}`}
          data-gap-number={part.gapNumber}
          data-gap-id={gap?.id}
          className="mx-1 inline-flex items-baseline gap-1 rounded border border-dashed border-slate-300 bg-slate-50 px-1 align-baseline text-slate-400"
        >
          <span className="text-[11px] font-semibold">{part.gapNumber}</span>
          <span aria-hidden="true">____</span>
        </span>
      );
    }

    const selectedLabel = selections[gap.id];
    const selectedOption =
      selectedLabel === undefined ? undefined : findOptionByLabel(block, selectedLabel);
    const result = results[gap.id];
    const resultAttr = result === undefined ? 'ungraded' : result ? 'correct' : 'wrong';
    const stateClass =
      result === undefined
        ? 'border-slate-300 bg-white'
        : result
          ? 'border-emerald-500 bg-emerald-50'
          : 'border-red-500 bg-red-50';

    return (
      <span
        key={key}
        data-testid={`gap-blank-${gap.id}`}
        data-gap-number={gap.number}
        data-result={resultAttr}
        className={`${BLANK_BASE} ${stateClass}`}
        onClick={() => onSpotlightJump(gap.id)}
      >
        <span
          data-testid={`gap-number-${gap.id}`}
          className="rounded bg-slate-800 px-1 text-[11px] font-semibold text-white"
        >
          {gap.number}
        </span>
        <select
          data-testid={`gap-select-${gap.id}`}
          aria-label={`第 ${gap.number} 题`}
          value={selectedOption?.label ?? ''}
          className="max-w-[13rem] rounded border border-slate-300 bg-white px-1 py-0.5 text-[length:var(--lexi-question-fs,18px)] text-slate-800"
          onClick={(event) => {
            event.stopPropagation();
            onSpotlightJump(gap.id);
          }}
          onChange={(event) => {
            onSelect(gap.id, event.target.value);
            onSpotlightJump(gap.id);
          }}
        >
          <option value="">选择选项</option>
          {block.options.map((option) => (
            <option key={option.label} value={option.label}>
              {option.label}. {option.text}
            </option>
          ))}
        </select>
        {selectedOption !== undefined ? (
          <span
            data-testid={`gap-preview-${gap.id}`}
            className="inline-flex items-baseline rounded bg-sky-50 px-1 text-[length:var(--lexi-question-fs,18px)] text-slate-800"
            onClick={(event) => event.stopPropagation()}
          >
            <SignalText
              text={selectedOption.text}
              sentenceSource={parsed.plainText}
              sentenceOffset={part.offset}
              signals={signals}
              signalsOn={signalsOn}
              blockId={block.id}
            />
          </span>
        ) : null}
      </span>
    );
  };

  return (
    <div
      data-testid={`gap-paragraph-${paragraph.id}`}
      data-paragraph-id={paragraph.id}
      className="text-[length:var(--lexi-passage-fs,20px)] leading-7 text-slate-800"
    >
      <p className="m-0">
        {parsed.parts.map((part) =>
          part.kind === 'text' ? (
            <SignalText
              key={`text-${part.offset}`}
              text={part.text}
              sentenceSource={parsed.plainText}
              sentenceOffset={part.offset}
              signals={signals}
              signalsOn={signalsOn}
              blockId={block.id}
            />
          ) : (
            renderGapPart(part)
          ),
        )}
      </p>
      {showTranslation && paragraph.zh ? (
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
