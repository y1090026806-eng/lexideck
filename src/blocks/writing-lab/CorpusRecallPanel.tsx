import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useClassCorpus } from '../../shared/class-corpus';
import { ClickableText } from '../../shared/word-engine';

export interface CorpusRecallPanelProps {
  themeTags: readonly string[];
  blockId: string;
}

/**
 * "Read-to-write" recall panel: expanded on demand, lists the current class's
 * saved sentences and surfaces the ones matching `themeTags` first, with an
 * optional keyword filter.
 */
export function CorpusRecallPanel({ themeTags, blockId }: CorpusRecallPanelProps): ReactNode {
  const corpus = useClassCorpus();
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [activeTag, setActiveTag] = useState<string | null>(null);

  const sentences = corpus?.sentences ?? [];

  const matched = useMemo(() => {
    const query = keyword.trim().toLowerCase();
    return sentences
      .filter((sentence) => {
        if (activeTag !== null && !sentence.themeTags.includes(activeTag)) return false;
        if (query === '') return true;
        return (
          sentence.sentence.toLowerCase().includes(query) ||
          (sentence.zh ?? '').toLowerCase().includes(query)
        );
      })
      .map((sentence, index) => ({
        sentence,
        index,
        score: sentence.themeTags.filter((tag) => themeTags.includes(tag)).length,
      }))
      .sort(
        (a, b) =>
          b.score - a.score ||
          b.sentence.createdAt - a.sentence.createdAt ||
          a.index - b.index,
      )
      .map((entry) => entry.sentence);
  }, [sentences, keyword, activeTag, themeTags]);

  return (
    <section data-testid="writing-corpus" className="rounded-lg border border-indigo-200 bg-indigo-50/60 p-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="writing-corpus-toggle"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="rounded-md border border-indigo-300 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
        >
          读以致写 · 语料召回（{sentences.length}）
        </button>
        <span className="text-xs text-slate-500">
          本班历史收藏好句，优先匹配主题标签
        </span>
      </div>

      {open ? (
        <div data-testid="writing-corpus-panel" className="mt-2 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              data-testid="writing-corpus-search"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="关键词筛选英文或中文"
              className="min-w-[10rem] flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            />
            {themeTags.map((tag) => (
              <button
                key={tag}
                type="button"
                data-testid={`writing-corpus-tag-${tag}`}
                aria-pressed={activeTag === tag}
                onClick={() => setActiveTag((current) => (current === tag ? null : tag))}
                className={[
                  'rounded-full border px-2 py-0.5 text-xs font-medium',
                  activeTag === tag
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50',
                ].join(' ')}
              >
                {tag}
              </button>
            ))}
          </div>

          {corpus === null ? (
            <p data-testid="writing-corpus-empty" className="text-xs text-slate-500">
              当前页面未接入班级语料。
            </p>
          ) : matched.length === 0 ? (
            <p data-testid="writing-corpus-empty" className="text-xs text-slate-500">
              {corpus.loading ? '正在加载本班语料…' : '暂无匹配的本班好句。'}
            </p>
          ) : (
            <ul data-testid="writing-corpus-list" className="space-y-1.5">
              {matched.map((sentence) => {
                const score = sentence.themeTags.filter((tag) =>
                  themeTags.includes(tag),
                ).length;
                return (
                  <li
                    key={sentence.id}
                    data-testid="writing-corpus-item"
                    data-theme-score={score}
                    className="rounded border border-indigo-100 bg-white p-2"
                  >
                    <ClickableText
                      text={sentence.sentence}
                      blockId={blockId}
                      className="text-[length:var(--lexi-passage-fs,20px)] leading-relaxed text-slate-800"
                    />
                    {sentence.zh ? (
                      <p className="mt-0.5 text-xs text-slate-500">{sentence.zh}</p>
                    ) : null}
                    {sentence.themeTags.length > 0 ? (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {sentence.themeTags.map((tag) => (
                          <span
                            key={tag}
                            className={[
                              'rounded-full px-1.5 py-0.5 text-[11px]',
                              themeTags.includes(tag)
                                ? 'bg-indigo-100 text-indigo-700'
                                : 'bg-slate-100 text-slate-500',
                            ].join(' ')}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </section>
  );
}

export default CorpusRecallPanel;
