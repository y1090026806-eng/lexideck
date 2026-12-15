import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import {
  CARD_CLASS,
  DANGER_BUTTON,
  FIELD_LABEL_CLASS,
  INPUT_CLASS,
  SMALL_BUTTON,
} from './styles';
import type { ExprDraft, ExprField } from './extras-draft';

export interface ExprRowProps {
  draft: ExprDraft;
  index: number;
  count: number;
  saving: boolean;
  onText: (index: number, field: ExprField, value: string) => void;
  onMove: (index: number, offset: -1 | 1) => void;
  onRemove: (index: number) => void;
}

/** One editable key expression: English phrase, Chinese meaning, optional usage hint. */
export function ExprRow({
  draft,
  index,
  count,
  saving,
  onText,
  onMove,
  onRemove,
}: ExprRowProps) {
  const row = index + 1;
  return (
    <li data-testid={`key-expression-${index}`} className={CARD_CLASS}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500">重点短语 {row}</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid={`key-expression-up-${index}`}
            aria-label={`上移第 ${row} 条重点短语`}
            onClick={() => onMove(index, -1)}
            disabled={saving || index === 0}
            className={SMALL_BUTTON}
          >
            <ArrowUp className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
            上移
          </button>
          <button
            type="button"
            data-testid={`key-expression-down-${index}`}
            aria-label={`下移第 ${row} 条重点短语`}
            onClick={() => onMove(index, 1)}
            disabled={saving || index === count - 1}
            className={SMALL_BUTTON}
          >
            <ArrowDown className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
            下移
          </button>
          <button
            type="button"
            data-testid={`remove-key-expression-${index}`}
            aria-label={`删除第 ${row} 条重点短语`}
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
        <label className="block lg:col-span-2">
          <span className={FIELD_LABEL_CLASS}>英文</span>
          <input
            data-testid={`key-expression-en-${index}`}
            aria-label={`第 ${row} 条重点短语的英文`}
            value={draft.en}
            onChange={(event) => onText(index, 'en', event.target.value)}
            placeholder="be confident about"
            className={INPUT_CLASS}
          />
        </label>
        <label className="block">
          <span className={FIELD_LABEL_CLASS}>中文</span>
          <input
            data-testid={`key-expression-zh-${index}`}
            aria-label={`第 ${row} 条重点短语的中文`}
            value={draft.zh}
            onChange={(event) => onText(index, 'zh', event.target.value)}
            placeholder="对……有信心"
            className={INPUT_CLASS}
          />
        </label>
        <label className="block">
          <span className={FIELD_LABEL_CLASS}>用法提示（可选）</span>
          <input
            data-testid={`key-expression-usage-${index}`}
            aria-label={`第 ${row} 条重点短语的用法提示`}
            value={draft.usage}
            onChange={(event) => onText(index, 'usage', event.target.value)}
            placeholder="搭配、易错点"
            className={INPUT_CLASS}
          />
        </label>
      </div>
    </li>
  );
}
