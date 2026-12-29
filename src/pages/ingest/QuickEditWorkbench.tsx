import { useState } from 'react';
import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Eye, Save } from 'lucide-react';
import { useStorage } from '../../app/storage-context';
import { useAppStore } from '../../app/useAppStore';
import type { Block, Material } from '../../core/schema';
import { AddBlockControl } from '../shared/AddBlockControl';
import type { InsertBlockPosition } from '../shared/AddBlockControl';
import { BlockEditSlot } from './BlockEditSlot';
import { ContextVocabEditor } from './ContextVocabEditor';
import { MaterialMetaFields } from './MaterialMetaFields';
import { nextUpdatedAt, validateMaterialDraft } from './utils';
import type { FieldIssue } from './utils';

export interface QuickEditWorkbenchProps {
  initialMaterial: Material;
  warnings: readonly string[];
  origin: 'ai' | 'quick';
  /** Called after a successful save (or cancel) so the parent can close the workbench. */
  onFinished: () => void;
}

interface SaveError {
  summary: string;
  issues: FieldIssue[];
}

const ORIGIN_LABELS: Record<'ai' | 'quick', string> = {
  ai: 'AI 解析草稿',
  quick: '极速贴文草稿',
};

const PRIMARY_BUTTON =
  'inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50';
const SECONDARY_BUTTON =
  'inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

