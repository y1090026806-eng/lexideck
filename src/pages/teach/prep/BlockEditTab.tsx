import type { ComponentType } from 'react';
import type { Block } from '../../../core/schema';
import type {
  BlockEditProps,
  BlockPlugin,
  BlockType,
} from '../../../core/registry/block-plugin';
import { FeedbackNote } from './FeedbackNote';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from './styles';

export interface BlockEditTabProps {
  plugin: BlockPlugin<BlockType> | undefined;
  editing: boolean;
  draft: Block | null;
  saving: boolean;
  error: string | null;
  onOpen: () => void;
  onCancel: () => void;
  onDraftChange: (next: Block) => void;
  onSave: () => void;
}

/**
 * Prep-mode "正文与题目编辑" tab: thin host around the current block type's
 * registered `QuickEditView`. Editing/draft/saving state is owned by PrepPanel
 * so a tab switch does not throw away an in-progress edit.
 */
export function BlockEditTab({
  plugin,
  editing,
  draft,
  saving,
  error,
  onOpen,
  onCancel,
  onDraftChange,
  onSave,
}: BlockEditTabProps) {
  const BlockEditView =
    plugin === undefined
      ? undefined
      : (plugin.QuickEditView as unknown as ComponentType<BlockEditProps<BlockType>>);
  const canEdit = plugin !== undefined && BlockEditView !== undefined;

  return (
    <div data-testid="prep-edit-section">
      {!canEdit ? (
        <p
          data-testid="block-edit-unavailable"
          role="status"
          className="rounded-md border border-amber-300 bg-white px-3 py-2 text-sm text-amber-800"
        >
          当前题型尚未注册编辑插件，无法快速校对。
        </p>
      ) : !editing ? (
        <>
          <p className="mb-2 text-xs text-slate-500">
            用当前题型的快校表单直接修改正文与题目；保存前不会写入资料库。
          </p>
          <button
            type="button"
            data-testid="edit-block-button"
            onClick={onOpen}
            className={SECONDARY_BUTTON}
          >
            编辑当前块
          </button>
        </>
      ) : (
        <div
          data-testid="block-edit-panel"
          className="rounded-lg border border-amber-200 bg-white p-3"
        >
          {BlockEditView !== undefined && draft !== null ? (
            <BlockEditView block={draft} onChange={onDraftChange} />
          ) : null}
          {error !== null ? (
            <div className="mt-2">
              <FeedbackNote tone="error" testId="block-edit-error" text={error} />
            </div>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="save-block-edit"
              onClick={onSave}
              disabled={saving}
              className={PRIMARY_BUTTON}
            >
              {saving ? '保存中…' : '保存修改'}
            </button>
            <button
              type="button"
              data-testid="cancel-block-edit"
              onClick={onCancel}
              disabled={saving}
              className={SECONDARY_BUTTON}
            >
              取消
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
