/**
 * Prep-mode panel: a four-tab workbench for teachers.
 *
 *  1. 重点词汇 — edit `material.contextVocab` (add / edit / remove).
 *  2. 短语与结构 — edit the current block's `keyExpressions` / `structureNodes`.
 *  3. 正文与题目编辑 — the block's registered QuickEditView (default tab).
 *  4. 批量得分率 — bulk paste per-question accuracy.
 *
 * The panel is only rendered in prep mode. Accuracy text/result and the block
 * edit draft live here so switching tabs never drops in-progress input.
 */
import { useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import type { Block, Material } from '../../core/schema';
import type { BlockPlugin, BlockType } from '../../core/registry/block-plugin';
import type { SaveOutcome } from './stage-save-helpers';
import type { AccuracyOutcome } from './useTeachActions';
import { AddBlockControl } from '../shared/AddBlockControl';
import type { InsertBlockPosition } from '../shared/AddBlockControl';
import { AccuracyTab } from './prep/AccuracyTab';
import type { AccuracyResult } from './prep/AccuracyTab';
import { BlockEditTab } from './prep/BlockEditTab';
import { BlockExtrasEditor } from './prep/BlockExtrasEditor';
import { ContextVocabEditor } from './prep/ContextVocabEditor';
import { FeedbackNote } from './prep/FeedbackNote';

export type PrepTabId = 'vocab' | 'expressions' | 'edit' | 'accuracy';

const PREP_TABS: ReadonlyArray<{ id: PrepTabId; label: string }> = [
  { id: 'vocab', label: '重点词汇' },
  { id: 'expressions', label: '短语与结构' },
  { id: 'edit', label: '正文与题目编辑' },
  { id: 'accuracy', label: '批量得分率' },
];

const TAB_BASE =
  'rounded-md px-3 py-1.5 text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400';
const TAB_SELECTED = 'bg-white text-slate-900 shadow-sm';
const TAB_IDLE = 'text-slate-600 hover:bg-white/60';

export interface PrepPanelProps {
  material: Material;
  block: Block | undefined;
  plugin: BlockPlugin<BlockType> | undefined;
  /** Persists the whole block (used by the edit and extras tabs). */
  onSaveBlock: (nextBlock: Block) => Promise<SaveOutcome>;
  /** Persists the whole material with a replaced `contextVocab`; wired by the stage. */
  onSaveMaterial?: (next: Material) => Promise<SaveOutcome>;
  onApplyAccuracy: (text: string) => Promise<AccuracyOutcome>;
  /** Switches active block tab after inserting a new block in prep mode. */
  onSelectBlock?: (blockId: string) => void;
}

export function PrepPanel({
  material,
  block,
  plugin,
  onSaveBlock,
  onSaveMaterial,
  onApplyAccuracy,
  onSelectBlock,
}: PrepPanelProps): ReactNode {
  const [activeTab, setActiveTab] = useState<PrepTabId>('edit');

  // Block edit draft (kept here so leaving the edit tab does not discard it).
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Block | null>(null);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Accuracy draft/result (kept here so the pasted text survives tab switches).
  const [accuracyText, setAccuracyText] = useState('');
  const [applying, setApplying] = useState(false);
  const [accuracyResult, setAccuracyResult] = useState<AccuracyResult | null>(null);

  // Add-block feedback for prep mode.
  const [addingBlock, setAddingBlock] = useState(false);
  const [addBlockFeedback, setAddBlockFeedback] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  function handleOpenEditor(): void {
    if (block === undefined) return;
    setDraft(block);
    setEditError(null);
    setEditing(true);
  }

  function handleCancelEditor(): void {
    setEditing(false);
    setDraft(null);
    setEditError(null);
  }

  async function handleSaveEdit(): Promise<void> {
    if (draft === null || saving) return;
    setSaving(true);
    setEditError(null);
    const outcome = await onSaveBlock(draft);
    setSaving(false);
    if (outcome.ok) {
      setEditing(false);
      setDraft(null);
    } else {
      setEditError(outcome.message ?? '保存失败，请稍后重试');
    }
  }

  async function handleSaveMaterial(next: Material): Promise<SaveOutcome> {
    if (onSaveMaterial === undefined) {
      return { ok: false, message: '保存失败：当前页面未接入资料保存接口' };
    }
    return onSaveMaterial(next);
  }

  async function handleAddBlock(
    nextBlock: Block,
    position: InsertBlockPosition,
  ): Promise<void> {
    if (addingBlock || onSaveMaterial === undefined) return;
    setAddingBlock(true);
    setAddBlockFeedback(null);
    const nextBlocks =
      position === 'start' ? [nextBlock, ...material.blocks] : [...material.blocks, nextBlock];
    const outcome = await onSaveMaterial({ ...material, blocks: nextBlocks });
    setAddingBlock(false);
    if (outcome.ok) {
      setAddBlockFeedback({ ok: true, text: `已插入「${nextBlock.title}」模块` });
      onSelectBlock?.(nextBlock.id);
    } else {
      setAddBlockFeedback({ ok: false, text: outcome.message || '插入模块失败，请稍后重试' });
    }
  }

  async function handleApplyAccuracy(): Promise<void> {
    if (applying) return;
    setApplying(true);
    setAccuracyResult(null);
    const outcome = await onApplyAccuracy(accuracyText);
    setApplying(false);
    setAccuracyResult({ ok: outcome.ok, message: outcome.message });
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (offset === 0) return;
    event.preventDefault();
    const current = PREP_TABS.findIndex((tab) => tab.id === activeTab);
    const next = PREP_TABS[(current + offset + PREP_TABS.length) % PREP_TABS.length];
    if (next === undefined) return;
    setActiveTab(next.id);
    document.getElementById(`prep-tab-${next.id}`)?.focus();
  }

  function renderActivePanel(): ReactNode {
    if (activeTab === 'vocab') {
      return <ContextVocabEditor material={material} onSave={handleSaveMaterial} />;
    }
    if (block === undefined) {
      return (
        <p data-testid="prep-empty" className="text-sm text-slate-600">
          当前资料没有题块，无需快校。
        </p>
      );
    }
    if (activeTab === 'expressions') {
      return <BlockExtrasEditor block={block} onSave={onSaveBlock} />;
    }
    if (activeTab === 'edit') {
      return (
        <BlockEditTab
          plugin={plugin}
          editing={editing}
          draft={draft}
          saving={saving}
          error={editError}
          onOpen={handleOpenEditor}
          onCancel={handleCancelEditor}
          onDraftChange={setDraft}
          onSave={() => {
            void handleSaveEdit();
          }}
        />
      );
    }
    return (
      <AccuracyTab
        text={accuracyText}
        applying={applying}
        result={accuracyResult}
        onTextChange={setAccuracyText}
        onApply={() => {
          void handleApplyAccuracy();
        }}
      />
    );
  }

  return (
    <section
      data-testid="prep-toolbar"
      data-material-id={material.id}
      data-block-id={block?.id ?? ''}
      className="mb-4 w-full max-w-none rounded-xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-amber-200 px-2 py-0.5 text-xs font-semibold text-amber-900">
            备课态
          </span>
          <h2 className="text-sm font-semibold text-slate-800">备课工作台</h2>
          <span className="text-xs text-slate-500">
            重点词汇 · 短语与结构 · 正文与题目编辑 · 批量得分率
          </span>
        </div>
        {onSaveMaterial !== undefined ? (
          <AddBlockControl
            existingIds={material.blocks.map((item) => item.id)}
            onAdd={(newBlock, pos) => {
              void handleAddBlock(newBlock, pos);
            }}
            disabled={addingBlock}
            buttonLabel={addingBlock ? '插入中…' : '插入题型模块'}
          />
        ) : null}
      </div>

      {addBlockFeedback !== null ? (
        <div className="mb-2">
          <FeedbackNote
            tone={addBlockFeedback.ok ? 'success' : 'error'}
            testId="prep-add-block-feedback"
            text={addBlockFeedback.text}
          />
        </div>
      ) : null}

      <div
        role="tablist"
        aria-label="备课工具"
        className="mb-3 flex flex-wrap gap-1 rounded-lg bg-amber-100/70 p-1"
      >
        {PREP_TABS.map((tab) => {
          const selected = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              id={`prep-tab-${tab.id}`}
              type="button"
              role="tab"
              data-testid={`prep-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`prep-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={handleTabKeyDown}
              className={`${TAB_BASE} ${selected ? TAB_SELECTED : TAB_IDLE}`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div
        id={`prep-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`prep-tab-${activeTab}`}
        data-testid={`prep-panel-${activeTab}`}
      >
        {renderActivePanel()}
      </div>
    </section>
  );
}
