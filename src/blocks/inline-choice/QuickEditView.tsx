import type { ReactNode } from 'react';
import type { BlockEditProps } from '../../core/registry/block-plugin';
import { ChoiceEditBlank } from './edit/ChoiceEditBlank';
import { updateChoiceParagraph, updateChoiceTitle } from './edit/edit-helpers';
import { FIELD_CLASS, ITEM_CLASS, LABEL_CLASS } from './edit/field-styles';

const GROUP_CLASS = 'space-y-2 rounded-lg border border-slate-200 p-3';
const LEGEND_CLASS = 'px-1 text-xs font-semibold text-slate-600';

/**
 * QuickEdit for inline-choice: title, paragraphs (en/zh) and, per blank, the
 * four option texts / zh glosses, the answer letter and the clue. Every edit
 * goes through immutable helpers so ids, blank numbers and option labels
 * survive; the parent's `onChange` receives the complete next block.
 */
export function InlineChoiceQuickEditView({
  block,
  onChange,
}: BlockEditProps<'inline_choice'>): ReactNode {
  const emit = (next: typeof block): void => onChange(next);

  return (
    <section data-testid="choice-edit" data-block-id={block.id} className="space-y-4">
      <div>
        <label htmlFor="choice-edit-title" className={LABEL_CLASS}>
          标题
        </label>
        <input
          id="choice-edit-title"
          data-testid="choice-edit-title"
          data-field="title"
          type="text"
          value={block.title}
          className={FIELD_CLASS}
          onChange={(event) => emit(updateChoiceTitle(block, event.target.value))}
        />
      </div>

      <fieldset className={GROUP_CLASS}>
        <legend className={LEGEND_CLASS}>{'段落（英文用 {{21}} 形式标记空位）'}</legend>
        {block.paragraphs.map((paragraph) => (
          <div
            key={paragraph.id}
            data-testid={`choice-edit-paragraph-${paragraph.id}`}
            data-paragraph-id={paragraph.id}
            className={ITEM_CLASS}
          >
            <div>
              <label
                htmlFor={`choice-edit-paragraph-en-${paragraph.id}`}
                className={LABEL_CLASS}
              >
                段落 {paragraph.id} · 英文
              </label>
              <textarea
                id={`choice-edit-paragraph-en-${paragraph.id}`}
                data-testid={`choice-edit-paragraph-en-${paragraph.id}`}
                data-field="paragraph-en"
                data-paragraph-id={paragraph.id}
                rows={3}
                value={paragraph.en}
                className={FIELD_CLASS}
                onChange={(event) =>
                  emit(updateChoiceParagraph(block, paragraph.id, { en: event.target.value }))
                }
              />
            </div>
            <div>
              <label
                htmlFor={`choice-edit-paragraph-zh-${paragraph.id}`}
                className={LABEL_CLASS}
              >
                段落 {paragraph.id} · 中文译文
              </label>
              <textarea
                id={`choice-edit-paragraph-zh-${paragraph.id}`}
                data-testid={`choice-edit-paragraph-zh-${paragraph.id}`}
                data-field="paragraph-zh"
                data-paragraph-id={paragraph.id}
                rows={2}
                value={paragraph.zh ?? ''}
                className={FIELD_CLASS}
                onChange={(event) =>
                  emit(updateChoiceParagraph(block, paragraph.id, { zh: event.target.value }))
                }
              />
            </div>
          </div>
        ))}
      </fieldset>

      <fieldset className={GROUP_CLASS}>
        <legend className={LEGEND_CLASS}>题目（选项 / 答案 / 线索）</legend>
        {block.blanks.map((blank) => (
          <ChoiceEditBlank
            key={blank.id}
            block={block}
            blank={blank}
            onChange={emit}
          />
        ))}
      </fieldset>
    </section>
  );
}