export function QuickEditWorkbench({
  initialMaterial,
  warnings,
  origin,
  onFinished,
}: QuickEditWorkbenchProps): ReactNode {
  const storage = useStorage();
  const upsertMaterial = useAppStore((state) => state.upsertMaterial);
  const openMaterial = useAppStore((state) => state.openMaterial);
  const openLibrary = useAppStore((state) => state.openLibrary);
  const [material, setMaterial] = useState<Material>(initialMaterial);
  const [saveError, setSaveError] = useState<SaveError | null>(null);
  const [saving, setSaving] = useState<'teach' | 'library' | null>(null);

  const update = (patch: Partial<Material>): void => {
    setMaterial((previous) => ({ ...previous, ...patch }));
    setSaveError(null);
  };

  const updateBlock = (index: number, nextBlock: Block): void => {
    update({ blocks: material.blocks.map((block, i) => (i === index ? nextBlock : block)) });
  };

  const handleAddBlock = (nextBlock: Block, position: InsertBlockPosition): void => {
    const blocks =
      position === 'start' ? [nextBlock, ...material.blocks] : [...material.blocks, nextBlock];
    update({ blocks });
  };

  const handleMoveBlock = (index: number, delta: -1 | 1): void => {
    const target = index + delta;
    if (target < 0 || target >= material.blocks.length) return;
    const blocks = [...material.blocks];
    const current = blocks[index];
    const neighbor = blocks[target];
    if (current === undefined || neighbor === undefined) return;
    blocks[index] = neighbor;
    blocks[target] = current;
    update({ blocks });
  };

  const handleRemoveBlock = (index: number): void => {
    update({ blocks: material.blocks.filter((_, i) => i !== index) });
  };

  const persist = async (mode: 'teach' | 'library'): Promise<void> => {
    if (saving !== null) return;
    const checked = validateMaterialDraft(material);
    if (checked.material === null) {
      setSaveError({ summary: '保存失败：请先修正以下问题。', issues: checked.issues });
      return;
    }
    const next: Material = { ...checked.material, updatedAt: nextUpdatedAt(checked.material) };
    setSaving(mode);
    setSaveError(null);
    try {
      await storage.saveMaterial(next);
      upsertMaterial(next);
      setMaterial(next);
      if (mode === 'teach') {
        openMaterial(next.id);
      } else {
        openLibrary();
      }
      onFinished();
    } catch (cause) {
      setSaveError({
        summary: `保存失败：${cause instanceof Error ? cause.message : String(cause)}`,
        issues: [],
      });
    } finally {
      setSaving(null);
    }
  };

  const handleCancel = (): void => {
    openLibrary();
    onFinished();
  };

  const busy = saving !== null;

  return (
    <section data-testid="quick-edit" aria-label="1 分钟快校台" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900">1 分钟快校台</h2>
            <span
              data-testid="quick-origin"
              className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700 ring-1 ring-sky-200"
            >
              {ORIGIN_LABELS[origin]}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            核对标题、语境词汇与积木内容；保存后即可开始讲评。未注册题型会原样保留为只读。
          </p>
        </div>
      </div>

      <section
        data-testid="warnings"
        role="status"
        aria-live="polite"
        className={
          warnings.length === 0
            ? 'rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3'
            : 'rounded-lg border border-amber-200 bg-amber-50 px-4 py-3'
        }
      >
        {warnings.length === 0 ? (
          <p data-testid="warnings-empty" className="flex items-center gap-2 text-sm text-emerald-700">
            <CheckCircle2 size={16} aria-hidden="true" />
            未发现需要额外核对的问题。
          </p>
        ) : (
          <>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-800">
              <AlertTriangle size={16} aria-hidden="true" />
              需要核对（{warnings.length}）
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900">
              {warnings.map((warning, index) => (
                <li key={`${index}-${warning}`} data-testid={`warning-${index}`}>
                  {warning}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <MaterialMetaFields
        title={material.title}
        sourceType={material.sourceType}
        tags={material.tags}
        onTitleChange={(title) => update({ title })}
        onSourceTypeChange={(sourceType) => update({ sourceType })}
        onTagsChange={(tags) => update({ tags })}
      />

      <ContextVocabEditor
        items={material.contextVocab}
        onChange={(contextVocab) => update({ contextVocab })}
      />

      <section data-testid="blocks-editor" aria-label="题型积木编辑" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-800">题型积木（{material.blocks.length}）</h3>
            <p className="text-xs text-slate-500">由题型插件注册中心动态渲染，不在页面内硬编码题型。</p>
          </div>
          <AddBlockControl
            existingIds={material.blocks.map((block) => block.id)}
            onAdd={handleAddBlock}
            disabled={busy}
          />
        </div>
        {material.blocks.length === 0 ? (
          <p
            data-testid="blocks-empty"
            className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500"
          >
            该资料暂无积木。
          </p>
        ) : (
          material.blocks.map((block, index) => (
            <BlockEditSlot
              key={block.id}
              block={block}
              index={index}
              total={material.blocks.length}
              onChange={(next) => updateBlock(index, next)}
              onMoveUp={() => handleMoveBlock(index, -1)}
              onMoveDown={() => handleMoveBlock(index, 1)}
              onRemove={() => handleRemoveBlock(index)}
            />
          ))
        )}
      </section>

      {saveError !== null ? (
        <div
          data-testid="save-error"
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <p className="flex items-center gap-2 font-semibold">
            <AlertTriangle size={16} aria-hidden="true" />
            {saveError.summary}
          </p>
          {saveError.issues.length > 0 ? (
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {saveError.issues.map((issue, index) => (
                <li key={`${issue.path}-${index}`} data-testid={`save-error-item-${index}`}>
                  {issue.path === '' || issue.path === '(root)'
                    ? issue.message
                    : `${issue.path}：${issue.message}`}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4">
        <button
          type="button"
          data-testid="quick-cancel"
          disabled={busy}
          onClick={handleCancel}
          className={SECONDARY_BUTTON}
        >
          <Eye size={16} aria-hidden="true" />
          返回资料库（不保存）
        </button>
        <button
          type="button"
          data-testid="save-only"
          disabled={busy}
          onClick={() => void persist('library')}
          className={SECONDARY_BUTTON}
        >
          {saving === 'library' ? '保存中…' : '仅保存到资料库'}
        </button>
        <button
          type="button"
          data-testid="save-and-teach"
          disabled={busy}
          onClick={() => void persist('teach')}
          className={PRIMARY_BUTTON}
        >
          <Save size={16} aria-hidden="true" />
          {saving === 'teach' ? '保存中…' : '保存并开始讲评'}
        </button>
      </div>
    </section>
  );
}
