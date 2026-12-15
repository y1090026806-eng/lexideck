import type { ReactNode } from 'react';
import type { BlockEditProps, BlockPrintProps, BlockTeachProps } from '../../core/registry';
import type { Paragraph } from '../../shared/spotlight';
import { SpotlightParagraph } from '../../shared/spotlight';
import { ClickableText } from '../../shared/word-engine';
import { BlockExtrasBar } from '../shared';
import { ComplexSentenceStripper } from './ComplexSentenceStripper';

const INPUT_CLASS =
  'w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400';

export function PureReadingTeachView({
  block,
  showTranslation,
  spotlight,
}: BlockTeachProps<'pure_reading'>): ReactNode {
  return (
    <div data-testid="pure-reading-teach" className="mx-auto max-w-3xl space-y-4">
      <header className="space-y-1">
        <h1 className="text-lg font-semibold text-slate-900">{block.title}</h1>
        {block.subtitle ? <p className="text-sm text-slate-500">{block.subtitle}</p> : null}
      </header>

      <section data-testid="pure-reading-passage" className="space-y-2">
        {block.paragraphs.map((paragraph) => (
          <SpotlightParagraph
            key={paragraph.id}
            paragraph={paragraph}
            spotlight={spotlight}
            showTranslation={showTranslation}
            blockId={block.id}
          />
        ))}
      </section>

      <ComplexSentenceStripper
        sentences={block.complexSentences}
        blockId={block.id}
        activeSentenceId={spotlight.phase === 'idle' ? null : spotlight.activeQuestionId}
      />

      <BlockExtrasBar
        structureNodes={block.structureNodes}
        keyExpressions={block.keyExpressions}
        blockId={block.id}
      />
    </div>
  );
}

