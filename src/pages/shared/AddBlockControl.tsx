import { useMemo, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { blockRegistry } from '../../core/registry';
import type { RegisteredBlockPlugin } from '../../core/registry/block-plugin';
import type { Block, BlockType } from '../../core/schema';

export type InsertBlockPosition = 'start' | 'end';

export interface AddBlockControlProps {
  existingIds: readonly string[];
  onAdd: (block: Block, position: InsertBlockPosition) => void;
  disabled?: boolean;
  buttonLabel?: string;
  showPositionSelect?: boolean;
  defaultPosition?: InsertBlockPosition;
}

function allocateBlockId(type: BlockType, existingIds: readonly string[]): string {
  const used = new Set(existingIds);
  let seq = 1;
  let candidate = `block-${type}-${seq}`;
  while (used.has(candidate)) {
    seq += 1;
    candidate = `block-${type}-${seq}`;
  }
  return candidate;
}

function pickDefaultType(plugins: readonly RegisteredBlockPlugin[]): BlockType | '' {
  const preferred = plugins.find((plugin) => plugin.type === 'listening_sync');
  if (preferred !== undefined) return preferred.type;
  return plugins[0]?.type ?? '';
}

/**
 * Registry-driven control for inserting a blank schema-valid block (e.g.
 * `listening_sync`) into a material without hard-coding block types in pages.
 */
export function AddBlockControl({
  existingIds,
  onAdd,
  disabled = false,
  buttonLabel = '添加模块',
  showPositionSelect = true,
  defaultPosition = 'start',
}: AddBlockControlProps): ReactNode {
  const availablePlugins = useMemo(
    () =>
      blockRegistry
        .list()
        .filter((plugin) => plugin.createDefaultBlock !== undefined),
    [],
  );

  const [selectedType, setSelectedType] = useState<BlockType | ''>(() =>
    pickDefaultType(availablePlugins),
  );
  const [position, setPosition] = useState<InsertBlockPosition>(defaultPosition);

  if (availablePlugins.length === 0) return null;

  const activeType = availablePlugins.some((plugin) => plugin.type === selectedType)
    ? selectedType
    : pickDefaultType(availablePlugins);

  const handleAdd = (): void => {
    const plugin = availablePlugins.find((item) => item.type === activeType);
    if (plugin === undefined || plugin.createDefaultBlock === undefined) return;
    const id = allocateBlockId(plugin.type, existingIds);
    const created = (plugin.createDefaultBlock as (blockId: string) => Block)(id);
    onAdd(created, position);
  };

  return (
    <div
      data-testid="add-block-control"
      className="flex flex-wrap items-center gap-1.5"
    >
      <select
        data-testid="add-block-type-select"
        aria-label="选择要插入的题型模块"
        value={activeType}
        disabled={disabled}
        onChange={(event: ChangeEvent<HTMLSelectElement>) =>
          setSelectedType(event.target.value as BlockType)
        }
        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 focus:border-sky-500 focus:outline-none disabled:opacity-50"
      >
        {availablePlugins.map((plugin) => (
          <option key={plugin.type} value={plugin.type}>
            {plugin.displayName}
          </option>
        ))}
      </select>
      {showPositionSelect ? (
        <select
          data-testid="add-block-position-select"
          aria-label="选择插入位置"
          value={position}
          disabled={disabled}
          onChange={(event: ChangeEvent<HTMLSelectElement>) =>
            setPosition(event.target.value as InsertBlockPosition)
          }
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 focus:border-sky-500 focus:outline-none disabled:opacity-50"
        >
          <option value="start">插到开头</option>
          <option value="end">追加到末尾</option>
        </select>
      ) : null}
      <button
        type="button"
        data-testid="add-block-button"
        disabled={disabled || activeType === ''}
        onClick={handleAdd}
        className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-700 hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Plus size={13} aria-hidden="true" />
        {buttonLabel}
      </button>
    </div>
  );
}
