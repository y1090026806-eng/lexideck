import type { ReactNode } from 'react';
import type { BlockEditProps } from '../../core/registry/block-plugin';
import {
  addAcceptedAnswer,
  removeAcceptedAnswer,
  updateAcceptedAnswer,
  updateBlankAnalysis,
  updateBlankHint,
  updateFillSubtitle,
  updateFillTitle,
  updateParagraphText,
} from './edit-utils';
import { EditBlankCard } from './edit/EditBlankCard';

const INPUT_CLASS =
  'w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-300';
const LABEL_CLASS = 'block space-y-1 text-xs font-medium text-slate-600';

/**
 * Prep-mode editor for inline-fill: title/subtitle, paragraph English + Chinese,
 * and per-blank hint / accepted answers / analysis. Every change produces a new
 * block through the immutable helpers in `edit-utils`, preserving all ids,
 * numbers, anchors, knowledge tags and extras.
 */
export function QuickEditView({ block, onChange }: BlockEditProps<'inline_fill'>): ReactNode {
  return (
    <section
      data-testid="fill-edit"
      data-block-id={block.id}
      className="space-y-3 text-slate-800"
    >
      <div className="grid gap-2 sm:grid-cols-2">
        <label className={LABEL_CLASS}>
          <span>标题</span>
          <input
            type="text"
            data-testid="fill-edit-title"
            value={block.title}
            onChange={(event) => onChange(updateFillTitle(block, event.target.value))}
            placeholder="语法填空标题"
            className={INPUT_CLASS}
          />
        </label>
        <label className={LABEL_CLASS}>
          <span>副标题（可选）</span>
          <input
            type="text"
            data-testid="fill-edit-subtitle"
            value={block.subtitle ?? ''}
            onChange={(event) => onChange(updateFillSubtitle(block, event.target.value))}
            placeholder="如：Unit 3 语法填空"
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <fieldset data-testid="fill-edit-paragraphs" className="space-y-2">
        <legend className="mb-1 text-xs font-semibold text-slate-600">
          段落（英文用 {'{{36}}'} 形式标注空位；中文翻译可选）
        </legend>
        {block.paragraphs.map((paragraph, index) => (
          <div
            key={paragraph.id}
            data-testid={`fill-edit-paragraph-${paragraph.id}`}
            data-paragraph-id={paragraph.id}
            className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-3"
          >
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span className="inline-flex min-w-[1.5rem] items-center justify-center rounded-full bg-slate-100 px-1 font-semibold text-slate-600">
                {index + 1}
              </span>
              <span>段落 id: {paragraph.id}</span>
            </div>
            <label className={LABEL_CLASS}>
              <span>英文（en，保留 {'{{题号}}'} 占位符）</span>
              <textarea
                data-testid={`fill-edit-paragraph-en-${paragraph.id}`}
                aria-label={`第 ${index + 1} 段英文`}
                value={paragraph.en}
                onChange={(event) =>
                  onChange(updateParagraphText(block, paragraph.id, 'en', event.target.value))
                }
                rows={2}
                className={`${INPUT_CLASS} resize-y leading-5`}
              />
            </label>
            <label className={LABEL_CLASS}>
              <span>中文翻译（zh，可选）</span>
              <textarea
                data-testid={`fill-edit-paragraph-zh-${paragraph.id}`}
                aria-label={`第 ${index + 1} 段中文翻译`}
                value={paragraph.zh ?? ''}
                onChange={(event) =>
                  onChange(updateParagraphText(block, paragraph.id, 'zh', event.target.value))
                }
                rows={1}
                className={`${INPUT_CLASS} resize-y leading-5`}
              />
            </label>
          </div>
        ))}
        {block.paragraphs.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-500">
            该积木没有段落。
          </p>
        ) : null}
      </fieldset>

      <fieldset data-testid="fill-edit-blanks" className="space-y-2">
        <legend className="mb-1 text-xs font-semibold text-slate-600">
          空位与答案（id、题号、知识点标签保持不变）
        </legend>
        {block.blanks.map((blank) => (
          <EditBlankCard
            key={blank.id}
            blank={blank}
            onHintChange={(value) => onChange(updateBlankHint(block, blank.id, value))}
            onAnalysisChange={(value) => onChange(updateBlankAnalysis(block, blank.id, value))}
            onAnswerChange={(index, value) =>
              onChange(updateAcceptedAnswer(block, blank.id, index, value))
            }
            onAddAnswer={() => onChange(addAcceptedAnswer(block, blank.id))}
            onRemoveAnswer={(index) =>
              onChange(removeAcceptedAnswer(block, blank.id, index))
            }
          />
        ))}
        {block.blanks.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-500">
            该积木没有空位。
          </p>
        ) : null}
      </fieldset>
    </section>
  );
}
