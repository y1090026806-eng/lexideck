import type { ReactNode } from 'react';
import { getKnowledgeTagLabel } from '../shared/labels';
import {
  addDistractor,
  nextDistractorLabel,
  patchAnalysis,
  patchAnswer,
  patchDistractorReason,
  patchOptionText,
  patchQuestion,
  removeDistractor,
} from './edit-helpers';
import type { ReadingMcqBlock, ReadingQuestion } from './types';

const TEXT_INPUT_CLASS =
  'w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 focus:border-sky-400 focus:outline-none';
const TEXTAREA_CLASS =
  'mt-0.5 w-full resize-y rounded-md border border-slate-300 bg-white px-2 py-1 text-sm leading-snug text-slate-900 focus:border-sky-400 focus:outline-none';
const SMALL_BUTTON_CLASS =
  'rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40';

/** Option labels plus the current answer when it is not one of the options. */
function answerChoices(question: ReadingQuestion): string[] {
  const labels = question.options.map((option) => option.label);
  if (question.answer !== '' && !labels.includes(question.answer)) {
    return [...labels, question.answer];
  }
  return labels;
}

export interface EditQuestionCardProps {
  block: ReadingMcqBlock;
  question: ReadingQuestion;
  onChange: (next: ReadingMcqBlock) => void;
}

/**
 * Editable fields of one reading question: stem, option texts, answer label,
 * whyCorrect, distractor reasons (add/remove) and takeaway. Every change is
 * routed through immutable helpers, so the original block is never mutated and
 * ids / labels / anchors / knowledge tags survive.
 */
export function EditQuestionCard({ block, question, onChange }: EditQuestionCardProps): ReactNode {
  const { analysis } = question;
  const nextLabel = nextDistractorLabel(question);
  const heading = `第 ${question.number} 题`;

  return (
    <article
      data-testid={`edit-question-${question.id}`}
      className="rounded-lg border border-slate-200 bg-white p-2.5"
    >
      <header className="flex flex-wrap items-center gap-2">
        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-slate-900 px-1.5 text-[11px] font-semibold text-white">
          {question.number}
        </span>
        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
          {getKnowledgeTagLabel(question.knowledgeTag)}
        </span>
        <span className="text-[11px] text-slate-400">题号、标签与原文依据由导入数据决定</span>
      </header>

      <label className="mt-2 block text-xs text-slate-600">
        <span>题干（{heading}）</span>
        <textarea
          data-testid={`edit-stem-${question.id}`}
          value={question.stem}
          rows={2}
          onChange={(event) =>
            onChange(
              patchQuestion(block, question.id, (current) => ({
                ...current,
                stem: event.target.value,
              })),
            )
          }
          className={TEXTAREA_CLASS}
        />
      </label>

      <fieldset className="mt-2">
        <legend className="text-xs text-slate-600">选项文本（{heading}）</legend>
        <div className="mt-1 space-y-1">
          {question.options.map((option) => (
            <label key={option.label} className="flex items-center gap-1.5 text-xs text-slate-600">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 font-semibold text-slate-600">
                {option.label}
              </span>
              <input
                type="text"
                data-testid={`edit-option-${question.id}-${option.label}`}
                value={option.text}
                onChange={(event) =>
                  onChange(patchOptionText(block, question.id, option.label, event.target.value))
                }
                className={TEXT_INPUT_CLASS}
              />
            </label>
          ))}
        </div>
      </fieldset>

      <label className="mt-2 flex items-center gap-2 text-xs text-slate-600">
        <span>正确答案（{heading}）</span>
        <select
          data-testid={`edit-answer-${question.id}`}
          value={question.answer}
          onChange={(event) => onChange(patchAnswer(block, question.id, event.target.value))}
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 focus:border-sky-400 focus:outline-none"
        >
          {answerChoices(question).map((label) => (
            <option key={label} value={label}>
              {label}
            </option>
          ))}
        </select>
      </label>

      <label className="mt-2 block text-xs text-slate-600">
        <span>正确理由（{heading}）</span>
        <textarea
          data-testid={`edit-whyCorrect-${question.id}`}
          value={analysis.whyCorrect}
          rows={2}
          onChange={(event) =>
            onChange(patchAnalysis(block, question.id, { whyCorrect: event.target.value }))
          }
          className={TEXTAREA_CLASS}
        />
      </label>

      <div className="mt-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-slate-600">干扰项拆解（{heading}）</span>
          <button
            type="button"
            data-testid={`add-distractor-${question.id}`}
            disabled={nextLabel === null}
            onClick={() => onChange(addDistractor(block, question.id))}
            className={SMALL_BUTTON_CLASS}
          >
            ＋ 添加干扰项
          </button>
        </div>
        {analysis.distractors.length === 0 ? (
          <p className="mt-1 text-[11px] text-slate-400">暂无干扰项拆解，点击右上角添加。</p>
        ) : (
          <div className="mt-1 space-y-1">
            {analysis.distractors.map((item) => (
              <div key={item.label} className="flex items-center gap-1.5">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 text-xs font-semibold text-slate-600">
                  {item.label}
                </span>
                <input
                  type="text"
                  aria-label={`${heading}干扰项 ${item.label} 拆解`}
                  data-testid={`edit-distractor-${question.id}-${item.label}`}
                  value={item.reason}
                  onChange={(event) =>
                    onChange(
                      patchDistractorReason(block, question.id, item.label, event.target.value),
                    )
                  }
                  className={TEXT_INPUT_CLASS}
                />
                <button
                  type="button"
                  aria-label={`删除${heading}干扰项 ${item.label}`}
                  data-testid={`remove-distractor-${question.id}-${item.label}`}
                  onClick={() => onChange(removeDistractor(block, question.id, item.label))}
                  className={SMALL_BUTTON_CLASS}
                >
                  删除
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <label className="mt-2 block text-xs text-slate-600">
        <span>解题规律（{heading}，可留空）</span>
        <textarea
          data-testid={`edit-takeaway-${question.id}`}
          value={analysis.takeaway ?? ''}
          rows={2}
          onChange={(event) =>
            onChange(patchAnalysis(block, question.id, { takeaway: event.target.value }))
          }
          className={TEXTAREA_CLASS}
        />
      </label>
    </article>
  );
}
