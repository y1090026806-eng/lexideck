import type { ReactNode } from 'react';
import { SignalText } from './SignalText';
import type { GapMatchingBlock } from './types';

export interface OptionsPanelProps {
  block: GapMatchingBlock;
  signals: readonly string[];
  signalsOn: boolean;
  showTranslation: boolean;
}

/**
 * A–G option bank. The inline selects cannot contain `<mark>` elements, so
 * option text is rendered here as real English text through `SignalText`,
 * where the 衔接信号显影 toggle can highlight occurrences in option text.
 */
export function OptionsPanel({
  block,
  signals,
  signalsOn,
  showTranslation,
}: OptionsPanelProps): ReactNode {
  if (block.options.length === 0) return null;
  return (
    <section
      data-testid="gap-options"
      aria-label="选项"
      className="rounded-lg border border-slate-200 bg-slate-50/70 p-3"
    >
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">选项</h3>
      <ol className="m-0 grid list-none gap-1.5 p-0 sm:grid-cols-2">
        {block.options.map((option) => (
          <li
            key={option.label}
            data-testid={`gap-option-${option.label}`}
            className="flex items-baseline gap-2 rounded bg-white px-2 py-1 text-[length:var(--lexi-question-fs,18px)] leading-6 text-slate-700 shadow-sm"
          >
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[11px] font-semibold text-white">
              {option.label}
            </span>
            <span className="min-w-0 flex-1">
              <SignalText
                text={option.text}
                sentenceSource={option.text}
                sentenceOffset={0}
                signals={signals}
                signalsOn={signalsOn}
                blockId={block.id}
              />
              {showTranslation && option.zh ? (
                <span
                  lang="zh-CN"
                  className="block text-[length:var(--lexi-question-fs,18px)] leading-snug text-slate-500"
                >
                  {option.zh}
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
