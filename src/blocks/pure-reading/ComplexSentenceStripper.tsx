import { useState } from 'react';
import type { ReactNode } from 'react';
import type { BlockOfType } from '../../core/registry';
import { ClickableText } from '../../shared/word-engine';

export type ComplexSentence = BlockOfType<'pure_reading'>['complexSentences'][number];

export interface ComplexSentenceStripperProps {
  sentences: readonly ComplexSentence[];
  blockId: string;
  activeSentenceId?: string | null;
}

/**
 * Long-sentence "shell stripper": one click hides the full sentence and shows
 * the core clause highlighted with modifiers as compact role-labelled pills.
 * Clicking again restores the original sentence.
 */
export function ComplexSentenceStripper({
  sentences,
  blockId,
  activeSentenceId = null,
}: ComplexSentenceStripperProps): ReactNode {
  const [strippedIds, setStrippedIds] = useState<ReadonlySet<string>>(() => new Set());

  if (sentences.length === 0) return null;

  const toggle = (id: string): void => {
    setStrippedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  return (
    <section data-testid="complex-sentence-stripper" className="space-y-3">
      <h2 className="text-base font-semibold text-slate-800">长难句「一键剥壳」</h2>
      {sentences.map((sentence, index) => {
        const stripped = strippedIds.has(sentence.id);
        const active = activeSentenceId === sentence.id;
        return (
          <article
            key={sentence.id}
            data-testid={`complex-sentence-${sentence.id}`}
            data-stripped={stripped ? 'true' : 'false'}
            data-active={active ? 'true' : 'false'}
            className={[
              'rounded-lg border bg-white p-3 transition-colors',
              active ? 'border-sky-400 ring-2 ring-sky-200' : 'border-slate-200',
            ].join(' ')}
          >
            <header className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500">
                长难句 {index + 1}
              </span>
              <button
                type="button"
                data-testid={`sentence-strip-toggle-${sentence.id}`}
                aria-pressed={stripped}
                onClick={() => toggle(sentence.id)}
                className={[
                  'rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400',
                  stripped
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    : 'border-sky-500 bg-sky-600 text-white hover:bg-sky-700',
                ].join(' ')}
              >
                {stripped ? '还原全句' : '一键剥壳（只看主干）'}
              </button>
            </header>

            {stripped ? (
              <div data-testid={`sentence-shell-${sentence.id}`} className="space-y-2">
                <div
                  data-testid="sentence-core"
                  className="rounded-md bg-emerald-100 px-2 py-1 text-[length:var(--lexi-passage-fs,20px)] font-semibold leading-8 text-emerald-950"
                >
                  <ClickableText text={sentence.coreClause} blockId={blockId} />
                </div>
                {sentence.modifiers.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {sentence.modifiers.map((modifier, modifierIndex) => (
                      <span
                        key={`${modifier.role}-${modifierIndex}`}
                        data-testid="sentence-modifier"
                        data-role={modifier.role}
                        className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-sm text-slate-500"
                      >
                        <span className="rounded bg-slate-200 px-1 text-xs font-medium text-slate-600">
                          [{modifier.role}]
                        </span>
                        <ClickableText
                          text={modifier.text}
                          blockId={blockId}
                          className="opacity-70"
                        />
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : (
              <div
                data-testid={`sentence-full-${sentence.id}`}
                className="text-[length:var(--lexi-passage-fs,20px)] leading-8 text-slate-900"
              >
                <ClickableText text={sentence.sentence} blockId={blockId} />
              </div>
            )}

            {sentence.note ? (
              <p data-testid="sentence-note" className="mt-2 text-sm text-slate-600">
                语法注释：{sentence.note}
              </p>
            ) : null}
            <p data-testid="sentence-zh" lang="zh-CN" className="mt-1 text-sm text-slate-500">
              {sentence.zh}
            </p>
          </article>
        );
      })}
    </section>
  );
}

export default ComplexSentenceStripper;
