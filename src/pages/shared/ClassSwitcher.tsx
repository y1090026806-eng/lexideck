import { useState } from 'react';
import type { ReactNode } from 'react';
import { CURRENT_SCHEMA_VERSION } from '../../core/schema';
import type { ClassProfile } from '../../core/schema';
import { useStorage } from '../../app/storage-context';
import { useAppStore } from '../../app/useAppStore';

const GRADE_OPTIONS = ['高一', '高二', '高三', '其他'] as const;

function createClassId(): string {
  return `class-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface ClassSwitcherProps {
  /** Show the inline "新建班级" shortcut (Library top bar). */
  allowCreate?: boolean;
  selectTestId?: string;
  className?: string;
}

/**
 * Current-class selector shared by the Library and Teach top bars.
 *
 * The optional inline creator writes through `IStorageAdapter` (never Dexie)
 * and switches the active class immediately.
 */
export function ClassSwitcher({
  allowCreate = false,
  selectTestId = 'class-select',
  className,
}: ClassSwitcherProps): ReactNode {
  const storage = useStorage();
  const classes = useAppStore((state) => state.classes);
  const currentClassId = useAppStore((state) => state.currentClassId);
  const setCurrentClassId = useAppStore((state) => state.setCurrentClassId);
  const addClass = useAppStore((state) => state.addClass);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [grade, setGrade] = useState<string>('高一');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (): Promise<void> => {
    const trimmed = name.trim();
    if (trimmed === '') {
      setError('请输入班级名称');
      return;
    }
    setSaving(true);
    setError(null);
    const now = Date.now();
    const profile: ClassProfile = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id: createClassId(),
      name: trimmed,
      grade,
      createdAt: now,
    };
    try {
      await storage.saveClass(profile);
      addClass(profile);
      setName('');
      setGrade('高一');
      setOpen(false);
    } catch (cause) {
      setError(`创建班级失败：${cause instanceof Error ? cause.message : String(cause)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={['flex flex-wrap items-center gap-2', className ?? ''].join(' ').trim()}>
      <label className="flex items-center gap-1.5 text-sm text-slate-600">
        <span className="whitespace-nowrap">当前班级</span>
        <select
          data-testid={selectTestId}
          aria-label="当前班级"
          value={currentClassId ?? ''}
          disabled={classes.length === 0}
          onChange={(event) => setCurrentClassId(event.target.value)}
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          {classes.length === 0 ? <option value="">暂无班级</option> : null}
          {classes.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      {allowCreate ? (
        <button
          type="button"
          data-testid="new-class-button"
          onClick={() => {
            setOpen((value) => !value);
            setError(null);
          }}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          新建班级
        </button>
      ) : null}
      {allowCreate && open ? (
        <form
          data-testid="new-class-form"
          className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            void handleCreate();
          }}
        >
          <input
            data-testid="new-class-name"
            aria-label="班级名称"
            placeholder="如：高一(3)班"
            value={name}
            autoFocus
            onChange={(event) => setName(event.target.value)}
            className="w-32 rounded border border-slate-300 bg-white px-2 py-1 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          />
          <select
            data-testid="new-class-grade"
            aria-label="年级"
            value={grade}
            onChange={(event) => setGrade(event.target.value)}
            className="rounded border border-slate-300 bg-white px-1.5 py-1 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            {GRADE_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <button
            type="submit"
            data-testid="new-class-submit"
            disabled={saving}
            className="rounded bg-sky-600 px-2.5 py-1 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50"
          >
            {saving ? '创建中…' : '创建'}
          </button>
          <button
            type="button"
            data-testid="new-class-cancel"
            onClick={() => {
              setOpen(false);
              setError(null);
            }}
            className="rounded px-2 py-1 text-sm text-slate-500 hover:bg-slate-200"
          >
            取消
          </button>
          {error !== null ? (
            <span role="alert" data-testid="new-class-error" className="text-xs text-red-600">
              {error}
            </span>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
