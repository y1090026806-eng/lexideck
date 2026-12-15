import type { ReactNode } from 'react';
import type { BlockEditProps, BlockPrintProps } from '../../core/registry';
import { KNOWLEDGE_TAG_LABELS, isQuestionVisible } from '../shared';
import { ClickableText } from '../../shared/word-engine';

const INPUT_CLASS =
  'w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400';

type DrillItem = BlockEditProps<'sentence_drill'>['block']['items'][number];

export function SentenceDrillQuickEditView({
  block,
  onChange,
}: BlockEditProps<'sentence_drill'>): ReactNode {
  const updateItem = (index: number, patch: Partial<DrillItem>): void => {
    onChange({
      ...block,
      items: block.items.map((item, current) =>
        current === index ? { ...item, ...patch } : item,
      ),
    });
  };

  return (
    <div data-testid="sentence-drill-quick-edit" className="space-y-4">
      <label className="block space-y-1">
        <span className="text-xs font-medium text-slate-600">标题</span>
        <input
          type="text"
          data-testid="sentence-drill-title-input"
          value={block.title}
          onChange={(event) => onChange({ ...block, title: event.target.value })}
          className={INPUT_CLASS}
        />
      </label>

      {block.items.map((item, index) => (
        <div key={item.id} className="space-y-1 rounded border border-slate-200 p-2">
          <div className="flex gap-1">
            <input
              type="text"
              aria-label={`第 ${index + 1} 题题号`}
              value={item.number}
              onChange={(event) => {
                updateItem(index, { number: event.target.value });
              }}
              className={`${INPUT_CLASS} w-20`}
            />
            <select
              aria-label={`第 ${index + 1} 题考点`}
              value={item.knowledgeTag}
              onChange={(event) => {
                updateItem(index, {
                  knowledgeTag: event.target.value as DrillItem['knowledgeTag'],
                });
              }}
              className={INPUT_CLASS}
            >
              {Object.entries(KNOWLEDGE_TAG_LABELS).map(([tag, label]) => (
                <option key={tag} value={tag}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <textarea
            aria-label={`第 ${index + 1} 题题干`}
            value={item.prompt}
            rows={2}
            onChange={(event) => {
              updateItem(index, { prompt: event.target.value });
            }}
            className={INPUT_CLASS}
          />
          <input
            type="text"
            aria-label={`第 ${index + 1} 题典型错句`}
            placeholder="典型错句（可选）"
            value={item.typicalError ?? ''}
            onChange={(event) => {
              updateItem(index, { typicalError: event.target.value });
            }}
            className={INPUT_CLASS}
          />
          <input
            type="text"
            aria-label={`第 ${index + 1} 题答案`}
            value={item.answer}
            onChange={(event) => {
              updateItem(index, { answer: event.target.value });
            }}
            className={INPUT_CLASS}
          />
          <textarea
            aria-label={`第 ${index + 1} 题解析`}
            value={item.analysis}
            rows={2}
            onChange={(event) => {
              updateItem(index, { analysis: event.target.value });
            }}
            className={INPUT_CLASS}
          />
        </div>
      ))}
    </div>
  );
}

export function SentenceDrillPrintView({
  block,
  onlyDifficult,
  questionResults,
  includeAnswers,
}: BlockPrintProps<'sentence_drill'>): ReactNode {
  const visibleItems = block.items.filter((item) =>
    isQuestionVisible(item.id, onlyDifficult, questionResults),
  );
  return (
    <article data-testid="sentence-drill-print" className="space-y-3">
      <h1 className="text-lg font-semibold">{block.title}</h1>
      {visibleItems.map((item) => (
        <section key={item.id} className="rounded border border-slate-200 p-2">
          <p className="text-sm font-medium text-slate-800">
            {item.number}. <ClickableText text={item.prompt} blockId={block.id} />
          </p>
          {item.typicalError ? (
            <p className="mt-1 text-sm text-amber-700">
              典型错句：<ClickableText text={item.typicalError} blockId={block.id} />
            </p>
          ) : null}
          {includeAnswers ? (
            <div className="mt-1 space-y-1 text-sm text-slate-600">
              <p>
                答案：<ClickableText text={item.answer} blockId={block.id} />
              </p>
              <p>
                解析：<ClickableText text={item.analysis} blockId={block.id} />
              </p>
            </div>
          ) : null}
        </section>
      ))}
    </article>
  );
}
