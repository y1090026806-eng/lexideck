import { useState } from 'react';
import type { ReactNode } from 'react';
import type { BlockEditProps, BlockPrintProps, BlockTeachProps } from '../../core/registry';
import { ClickableText } from '../../shared/word-engine';
import { CorpusRecallPanel } from './CorpusRecallPanel';

type WritingLabBlock = BlockTeachProps<'writing_lab'>['block'];
type Genre = WritingLabBlock['genre'];
type SampleMode = 'basic' | 'advanced' | 'compare';

export const GENRE_LABELS: Record<Genre, string> = {
  applied: '应用文',
  continuation: '读后续写',
  micro: '微写作',
};

const INPUT_CLASS =
  'w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400';

function sampleBox(
  kind: 'basic' | 'advanced',
  label: string,
  text: string | undefined,
  blockId: string,
): ReactNode {
  return (
    <div
      data-testid={`writing-sample-${kind}`}
      className="rounded-lg border border-slate-200 bg-white p-3"
    >
      <h3 className="mb-1 text-xs font-semibold text-slate-500">{label}</h3>
      {text !== undefined && text.trim() !== '' ? (
        <ClickableText
          text={text}
          blockId={blockId}
          className="text-[length:var(--lexi-passage-fs,20px)] leading-8 text-slate-900"
        />
      ) : (
        <p className="text-sm text-slate-400">暂无{label}</p>
      )}
    </div>
  );
}

