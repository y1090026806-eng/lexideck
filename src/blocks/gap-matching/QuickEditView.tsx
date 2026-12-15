import type { ReactNode } from 'react';
import type { BlockEditProps } from '../../core/registry/block-plugin';
import { KnowledgeTagSchema } from '../../core/schema';
import { getKnowledgeTagLabel } from '../shared';
import {
  updateBlockTitle,
  updateGap,
  updateOption,
  updateParagraph,
} from './edit-helpers';
import { SignalsInput } from './SignalsInput';

const FIELD_CLASS =
  'w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm text-slate-800 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-200';
const LABEL_CLASS = 'mb-1 block text-xs font-semibold text-slate-600';
const GROUP_CLASS = 'space-y-2 rounded-lg border border-slate-200 p-3';
const LEGEND_CLASS = 'px-1 text-xs font-semibold text-slate-600';
const ITEM_CLASS = 'space-y-1.5 rounded border border-slate-100 bg-slate-50/60 p-2';

/**
 * QuickEdit for gap-matching: title, paragraphs (en/zh), options (text/zh) and
 * per-gap answer / knowledgeTag / cohesionSignals / analysis. Every edit goes
 * through immutable helpers so ids, gap numbers and option labels survive.
 */
export function GapMatchingQuickEditView({
  block,
  onChange,
}: BlockEditProps<'gap_matching'>): ReactNode {
  const emit = (next: typeof block): void => onChange(next);

  return (
    <section data-testid="gap-edit" data-block-id={block.id} className="space-y-4">
      <div>
        <label htmlFor="gap-edit-title" className={LABEL_CLASS}>
          标题
        </label>
        <input
          id="gap-edit-title"
          data-testid="gap-edit-title"
          type="text"
          value={block.title}
          className={FIELD_CLASS}
          onChange={(event) => emit(updateBlockTitle(block, event.target.value))}
        />
      </div>

      <fieldset className={GROUP_CLASS}>
        <legend className={LEGEND_CLASS}>{'段落（英文用 {{36}} 形式标记空格）'}</legend>
        {block.paragraphs.map((paragraph) => (
          <div
            key={paragraph.id}
            data-testid={`gap-edit-paragraph-${paragraph.id}`}
            className={ITEM_CLASS}
          >
            <div>
              <label
                htmlFor={`gap-edit-paragraph-en-${paragraph.id}`}
                className={LABEL_CLASS}
              >
                段落 {paragraph.id} · 英文
              </label>
              <textarea
                id={`gap-edit-paragraph-en-${paragraph.id}`}
                data-testid={`gap-edit-paragraph-en-${paragraph.id}`}
                rows={3}
                value={paragraph.en}
                className={FIELD_CLASS}
                onChange={(event) =>
                  emit(updateParagraph(block, paragraph.id, { en: event.target.value }))
                }
              />
            </div>
            <div>
              <label
                htmlFor={`gap-edit-paragraph-zh-${paragraph.id}`}
                className={LABEL_CLASS}
              >
                段落 {paragraph.id} · 中文译文
              </label>
              <textarea
                id={`gap-edit-paragraph-zh-${paragraph.id}`}
                data-testid={`gap-edit-paragraph-zh-${paragraph.id}`}
                rows={2}
                value={paragraph.zh ?? ''}
                className={FIELD_CLASS}
                onChange={(event) =>
                  emit(updateParagraph(block, paragraph.id, { zh: event.target.value }))
                }
              />
            </div>
          </div>
        ))}
      </fieldset>

      <fieldset className={GROUP_CLASS}>
        <legend className={LEGEND_CLASS}>选项</legend>
        {block.options.map((option) => (
          <div
            key={option.label}
            data-testid={`gap-edit-option-${option.label}`}
            className={`${ITEM_CLASS} grid gap-1.5 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] sm:items-start`}
          >
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-800 text-xs font-semibold text-white">
              {option.label}
            </span>
            <div>
              <label
                htmlFor={`gap-edit-option-text-${option.label}`}
                className={LABEL_CLASS}
              >
                选项 {option.label} · 英文
              </label>
              <textarea
                id={`gap-edit-option-text-${option.label}`}
                data-testid={`gap-edit-option-text-${option.label}`}
                rows={2}
                value={option.text}
                className={FIELD_CLASS}
                onChange={(event) =>
                  emit(updateOption(block, option.label, { text: event.target.value }))
                }
              />
            </div>
            <div>
              <label
                htmlFor={`gap-edit-option-zh-${option.label}`}
                className={LABEL_CLASS}
              >
                选项 {option.label} · 中文
              </label>
              <textarea
                id={`gap-edit-option-zh-${option.label}`}
                data-testid={`gap-edit-option-zh-${option.label}`}
                rows={2}
                value={option.zh ?? ''}
                className={FIELD_CLASS}
                onChange={(event) =>
                  emit(updateOption(block, option.label, { zh: event.target.value }))
                }
              />
            </div>
          </div>
        ))}
      </fieldset>

      <fieldset className={GROUP_CLASS}>
        <legend className={LEGEND_CLASS}>题目（答案 / 衔接信号 / 分析）</legend>
        {block.gaps.map((gap) => (
          <div
            key={gap.id}
            data-testid={`gap-edit-gap-${gap.id}`}
            className={ITEM_CLASS}
          >
            <p className="m-0 text-xs font-semibold text-slate-700">第 {gap.number} 题</p>
            <div className="grid gap-1.5 sm:grid-cols-[8rem_minmax(0,1fr)]">
              <div>
                <label htmlFor={`gap-edit-answer-${gap.id}`} className={LABEL_CLASS}>
                  答案（选项字母）
                </label>
                <input
                  id={`gap-edit-answer-${gap.id}`}
                  data-testid={`gap-edit-answer-${gap.id}`}
                  type="text"
                  value={gap.answer}
                  placeholder="如 C"
                  className={FIELD_CLASS}
                  onChange={(event) =>
                    emit(updateGap(block, gap.id, { answer: event.target.value }))
                  }
                />
              </div>
              <div>
                <label htmlFor={`gap-edit-tag-${gap.id}`} className={LABEL_CLASS}>
                  考点标签
                </label>
                <select
                  id={`gap-edit-tag-${gap.id}`}
                  data-testid={`gap-edit-tag-${gap.id}`}
                  value={gap.knowledgeTag}
                  className={FIELD_CLASS}
                  onChange={(event) => {
                    const parsed = KnowledgeTagSchema.safeParse(event.target.value);
                    if (parsed.success) {
                      emit(updateGap(block, gap.id, { knowledgeTag: parsed.data }));
                    }
                  }}
                >
                  {KnowledgeTagSchema.options.map((tag) => (
                    <option key={tag} value={tag}>
                      {getKnowledgeTagLabel(tag)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor={`gap-edit-signals-${gap.id}`} className={LABEL_CLASS}>
                衔接信号（逗号分隔）
              </label>
              <SignalsInput
                id={`gap-edit-signals-${gap.id}`}
                value={gap.cohesionSignals}
                className={FIELD_CLASS}
                onChange={(next) =>
                  emit(updateGap(block, gap.id, { cohesionSignals: next }))
                }
              />
            </div>
            <div>
              <label htmlFor={`gap-edit-analysis-${gap.id}`} className={LABEL_CLASS}>
                衔接分析
              </label>
              <textarea
                id={`gap-edit-analysis-${gap.id}`}
                data-testid={`gap-edit-analysis-${gap.id}`}
                rows={2}
                value={gap.analysis}
                className={FIELD_CLASS}
                onChange={(event) =>
                  emit(updateGap(block, gap.id, { analysis: event.target.value }))
                }
              />
            </div>
          </div>
        ))}
      </fieldset>
    </section>
  );
}
