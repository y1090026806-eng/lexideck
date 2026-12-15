import type { ReactNode } from 'react';
import { patchParagraph } from './edit-helpers';
import type { ReadingMcqBlock } from './types';

const TEXTAREA_CLASS =
  'mt-0.5 w-full resize-y rounded-md border border-slate-300 bg-white px-2 py-1 text-sm leading-snug text-slate-900 focus:border-sky-400 focus:outline-none';

export interface EditParagraphsProps {
  block: ReadingMcqBlock;
  onChange: (next: ReadingMcqBlock) => void;
}

/** Editable English / Chinese text for every paragraph; anchors are preserved. */
export function EditParagraphs({ block, onChange }: EditParagraphsProps): ReactNode {
  return (
    <section aria-label="原文编辑" className="space-y-2">
      <h4 className="text-sm font-semibold text-slate-800">原文段落</h4>
      {block.paragraphs.length === 0 ? (
        <p className="text-xs text-slate-400">暂无段落。</p>
      ) : (
        block.paragraphs.map((paragraph, index) => (
          <div
            key={paragraph.id}
            data-testid={`edit-paragraph-${paragraph.id}`}
            className="rounded-lg border border-slate-200 bg-slate-50/60 p-2"
          >
            <div className="mb-1 text-xs font-medium text-slate-500">第 {index + 1} 段</div>
            <label className="block text-xs text-slate-600">
              <span>英文原文（第 {index + 1} 段）</span>
              <textarea
                data-testid={`edit-paragraph-en-${paragraph.id}`}
                value={paragraph.en}
                rows={3}
                onChange={(event) =>
                  onChange(patchParagraph(block, paragraph.id, { en: event.target.value }))
                }
                className={TEXTAREA_CLASS}
              />
            </label>
            <label className="mt-1.5 block text-xs text-slate-600">
              <span>中文翻译（第 {index + 1} 段，可留空）</span>
              <textarea
                data-testid={`edit-paragraph-zh-${paragraph.id}`}
                value={paragraph.zh ?? ''}
                rows={2}
                onChange={(event) =>
                  onChange(patchParagraph(block, paragraph.id, { zh: event.target.value }))
                }
                className={TEXTAREA_CLASS}
              />
            </label>
          </div>
        ))
      )}
    </section>
  );
}
