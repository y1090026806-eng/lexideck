import type { ReactNode } from 'react';
import { blockRegistry } from '../../core/registry';
import type { Block } from '../../core/schema';

export interface BlockEditSlotProps {
  block: Block;
  index: number;
  /** Immutable update of this block in the parent material draft. */
  onChange: (next: Block) => void;
}

/**
 * Renders one block's `QuickEditView` through the plugin registry.
 *
 * No `if/else` or `switch` over block types lives here: the registered plugin
 * is the single source of truth. A schema-valid type without a registered
 * plugin (for example v0.2 preview types in v0.1) degrades to an honest
 * read-only notice and is preserved untouched on save.
 */
export function BlockEditSlot({ block, index, onChange }: BlockEditSlotProps): ReactNode {
  const plugin = blockRegistry.get(block.type);
  const QuickEditView = plugin?.QuickEditView;
  const blockTitle = block.title.trim() === '' ? '未命名积木' : block.title;

  return (
    <section
      data-testid={`block-slot-${index}`}
      aria-label={`积木 ${index + 1}：${blockTitle}`}
      className="rounded-xl border border-slate-200 bg-white p-4"
    >
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
        <h3 className="text-sm font-semibold text-slate-800">
          <span className="mr-1.5 text-slate-400">{index + 1}.</span>
          {blockTitle}
        </h3>
        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-500">
          {plugin?.displayName ?? block.type}
        </span>
      </header>
      {QuickEditView === undefined ? (
        <div
          data-testid={`unregistered-block-${block.type}`}
          role="note"
          className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-900"
        >
          <p className="font-medium">题型「{block.type}」尚未注册到插件中心，快校台无法编辑它。</p>
          <p className="mt-1 text-amber-800">
            该积木会原样保留，不会丢失；可安装对应题型插件后再回来编辑。以下为只读内容：
          </p>
          <pre className="mt-2 max-h-56 overflow-auto rounded bg-amber-100/60 p-2 font-mono text-xs whitespace-pre-wrap text-amber-950">
            {JSON.stringify(block, null, 2)}
          </pre>
        </div>
      ) : (
        <QuickEditView block={block} onChange={onChange} />
      )}
    </section>
  );
}
