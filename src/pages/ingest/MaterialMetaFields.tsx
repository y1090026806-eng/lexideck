import { useState } from 'react';
import type { ReactNode } from 'react';
import { SOURCE_OPTIONS, parseTagInput } from './utils';
import type { SourceType } from './utils';

export interface MaterialMetaFieldsProps {
  title: string;
  sourceType: SourceType;
  tags: readonly string[];
  onTitleChange: (title: string) => void;
  onSourceTypeChange: (sourceType: SourceType) => void;
  onTagsChange: (tags: string[]) => void;
}

/**
 * Title / source / tags row of the quick-correct workbench.
 *
 * The tags input keeps its raw text locally so typing a separator (`，`/`,`/`、`)
 * never jumps the caret; each keystroke parses and writes the deduped tag list
 * back to the material.
 */
export function MaterialMetaFields({
  title,
  sourceType,
  tags,
  onTitleChange,
  onSourceTypeChange,
  onTagsChange,
}: MaterialMetaFieldsProps): ReactNode {
  const [tagsText, setTagsText] = useState(() => tags.join('，'));

  return (
    <section
      data-testid="material-meta"
      aria-label="材料基本信息"
      className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2"
    >
      <label className="flex flex-col gap-1 text-xs text-slate-500 sm:col-span-2">
        <span>标题（必填）</span>
        <input
          data-testid="material-title-input"
          aria-label="材料标题"
          value={title}
          onChange={(event) => onTitleChange(event.target.value)}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        />
      </label>
      <label className="flex flex-col gap-1 text-xs text-slate-500">
        <span>来源</span>
        <select
          data-testid="material-source"
          aria-label="材料来源"
          value={sourceType}
          onChange={(event) => onSourceTypeChange(event.target.value as SourceType)}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          {SOURCE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs text-slate-500">
        <span>标签（逗号 / 顿号分隔）</span>
        <input
          data-testid="material-tags"
          aria-label="材料标签"
          value={tagsText}
          placeholder="如：阅读理解、长难句、七选五"
          onChange={(event) => {
            const nextText = event.target.value;
            setTagsText(nextText);
            onTagsChange(parseTagInput(nextText));
          }}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        />
        {tags.length > 0 ? (
          <span data-testid="material-tags-preview" className="mt-0.5 flex flex-wrap gap-1">
            {tags.map((tag) => (
              <span key={tag} className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                {tag}
              </span>
            ))}
          </span>
        ) : null}
      </label>
    </section>
  );
}