export function WritingLabTeachView({
  block,
  spotlight,
}: BlockTeachProps<'writing_lab'>): ReactNode {
  const [sampleMode, setSampleMode] = useState<SampleMode>('compare');
  const hasSamples =
    (block.sampleBasic !== undefined && block.sampleBasic.trim() !== '') ||
    (block.sampleAdvanced !== undefined && block.sampleAdvanced.trim() !== '');

  return (
    <div data-testid="writing-lab-teach" className="mx-auto max-w-4xl space-y-4">
      <header className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-semibold text-slate-900">{block.title}</h1>
          <span
            data-testid="writing-genre"
            className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-700"
          >
            {GENRE_LABELS[block.genre]}
          </span>
        </div>
        {block.subtitle ? <p className="text-sm text-slate-500">{block.subtitle}</p> : null}
      </header>

      <section
        data-testid="writing-prompt"
        className="rounded-lg border border-slate-200 bg-white p-3"
      >
        <h2 className="mb-1 text-xs font-semibold text-slate-500">题干要求</h2>
        <ClickableText
          text={block.promptText}
          blockId={block.id}
          className="text-[length:var(--lexi-question-fs,18px)] leading-relaxed text-slate-900"
        />
      </section>

      {block.scaffoldingSteps.length > 0 ? (
        <section data-testid="writing-scaffolding" className="space-y-1.5">
          <h2 className="text-sm font-semibold text-slate-700">审题写作支架</h2>
          <ol className="space-y-1.5">
            {block.scaffoldingSteps.map((step, index) => {
              const active = spotlight.activeQuestionId === `${block.id}-step-${index}`;
              return (
                <li
                  key={`${step.title}-${index}`}
                  data-testid={`writing-step-${index}`}
                  data-active={active ? 'true' : 'false'}
                  className={[
                    'rounded-md border bg-white p-2',
                    active ? 'border-indigo-400 ring-2 ring-indigo-200' : 'border-slate-200',
                  ].join(' ')}
                >
                  <div className="text-sm font-semibold text-indigo-800">
                    {index + 1}. {step.title}
                  </div>
                  <div className="text-sm text-slate-600">
                    <ClickableText text={step.detail} blockId={block.id} />
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}

      {hasSamples ? (
        <section data-testid="writing-samples" className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="mr-2 text-sm font-semibold text-slate-700">双档范文对照</h2>
            {(
              [
                ['basic', '基础保分版'],
                ['advanced', '升格高分版'],
                ['compare', '并排对比'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                data-testid={`writing-sample-mode-${mode}`}
                aria-pressed={sampleMode === mode}
                onClick={() => setSampleMode(mode)}
                className={[
                  'rounded-md border px-2 py-0.5 text-xs font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400',
                  sampleMode === mode
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50',
                ].join(' ')}
              >
                {label}
              </button>
            ))}
          </div>
          <div
            className={
              sampleMode === 'compare' ? 'grid gap-3 md:grid-cols-2' : 'grid gap-3'
            }
          >
            {sampleMode !== 'advanced'
              ? sampleBox('basic', '基础保分版', block.sampleBasic, block.id)
              : null}
            {sampleMode !== 'basic'
              ? sampleBox('advanced', '升格高分版', block.sampleAdvanced, block.id)
              : null}
          </div>
        </section>
      ) : null}

      <CorpusRecallPanel themeTags={block.themeTags} blockId={block.id} />
    </div>
  );
}

export function WritingLabQuickEditView({
  block,
  onChange,
}: BlockEditProps<'writing_lab'>): ReactNode {
  const updateStep = (index: number, patch: { title?: string; detail?: string }): void => {
    onChange({
      ...block,
      scaffoldingSteps: block.scaffoldingSteps.map((step, current) =>
        current === index ? { ...step, ...patch } : step,
      ),
    });
  };

  return (
    <div data-testid="writing-lab-quick-edit" className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <label className="block flex-1 space-y-1">
          <span className="text-xs font-medium text-slate-600">标题</span>
          <input
            type="text"
            data-testid="writing-title-input"
            value={block.title}
            onChange={(event) => onChange({ ...block, title: event.target.value })}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block w-32 space-y-1">
          <span className="text-xs font-medium text-slate-600">文体</span>
          <select
            data-testid="writing-genre-select"
            value={block.genre}
            onChange={(event) => {
              onChange({ ...block, genre: event.target.value as Genre });
            }}
            className={INPUT_CLASS}
          >
            {(Object.keys(GENRE_LABELS) as Genre[]).map((genre) => (
              <option key={genre} value={genre}>
                {GENRE_LABELS[genre]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="block space-y-1">
        <span className="text-xs font-medium text-slate-600">题干要求</span>
        <textarea
          data-testid="writing-prompt-input"
          value={block.promptText}
          rows={3}
          onChange={(event) => onChange({ ...block, promptText: event.target.value })}
          className={INPUT_CLASS}
        />
      </label>

      <section className="space-y-1">
        <h3 className="text-sm font-semibold text-slate-700">审题写作支架</h3>
        {block.scaffoldingSteps.map((step, index) => (
          <div key={`step-${index}`} className="space-y-1 rounded border border-slate-200 p-2">
            <input
              type="text"
              aria-label={`支架 ${index + 1} 标题`}
              value={step.title}
              onChange={(event) => {
                updateStep(index, { title: event.target.value });
              }}
              className={INPUT_CLASS}
            />
            <textarea
              aria-label={`支架 ${index + 1} 说明`}
              value={step.detail}
              rows={2}
              onChange={(event) => {
                updateStep(index, { detail: event.target.value });
              }}
              className={INPUT_CLASS}
            />
          </div>
        ))}
      </section>

      <label className="block space-y-1">
        <span className="text-xs font-medium text-slate-600">基础保分版</span>
        <textarea
          data-testid="writing-sample-basic-input"
          value={block.sampleBasic ?? ''}
          rows={4}
          onChange={(event) => {
            onChange({ ...block, sampleBasic: event.target.value });
          }}
          className={INPUT_CLASS}
        />
      </label>
      <label className="block space-y-1">
        <span className="text-xs font-medium text-slate-600">升格高分版</span>
        <textarea
          data-testid="writing-sample-advanced-input"
          value={block.sampleAdvanced ?? ''}
          rows={4}
          onChange={(event) => {
            onChange({ ...block, sampleAdvanced: event.target.value });
          }}
          className={INPUT_CLASS}
        />
      </label>
      <label className="block space-y-1">
        <span className="text-xs font-medium text-slate-600">主题标签（逗号分隔）</span>
        <input
          type="text"
          data-testid="writing-theme-tags-input"
          value={block.themeTags.join(', ')}
          onChange={(event) => {
            onChange({
              ...block,
              themeTags: event.target.value
                .split(/[,，]/)
                .map((tag) => tag.trim())
                .filter((tag) => tag !== ''),
            });
          }}
          className={INPUT_CLASS}
        />
      </label>
    </div>
  );
}

export function WritingLabPrintView({
  block,
  includeAnswers,
}: BlockPrintProps<'writing_lab'>): ReactNode {
  return (
    <article data-testid="writing-lab-print" className="space-y-3">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold">{block.title}</h1>
        <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs text-indigo-700">
          {GENRE_LABELS[block.genre]}
        </span>
      </header>
      <p>
        <ClickableText text={block.promptText} blockId={block.id} />
      </p>
      {block.scaffoldingSteps.length > 0 ? (
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          {block.scaffoldingSteps.map((step, index) => (
            <li key={`print-step-${index}`}>
              <span className="font-medium">{step.title}：</span>
              <ClickableText text={step.detail} blockId={block.id} />
            </li>
          ))}
        </ol>
      ) : null}
      {includeAnswers ? (
        <div className="space-y-2">
          {block.sampleBasic ? (
            <section>
              <h2 className="text-sm font-semibold">基础保分版</h2>
              <ClickableText text={block.sampleBasic} blockId={block.id} />
            </section>
          ) : null}
          {block.sampleAdvanced ? (
            <section>
              <h2 className="text-sm font-semibold">升格高分版</h2>
              <ClickableText text={block.sampleAdvanced} blockId={block.id} />
            </section>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
