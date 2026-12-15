import { Search } from 'lucide-react';
import type { ReactNode } from 'react';
import { SOURCE_FILTER_OPTIONS } from '../shared/material-labels';
import type { SourceFilterValue } from '../shared/material-labels';
import { parseSourceFilter } from './library-utils';

export interface LibraryFiltersProps {
  keyword: string;
  sourceFilter: SourceFilterValue;
  onKeywordChange: (keyword: string) => void;
  onSourceFilterChange: (sourceFilter: SourceFilterValue) => void;
}

/** Search box (title / tags) plus the source-type dropdown. */
export function LibraryFilters({
  keyword,
  sourceFilter,
  onKeywordChange,
  onSourceFilterChange,
}: LibraryFiltersProps): ReactNode {
  return (
    <section aria-label="筛选资料" className="mt-4 flex flex-wrap items-center gap-2.5">
      <label className="relative flex min-w-0 flex-1 items-center sm:max-w-sm">
        <Search
          className="pointer-events-none absolute left-2.5 h-4 w-4 text-slate-400"
          aria-hidden="true"
        />
        <span className="sr-only">搜索资料</span>
        <input
          data-testid="library-search"
          aria-label="搜索资料标题或标签"
          type="search"
          placeholder="搜索标题或标签，如：晨读、阅读理解"
          value={keyword}
          onChange={(event) => onKeywordChange(event.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-sky-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        />
      </label>
      <label className="flex items-center gap-1.5 text-sm text-slate-600">
        <span className="whitespace-nowrap">来源</span>
        <select
          data-testid="source-filter"
          aria-label="按来源筛选"
          value={sourceFilter}
          onChange={(event) => onSourceFilterChange(parseSourceFilter(event.target.value))}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-800 focus:border-sky-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          {SOURCE_FILTER_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}
