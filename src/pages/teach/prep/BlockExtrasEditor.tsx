import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Plus, Save } from 'lucide-react';
import type { Block } from '../../../core/schema';
import type { SaveOutcome } from '../stage-save-helpers';
import { ExprRow } from './ExprRow';
import { FeedbackNote } from './FeedbackNote';
import { StructureRow } from './StructureRow';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from './styles';
import {
  emptyExprDraft,
  emptyStructureDraft,
  serializeExtrasDraft,
  toBlockExtras,
  toExtrasDraft,
  validateExtras,
  withExprField,
  withExtras,
  withStructureField,
} from './extras-draft';
import type { ExprField, ExtrasDraft, StructureField } from './extras-draft';
import { moveBy } from './list-ops';

export interface BlockExtrasEditorProps {
  block: Block;
  /** Persist the whole block with the next `keyExpressions` / `structureNodes`. */
  onSave: (nextBlock: Block) => Promise<SaveOutcome>;
}

interface SaveFeedback {
  kind: 'feedback' | 'error';
  text: string;
}

/**
 * Prep-mode editor for the current block's `keyExpressions` and
 * `structureNodes`: add / edit / remove / reorder both lists, then save the
 * whole block object with only those two fields replaced.
 */
export function BlockExtrasEditor({ block, onSave }: BlockExtrasEditorProps) {
  const [draft, setDraft] = useState<ExtrasDraft>(() => toExtrasDraft(block));
  const [feedback, setFeedback] = useState<SaveFeedback | null>(null);
  const [saving, setSaving] = useState(false);
  const dirtyRef = useRef(false);
  const syncedRef = useRef(serializeExtrasDraft(toExtrasDraft(block)));

  useEffect(() => {
    if (dirtyRef.current) return;
    const incoming = toExtrasDraft(block);
    const signature = serializeExtrasDraft(incoming);
    if (signature === syncedRef.current) return;
    syncedRef.current = signature;
    setDraft(incoming);
  }, [block]);

  function touch(): void {
    dirtyRef.current = true;
    setFeedback(null);
  }

  function updateExpr(index: number, field: ExprField, value: string): void {
    touch();
    setDraft((prev) => ({
      ...prev,
      keyExpressions: prev.keyExpressions.map((row, i) =>
        i === index ? withExprField(row, field, value) : row,
      ),
    }));
  }

  function updateStructure(index: number, field: StructureField, value: string): void {
    touch();
    setDraft((prev) => ({
      ...prev,
      structureNodes: prev.structureNodes.map((row, i) =>
        i === index ? withStructureField(row, field, value) : row,
      ),
    }));
  }

  function addExpr(): void {
    touch();
    setDraft((prev) => ({
      ...prev,
      keyExpressions: [...prev.keyExpressions, emptyExprDraft()],
    }));
  }

  function removeExpr(index: number): void {
    touch();
    setDraft((prev) => ({
      ...prev,
      keyExpressions: prev.keyExpressions.filter((_, i) => i !== index),
    }));
  }

  function moveExpr(index: number, offset: -1 | 1): void {
    touch();
    setDraft((prev) => ({
      ...prev,
      keyExpressions: moveBy(prev.keyExpressions, index, offset),
    }));
  }

  function addStructure(): void {
    touch();
    setDraft((prev) => ({
      ...prev,
      structureNodes: [...prev.structureNodes, emptyStructureDraft()],
    }));
  }

  function removeStructure(index: number): void {
    touch();
    setDraft((prev) => ({
      ...prev,
      structureNodes: prev.structureNodes.filter((_, i) => i !== index),
    }));
  }

  function moveStructure(index: number, offset: -1 | 1): void {
    touch();
    setDraft((prev) => ({
      ...prev,
      structureNodes: moveBy(prev.structureNodes, index, offset),
    }));
  }

  async function handleSave(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (saving) return;
    const issues = validateExtras(draft);
    if (issues.length > 0) {
      setFeedback({ kind: 'error', text: `保存失败：${issues.join('；')}` });
      return;
    }
    const payload = toBlockExtras(draft);
    const nextBlock = withExtras(block, payload);
    setSaving(true);
    setFeedback(null);
    try {
      const outcome = await onSave(nextBlock);
      if (outcome.ok) {
        const normalized = toExtrasDraft(payload);
        syncedRef.current = serializeExtrasDraft(normalized);
        dirtyRef.current = false;
        setDraft(normalized);
        setFeedback({ kind: 'feedback', text: outcome.message ?? '短语与结构已保存' });
      } else {
        setFeedback({ kind: 'error', text: outcome.message ?? '保存失败，请稍后重试' });
      }
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : String(cause);
      setFeedback({ kind: 'error', text: `保存失败：${reason}` });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section data-testid="block-extras-editor" className="space-y-4">
      <form
        className="space-y-4"
        onSubmit={(event) => {
          void handleSave(event);
        }}
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-800">重点短语</h3>
              <p className="text-xs text-slate-500">
                课上逐条讲解的重点表达；顺序即课堂展示顺序，可上移/下移调整。
              </p>
            </div>
            <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700">
              {draft.keyExpressions.length} 条
            </span>
          </div>
          {draft.keyExpressions.length === 0 ? (
            <p
              data-testid="key-expressions-empty"
              className="rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-500"
            >
              还没有重点短语。点击“新增短语”添加；英文与中文为必填项。
            </p>
          ) : (
            <ul className="space-y-2">
              {draft.keyExpressions.map((row, index) => (
                <ExprRow
                  key={index}
                  draft={row}
                  index={index}
                  count={draft.keyExpressions.length}
                  saving={saving}
                  onText={updateExpr}
                  onMove={moveExpr}
                  onRemove={removeExpr}
                />
              ))}
            </ul>
          )}
          <button
            type="button"
            data-testid="add-key-expression"
            onClick={addExpr}
            disabled={saving}
            className={SECONDARY_BUTTON}
          >
            <Plus className="mr-1 inline h-4 w-4" aria-hidden="true" />
            新增短语
          </button>
        </div>

        <div className="space-y-2 border-t border-amber-100 pt-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-800">语篇结构</h3>
              <p className="text-xs text-slate-500">
                梳理文章脉络（标签 + 概述，可附原文引用）；顺序即讲解顺序。
              </p>
            </div>
            <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700">
              {draft.structureNodes.length} 条
            </span>
          </div>
          {draft.structureNodes.length === 0 ? (
            <p
              data-testid="structure-nodes-empty"
              className="rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-500"
            >
              还没有语篇结构。点击“新增结构节点”添加；标签与概述为必填项。
            </p>
          ) : (
            <ul className="space-y-2">
              {draft.structureNodes.map((row, index) => (
                <StructureRow
                  key={index}
                  draft={row}
                  index={index}
                  count={draft.structureNodes.length}
                  saving={saving}
                  onText={updateStructure}
                  onMove={moveStructure}
                  onRemove={removeStructure}
                />
              ))}
            </ul>
          )}
          <button
            type="button"
            data-testid="add-structure-node"
            onClick={addStructure}
            disabled={saving}
            className={SECONDARY_BUTTON}
          >
            <Plus className="mr-1 inline h-4 w-4" aria-hidden="true" />
            新增结构节点
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-amber-100 pt-3">
          <button
            type="submit"
            data-testid="save-block-extras"
            disabled={saving}
            className={PRIMARY_BUTTON}
          >
            <Save className="mr-1 inline h-4 w-4" aria-hidden="true" />
            {saving ? '保存中…' : '保存短语与结构'}
          </button>
          <span className="text-xs text-slate-500">
            保存仅更新当前题块的 keyExpressions 与 structureNodes，不改正文与题目。
          </span>
        </div>

        {feedback !== null &&
          (feedback.kind === 'feedback' ? (
            <FeedbackNote
              tone="success"
              testId="block-extras-save-feedback"
              text={feedback.text}
            />
          ) : (
            <FeedbackNote
              tone="error"
              testId="block-extras-save-error"
              text={feedback.text}
            />
          ))}
      </form>
    </section>
  );
}
