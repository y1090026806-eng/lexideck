import { useState } from 'react';
import type { ReactNode } from 'react';
import { ClickableText } from '../../shared/word-engine';

export interface StructureNodeView {
  label: string;
  summary: string;
  quote?: string;
}

export interface KeyExpressionView {
  en: string;
  zh: string;
  usage?: string;
}

export interface BlockExtrasBarProps {
  structureNodes?: readonly StructureNodeView[];
  keyExpressions?: readonly KeyExpressionView[];
  /** Passed through to `<ClickableText>` so lookups are attributed to this block. */
  blockId?: string;
  className?: string;
}

/**
 * Shared, collapsed-by-default "语篇结构 / 重难点表达" bar for every block.
 *
 * It stays out of the teacher's sight until clicked, renders nothing at all when
 * a block has neither extra, and routes all English through `<ClickableText />`.
 */
export function BlockExtrasBar({
  structureNodes = [],
  keyExpressions = [],
  blockId,
  className,
}: BlockExtrasBarProps): ReactNode {
  const [structureOpen, setStructureOpen] = useState(false);
  const [expressionsOpen, setExpressionsOpen] = useState(false);

  if (structureNodes.length === 0 && keyExpressions.length === 0) {
    return null;
  }

  const anyOpen = structureOpen || expressionsOpen;
  const rootClass = [
    anyOpen
      ? 'rounded-lg border border-slate-200 bg-slate-50/70 p-2 text-sm'
      : 'text-sm',
    className,
  ]
    .filter((part): part is string => part !== undefined && part !== '')
    .join(' ');

  return (
    <section data-testid="block-extras" className={rootClass} aria-label="语篇结构与重难点表达">
      <div className="flex flex-wrap items-center gap-2">
        {structureNodes.length > 0 ? (
          <button
            type="button"
            data-testid="extras-toggle-structure"
            aria-expanded={structureOpen}
            onClick={() => setStructureOpen((open) => !open)}
            className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            语篇结构（{structureNodes.length}）
          </button>
        ) : null}
        {keyExpressions.length > 0 ? (
          <button
            type="button"
            data-testid="extras-toggle-expressions"
            aria-expanded={expressionsOpen}
            onClick={() => setExpressionsOpen((open) => !open)}
            className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            重难点表达（{keyExpressions.length}）
          </button>
        ) : null}
      </div>

      {structureOpen && structureNodes.length > 0 ? (
        <div data-testid="structure-nodes" className="mt-2 space-y-1.5">
          {structureNodes.map((node, index) => (
            <div key={`${node.label}-${index}`} className="rounded border border-slate-200 bg-white p-2">
              <div className="font-medium text-slate-800">{node.label}</div>
              <div className="text-slate-600">{node.summary}</div>
              {node.quote ? (
                <ClickableText
                  text={node.quote}
                  blockId={blockId}
                  className="mt-1 block text-slate-700"
                />
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {expressionsOpen && keyExpressions.length > 0 ? (
        <ul data-testid="key-expressions" className="mt-2 space-y-1.5">
          {keyExpressions.map((item, index) => (
            <li key={`${item.en}-${index}`} className="rounded border border-slate-200 bg-white p-2">
              <div className="flex flex-wrap items-baseline gap-2">
                <ClickableText text={item.en} blockId={blockId} className="font-medium text-slate-800" />
                <span className="text-slate-600">{item.zh}</span>
              </div>
              {item.usage ? <div className="text-xs text-slate-500">{item.usage}</div> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
