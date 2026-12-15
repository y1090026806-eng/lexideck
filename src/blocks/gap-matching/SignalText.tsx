import type { ReactNode } from 'react';
import { ClickableText } from '../../shared/word-engine';
import { findSignalRanges, splitByRanges } from './signals';

export interface SignalTextProps {
  /** Slice of English to render; may contain complete words only. */
  text: string;
  /** Complete sentence context (or the standalone text) used for word lookup. */
  sentenceSource: string;
  /** Offset of `text` inside `sentenceSource`. */
  sentenceOffset?: number;
  signals: readonly string[];
  signalsOn: boolean;
  blockId?: string;
  className?: string;
}

const MARK_CLASS =
  'rounded-sm bg-amber-200/80 px-0.5 text-slate-900 underline decoration-amber-500 decoration-2 underline-offset-2';

/**
 * English text rendered through the shared word engine, with optional
 * cohesion-signal marks. Every slice — inside and outside a `<mark>` — is a
 * `<ClickableText>` carrying the complete sentence source plus its absolute
 * offset, so clicking "However" inside a mark and "students" outside it both
 * resolve the full sentence.
 */
export function SignalText({
  text,
  sentenceSource,
  sentenceOffset = 0,
  signals,
  signalsOn,
  blockId,
  className,
}: SignalTextProps): ReactNode {
  const ranges = signalsOn ? findSignalRanges(text, signals) : [];
  if (ranges.length === 0) {
    return (
      <ClickableText
        text={text}
        sentenceSource={sentenceSource}
        sentenceOffset={sentenceOffset}
        blockId={blockId}
        className={className}
      />
    );
  }
  const segments = splitByRanges(text, ranges);
  return (
    <span data-testid="signal-text" className={className}>
      {segments.map((segment) =>
        segment.kind === 'signal' ? (
          <mark
            key={`signal-${segment.offset}`}
            data-testid="cohesion-signal"
            className={MARK_CLASS}
          >
            <ClickableText
              text={segment.text}
              sentenceSource={sentenceSource}
              sentenceOffset={sentenceOffset + segment.offset}
              blockId={blockId}
            />
          </mark>
        ) : (
          <ClickableText
            key={`plain-${segment.offset}`}
            text={segment.text}
            sentenceSource={sentenceSource}
            sentenceOffset={sentenceOffset + segment.offset}
            blockId={blockId}
          />
        ),
      )}
    </span>
  );
}
