import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import {
  CARD_CLASS,
  DANGER_BUTTON,
  FIELD_LABEL_CLASS,
  INPUT_CLASS,
  SMALL_BUTTON,
} from './styles';
import type { StructureDraft, StructureField } from './extras-draft';

export interface StructureRowProps {
  draft: StructureDraft;
  index: number;
  count: number;
  saving: boolean;
  onText: (index: number, field: StructureField, value: string) => void;
  onMove: (index: number, offset: -1 | 1) => void;
  onRemove: (index: number) => void;
}

/** One editable structure node: label, summary, optional quote from the passage. */
export function StructureRow({
  draft,
  index,
  count,
  saving,
  onText,
  onMove,
  onRemove,
}: StructureRowProps) {
  const row = index + 1;
  return (
    <li data-testid={`structure-node-${index}`} className={CARD_CLASS}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500">语篇结构 {row}</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid={`structure-node-up-${index}`}
            aria-label={`上移第 ${row} 个语篇结构`}
            onClick={() => onMove(index, -1)}
            disabled={saving || index === 0}
            className={SMALL_BUTTON}
          >
            <ArrowUp className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
            上移
          </button>
          <button
            type="button"
            data-testid={`structure-node-down-${index}`}
            aria-label={`下移第 ${row} 个语篇结构`}
            onClick={() => onMove(index, 1)}
            disabled={saving || index === count - 1}
            className={SMALL_BUTTON}
          >
            <ArrowDown className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
            下移
          </button>
          <button
            type="button"
            data-testid={`remove-structure-node-${index}`}
            aria-label={`删除第 ${row} 个语篇结构`}
            onClick={() => onRemove(index)}
            disabled={saving}
            className={DANGER_BUTTON}
          >
            <Trash2 className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
            删除
          </button>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className={FIELD_LABEL_CLASS}>标签</span>
          <input
            data-testid={`structure-node-label-${index}`}
            aria-label={`第 ${row} 个语篇结构的标签`}
            value={draft.label}
            onChange={(event) => onText(index, 'label', event.target.value)}
            placeholder="如：段首主题句"
            className={INPUT_CLASS}
          />
        </label>
        <label className="block lg:col-span-2">
          <span className={FIELD_LABEL_CLASS}>概述</span>
          <input
            data-testid={`structure-node-summary-${index}`}
            aria-label={`第 ${row} 个语篇结构的概述`}
            value={draft.summary}
            onChange={(event) => onText(index, 'summary', event.target.value)}
            placeholder="这个结构在文中起什么作用"
            className={INPUT_CLASS}
          />
        </label>
        <label className="block">
          <span className={FIELD_LABEL_CLASS}>原文引用（可选）</span>
          <input
            data-testid={`structure-node-quote-${index}`}
            aria-label={`第 ${row} 个语篇结构的原文引用`}
            value={draft.quote}
            onChange={(event) => onText(index, 'quote', event.target.value)}
            placeholder="可选：摘录原文"
            className={INPUT_CLASS}
          />
        </label>
      </div>
    </li>
  );
}
