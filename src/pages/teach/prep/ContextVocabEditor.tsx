import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Plus, Save } from 'lucide-react';
import type { ContextVocabItem, Material } from '../../../core/schema';
import type { SaveOutcome } from '../stage-save-helpers';
import { FeedbackNote } from './FeedbackNote';
import {
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
} from './styles';
import { VocabRow } from './VocabRow';
import {
  applyVocabWord,
  emptyVocabDraft,
  serializeVocabDrafts,
  toContextVocabItem,
  toVocabDrafts,
  validateVocabDrafts,
  withVocabField,
} from './vocab-draft';
import type { VocabDraft, VocabTextField } from './vocab-draft';

export interface ContextVocabEditorProps {
  material: Material;
  /** Persist the whole material with the next `contextVocab` list. */
  onSave: (next: Material) => Promise<SaveOutcome>;
}

interface SaveFeedback {
  kind: 'feedback' | 'error';
  text: string;
}

/**
 * Prep-mode editor for `material.contextVocab`.
 *
 * Draft rows stay local (so leaving the tab and coming back keeps the list)
 * and are re-seeded from the material whenever the persisted list changes
 * while the editor is clean. Saving always sends the whole material object
 * with `contextVocab` replaced, never a partial patch.
 */
export function ContextVocabEditor({ material, onSave }: ContextVocabEditorProps) {
  const [drafts, setDrafts] = useState<VocabDraft[]>(() =>
    toVocabDrafts(material.contextVocab),
  );
  const [feedback, setFeedback] = useState<SaveFeedback | null>(null);
  const [saving, setSaving] = useState(false);
  const dirtyRef = useRef(false);
  const syncedRef = useRef(serializeVocabDrafts(toVocabDrafts(material.contextVocab)));

  useEffect(() => {
    if (dirtyRef.current) return;
    const incoming = toVocabDrafts(material.contextVocab);
    const signature = serializeVocabDrafts(incoming);
    if (signature === syncedRef.current) return;
    syncedRef.current = signature;
    setDrafts(incoming);
  }, [material.contextVocab]);

  function touch(): void {
    dirtyRef.current = true;
    setFeedback(null);
  }

  function updateWord(index: number, value: string): void {
    touch();
    setDrafts((prev) =>
      prev.map((row, i) => (i === index ? applyVocabWord(row, value) : row)),
    );
  }

  function updateText(index: number, field: VocabTextField, value: string): void {
    touch();
    setDrafts((prev) =>
      prev.map((row, i) => (i === index ? withVocabField(row, field, value) : row)),
    );
  }

  function updateFamiliar(index: number, value: boolean): void {
    touch();
    setDrafts((prev) =>
      prev.map((row, i) => (i === index ? { ...row, isFamiliarWordNewMeaning: value } : row)),
    );
  }

  function addRow(): void {
    touch();
    setDrafts((prev) => [...prev, emptyVocabDraft()]);
  }

  function removeRow(index: number): void {
    touch();
    setDrafts((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSave(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (saving) return;
    const issues = validateVocabDrafts(drafts);
    if (issues.length > 0) {
      setFeedback({ kind: 'error', text: `保存失败：${issues.join('；')}` });
      return;
    }
    const nextItems: ContextVocabItem[] = drafts.map(toContextVocabItem);
    const nextMaterial: Material = { ...material, contextVocab: nextItems };
    setSaving(true);
    setFeedback(null);
    try {
      const outcome = await onSave(nextMaterial);
      if (outcome.ok) {
        const normalized = toVocabDrafts(nextItems);
        syncedRef.current = serializeVocabDrafts(normalized);
        dirtyRef.current = false;
        setDrafts(normalized);
        setFeedback({ kind: 'feedback', text: outcome.message ?? '重点词汇已保存' });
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
    <section data-testid="context-vocab-editor" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-800">重点词汇</h3>
          <p className="text-xs text-slate-500">
            编辑本文语境下的重点词与熟词新义；保存后点词查义、旧词复现与打印讲义立即生效。
          </p>
        </div>
        <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700">
          {drafts.length} 条
        </span>
      </div>

      <form
        className="space-y-3"
        onSubmit={(event) => {
          void handleSave(event);
        }}
      >
        {drafts.length === 0 ? (
          <p
            data-testid="context-vocab-empty"
            className="rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-500"
          >
            还没有重点词汇。点击“新增词条”添加第一个词；单词与语境义为必填项。
          </p>
        ) : (
          <ul className="space-y-2">
            {drafts.map((draft, index) => (
              <VocabRow
                key={index}
                draft={draft}
                index={index}
                saving={saving}
                onWord={updateWord}
                onText={updateText}
                onFamiliar={updateFamiliar}
                onRemove={removeRow}
              />
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="add-context-vocab"
            onClick={addRow}
            disabled={saving}
            className={SECONDARY_BUTTON}
          >
            <Plus className="mr-1 inline h-4 w-4" aria-hidden="true" />
            新增词条
          </button>
          <button
            type="submit"
            data-testid="save-context-vocab"
            disabled={saving}
            className={PRIMARY_BUTTON}
          >
            <Save className="mr-1 inline h-4 w-4" aria-hidden="true" />
            {saving ? '保存中…' : '保存重点词汇'}
          </button>
        </div>

        {feedback !== null &&
          (feedback.kind === 'feedback' ? (
            <FeedbackNote
              tone="success"
              testId="context-vocab-save-feedback"
              text={feedback.text}
            />
          ) : (
            <FeedbackNote
              tone="error"
              testId="context-vocab-save-error"
              text={feedback.text}
            />
          ))}
      </form>
    </section>
  );
}