export function PureReadingQuickEditView({
  block,
  onChange,
}: BlockEditProps<'pure_reading'>): ReactNode {
  const updateParagraph = (index: number, patch: Partial<Paragraph>): void => {
    onChange({
      ...block,
      paragraphs: block.paragraphs.map((paragraph, current) =>
        current === index ? { ...paragraph, ...patch } : paragraph,
      ),
    });
  };

  const updateSentence = (
    index: number,
    patch: Partial<(typeof block.complexSentences)[number]>,
  ): void => {
    onChange({
      ...block,
      complexSentences: block.complexSentences.map((sentence, current) =>
        current === index ? { ...sentence, ...patch } : sentence,
      ),
    });
  };

  const updateModifier = (
    sentenceIndex: number,
    modifierIndex: number,
    patch: Partial<{ text: string; role: string }>,
  ): void => {
    const sentence = block.complexSentences[sentenceIndex];
    if (sentence === undefined) return;
    updateSentence(sentenceIndex, {
      modifiers: sentence.modifiers.map((modifier, current) =>
        current === modifierIndex ? { ...modifier, ...patch } : modifier,
      ),
    });
  };

  return (
    <div data-testid="pure-reading-quick-edit" className="space-y-4">
      <label className="block space-y-1">
        <span className="text-xs font-medium text-slate-600">标题</span>
        <input
          type="text"
          data-testid="pure-reading-title-input"
          value={block.title}
          onChange={(event) => onChange({ ...block, title: event.target.value })}
          className={INPUT_CLASS}
        />
      </label>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-700">正文段落</h3>
        {block.paragraphs.map((paragraph, index) => (
          <div key={paragraph.id} className="space-y-1 rounded border border-slate-200 p-2">
            <textarea
              data-testid={`pure-reading-paragraph-${index}`}
              aria-label={`第 ${index + 1} 段英文`}
              value={paragraph.en}
              rows={3}
              onChange={(event) => {
                updateParagraph(index, { en: event.target.value });
              }}
              className={INPUT_CLASS}
            />
            <input
              type="text"
              data-testid={`pure-reading-paragraph-zh-${index}`}
              aria-label={`第 ${index + 1} 段中文`}
              value={paragraph.zh ?? ''}
              onChange={(event) => {
                updateParagraph(index, { zh: event.target.value });
              }}
              className={INPUT_CLASS}
            />
          </div>
        ))}
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-700">长难句</h3>
        {block.complexSentences.map((sentence, index) => (
          <div key={sentence.id} className="space-y-1 rounded border border-slate-200 p-2">
            <textarea
              data-testid={`pure-reading-sentence-${index}`}
              aria-label={`第 ${index + 1} 句原句`}
              value={sentence.sentence}
              rows={2}
              onChange={(event) => {
                updateSentence(index, { sentence: event.target.value });
              }}
              className={INPUT_CLASS}
            />
            <input
              type="text"
              data-testid={`pure-reading-core-${index}`}
              aria-label={`第 ${index + 1} 句主干`}
              value={sentence.coreClause}
              onChange={(event) => {
                updateSentence(index, { coreClause: event.target.value });
              }}
              className={INPUT_CLASS}
            />
            <input
              type="text"
              data-testid={`pure-reading-sentence-zh-${index}`}
              aria-label={`第 ${index + 1} 句中文`}
              value={sentence.zh}
              onChange={(event) => {
                updateSentence(index, { zh: event.target.value });
              }}
              className={INPUT_CLASS}
            />
            <input
              type="text"
              data-testid={`pure-reading-sentence-note-${index}`}
              aria-label={`第 ${index + 1} 句语法注释`}
              value={sentence.note ?? ''}
              onChange={(event) => {
                updateSentence(index, { note: event.target.value });
              }}
              className={INPUT_CLASS}
            />
            {sentence.modifiers.map((modifier, modifierIndex) => (
              <div key={`${sentence.id}-mod-${modifierIndex}`} className="flex gap-1">
                <input
                  type="text"
                  aria-label={`第 ${index + 1} 句修饰成分 ${modifierIndex + 1} 标签`}
                  value={modifier.role}
                  onChange={(event) => {
                    updateModifier(index, modifierIndex, { role: event.target.value });
                  }}
                  className={`${INPUT_CLASS} w-32`}
                />
                <input
                  type="text"
                  aria-label={`第 ${index + 1} 句修饰成分 ${modifierIndex + 1} 文本`}
                  value={modifier.text}
                  onChange={(event) => {
                    updateModifier(index, modifierIndex, { text: event.target.value });
                  }}
                  className={INPUT_CLASS}
                />
              </div>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}

export function PureReadingPrintView({
  block,
  includeAnswers,
}: BlockPrintProps<'pure_reading'>): ReactNode {
  return (
    <article data-testid="pure-reading-print" className="space-y-4">
      <header>
        <h1 className="text-lg font-semibold">{block.title}</h1>
        {block.subtitle ? <p className="text-sm text-slate-500">{block.subtitle}</p> : null}
      </header>
      {block.paragraphs.map((paragraph) => (
        <section key={paragraph.id} className="space-y-1">
          <ClickableText
            text={paragraph.en}
            blockId={block.id}
            className="text-[length:var(--lexi-passage-fs,20px)] leading-8"
          />
          {includeAnswers && paragraph.zh ? (
            <p className="text-sm text-slate-500">{paragraph.zh}</p>
          ) : null}
        </section>
      ))}
      {block.complexSentences.length > 0 ? (
        <section data-testid="pure-reading-print-sentences" className="space-y-2">
          <h2 className="text-base font-semibold">长难句</h2>
          {block.complexSentences.map((sentence, index) => (
            <div key={sentence.id} className="rounded border border-slate-200 p-2">
              <p className="text-sm font-medium text-slate-800">
                {index + 1}. <ClickableText text={sentence.sentence} blockId={block.id} />
              </p>
              {includeAnswers ? (
                <div className="mt-1 space-y-1 text-sm text-slate-600">
                  <p>主干：<ClickableText text={sentence.coreClause} blockId={block.id} /></p>
                  {sentence.modifiers.length > 0 ? (
                    <p>
                      修饰：
                      {sentence.modifiers
                        .map((modifier) => `[${modifier.role}] ${modifier.text}`)
                        .join(' / ')}
                    </p>
                  ) : null}
                  {sentence.note ? <p>语法注释：{sentence.note}</p> : null}
                  <p className="text-slate-500">{sentence.zh}</p>
                </div>
              ) : null}
            </div>
          ))}
        </section>
      ) : null}
    </article>
  );
}
