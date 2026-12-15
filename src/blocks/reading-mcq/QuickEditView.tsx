import type { ReactNode } from 'react';
import type { BlockEditProps } from '../../core/registry/block-plugin';
import { EditParagraphs } from './EditParagraphs';
import { EditQuestionCard } from './EditQuestionCard';

const TITLE_INPUT_CLASS =
  'mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm font-medium text-slate-900 focus:border-sky-400 focus:outline-none';

/**
 * Prep-mode quick proofreading form. Fully controlled: every keystroke calls
 * `onChange(nextBlock)` with a new immutable block; the parent owns state.
 * Title, paragraph en/zh, stem, option texts, answer, analysis and distractors
 * are editable; ids, labels, anchors, tags and structure extras are preserved.
 */
export function ReadingQuickEditView({
  block,
  onChange,
}: BlockEditProps<'reading_mcq'>): ReactNode {
  return (
    <section data-testid="reading-edit" className="space-y-3">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold text-slate-900">快速校对 · 阅读理解</h3>
        <p className="text-xs text-slate-500">
          改动即时保存并同步到讲评与打印；题号、知识标签与原文依据锚点保持不变。
        </p>
      </header>

      <label className="block text-xs text-slate-600">
        <span>资料标题</span>
        <input
          type="text"
          data-testid="edit-title"
          value={block.title}
          onChange={(event) => onChange({ ...block, title: event.target.value })}
          className={TITLE_INPUT_CLASS}
        />
      </label>

      <EditParagraphs block={block} onChange={onChange} />

      <section aria-label="题目编辑" className="space-y-2">
        <h4 className="text-sm font-semibold text-slate-800">
          题目（{block.questions.length}）
        </h4>
        {block.questions.length === 0 ? (
          <p className="text-xs text-slate-400">暂无题目。</p>
        ) : (
          block.questions.map((question) => (
            <EditQuestionCard
              key={question.id}
              block={block}
              question={question}
              onChange={onChange}
            />
          ))
        )}
      </section>
    </section>
  );
}
