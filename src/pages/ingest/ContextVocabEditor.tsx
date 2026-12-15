import type { ReactNode } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { ContextVocabItem } from '../../core/schema';

export interface ContextVocabEditorProps {
  items: readonly ContextVocabItem[];
  onChange: (next: ContextVocabItem[]) => void;
}

function makeEmptyItem(): ContextVocabItem {
  return { word: '', lemma: '', contextMeaning: '', isFamiliarWordNewMeaning: false };
}

/**
 * Editable context-vocabulary list for the quick-correct workbench.
 *
 * Only `word` and `contextMeaning` are editable; the remaining schema fields
 * (`phonetic`, `pos`, `baseMeaning`, `note`, `isFamiliarWordNewMeaning`) are
 * preserved untouched. The lemma tracks the word while it was auto-derived, so
 * an existing explicit lemma (e.g. felt → feel) is never overwritten.
 */
export function ContextVocabEditor({ items, onChange }: ContextVocabEditorProps): ReactNode {
  const updateAt = (index: number, next: ContextVocabItem): void => {
    onChange(items.map((item, itemIndex) => (itemIndex === index ? next : item)));
  };

  const handleWordChange = (index: number, value: string): void => {
    const current = items[index];
    if (current === undefined) {
      return;
    }
    const wasDerived =
      current.lemma === '' || current.lemma === current.word.trim().toLowerCase();
    updateAt(index, {
      ...current,
      word: value,
      lemma: wasDerived ? value.trim().toLowerCase() : current.lemma,
    });
  };

  const handleRemove = (index: number): void => {
    onChange(items.filter((_, itemIndex) => itemIndex !== index));
  };

  return (
    <section
      data-testid="context-vocab-editor"
      aria-label="语境词汇编辑"
      className="rounded-xl border border-slate-200 bg-white p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-800">
            语境词汇 <span className="font-normal text-slate-400">（{items.length} 条）</span>
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            逐条核对「本文语境义」；空释义会在保存时被拦截，避免带病入库。
          </p>
        </div>
        <button
          type="button"
          data-testid="add-context-vocab"
          onClick={() => onChange([...items, makeEmptyItem()])}
          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <Plus aria-hidden="true" size={14} />
          新增词条
        </button>
      </div>

      {items.length === 0 ? (
        <p data-testid="context-vocab-empty" className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-500">
          暂无语境词汇；可点击「新增词条」补充。
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((item, index) => {
            const wordEmpty = item.word.trim() === '';
            const meaningEmpty = item.contextMeaning.trim() === '';
            return (
              <li
                key={index}
                data-testid={`context-vocab-${index}`}
                className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5"
              >
                <div className="flex flex-wrap items-start gap-2">
                  <label className="flex min-w-[8rem] flex-1 flex-col gap-1 text-xs text-slate-500">
                    <span>单词</span>
                    <input
                      data-testid={`context-word-${index}`}
                      aria-label={`第 ${index + 1} 个词条的单词`}
                      value={item.word}
                      onChange={(event) => handleWordChange(index, event.target.value)}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                    />
                  </label>
                  <label className="flex min-w-[12rem] flex-[2] flex-col gap-1 text-xs text-slate-500">
                    <span>本文语境义（必填）</span>
                    <input
                      data-testid={`context-meaning-${index}`}
                      aria-label={`第 ${index + 1} 个词条的语境释义`}
                      value={item.contextMeaning}
                      placeholder="如：本文指「自信的」"
                      onChange={(event) =>
                        updateAt(index, { ...item, contextMeaning: event.target.value })
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                    />
                  </label>
                  <button
                    type="button"
                    data-testid={`remove-context-vocab-${index}`}
                    aria-label={`删除第 ${index + 1} 个词条`}
                    onClick={() => handleRemove(index)}
                    className="mt-5 inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                  >
                    <Trash2 aria-hidden="true" size={13} />
                    删除
                  </button>
                </div>
                {wordEmpty || meaningEmpty ? (
                  <p data-testid={`context-vocab-error-${index}`} className="mt-1.5 text-xs text-red-600">
                    {wordEmpty ? '单词不能为空。' : ''}
                    {wordEmpty && meaningEmpty ? ' ' : ''}
                    {meaningEmpty ? '语境释义不能为空。' : ''}
                  </p>
                ) : null}
                {item.isFamiliarWordNewMeaning || item.baseMeaning !== undefined || item.note !== undefined ? (
                  <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-500">
                    {item.isFamiliarWordNewMeaning ? (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">熟词生义</span>
                    ) : null}
                    {item.baseMeaning !== undefined ? <span>常见本义：{item.baseMeaning}</span> : null}
                    {item.note !== undefined ? <span>备注：{item.note}</span> : null}
                    {item.phonetic !== undefined ? <span>音标：{item.phonetic}</span> : null}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
