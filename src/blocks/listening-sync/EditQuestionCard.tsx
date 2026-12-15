import type { ChangeEvent, ReactNode } from 'react';
import type { KnowledgeTag } from '../../core/schema';
import { KNOWLEDGE_TAG_LABELS } from '../shared/labels';
import {
  KNOWLEDGE_TAG_OPTIONS,
  answerChoices,
  patchAnswer,
  patchEvidenceQuote,
  patchOptionText,
  patchQuestionAnalysis,
  patchQuestionNumber,
  patchQuestionStem,
  patchQuestionTag,
  removeQuestion,
} from './edit-helpers';
import type { ListeningQuestion, ListeningSyncBlock } from './types';

/**
 * One editable listening question: number, stem, A-D option texts, answer,
 * optional evidence quote, analysis and knowledge tag. Purely controlled:
 * every edit calls one `edit-helpers` function and hands the next block to
 * `onChange`. Test ids are documented on `QuickEditView`.
 */
export interface EditQuestionCardProps {
  block: ListeningSyncBlock;
  question: ListeningQuestion;
  onChange: (next: ListeningSyncBlock) => void;
}

const FIELD_CLASS =
  'w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none';
const LABEL_CLASS = 'flex flex-col gap-1 text-xs font-medium text-slate-500';
const SMALL_BUTTON_CLASS =
  'rounded-md border border-rose-200 bg-white px-2 py-1 text-xs text-rose-600 hover:bg-rose-50';

export function EditQuestionCard({
  block,
  question,
  onChange,
}: EditQuestionCardProps): ReactNode {
  const choices = answerChoices(question);
  return (
    <li
      data-testid={`listening-edit-question-${question.id}`}
      className="rounded-lg border border-slate-200 bg-slate-50/70 p-3"
    >
      <div className="flex flex-wrap items-start gap-2">
        <label className={`${LABEL_CLASS} w-16 shrink-0`}>
          题号
          <input
            type="text"
            data-testid={`listening-edit-question-number-${question.id}`}
            aria-label={`第 ${question.number} 题题号`}
            value={question.number}
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              onChange(patchQuestionNumber(block, question.id, event.target.value))
            }
            className={FIELD_CLASS}
          />
        </label>
        <label className={`${LABEL_CLASS} min-w-[14rem] flex-1`}>
          题干
          <textarea
            rows={2}
            data-testid={`listening-edit-question-stem-${question.id}`}
            aria-label={`第 ${question.number} 题题干`}
            value={question.stem}
            onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
              onChange(patchQuestionStem(block, question.id, event.target.value))
            }
            className={FIELD_CLASS}
          />
        </label>
        <label className={`${LABEL_CLASS} w-32 shrink-0`}>
          知识标签
          <select
            data-testid={`listening-edit-question-tag-${question.id}`}
            aria-label={`第 ${question.number} 题知识标签`}
            value={question.knowledgeTag}
            onChange={(event: ChangeEvent<HTMLSelectElement>) =>
              onChange(patchQuestionTag(block, question.id, event.target.value as KnowledgeTag))
            }
            className={FIELD_CLASS}
          >
            {KNOWLEDGE_TAG_OPTIONS.map((tag) => (
              <option key={tag} value={tag}>
                {KNOWLEDGE_TAG_LABELS[tag]}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          data-testid={`listening-edit-remove-question-${question.id}`}
          aria-label={`删除第 ${question.number} 题`}
          onClick={() => onChange(removeQuestion(block, question.id))}
          className={`${SMALL_BUTTON_CLASS} mt-5`}
        >
          删除题目
        </button>
      </div>

      <fieldset className="mt-3">
        <legend className="mb-1 text-xs font-medium text-slate-500">选项文本（A–D）</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {question.options.map((option, index) => (
            <label key={option.label} className="flex items-center gap-2">
              <span className="w-5 shrink-0 text-xs font-semibold text-slate-500">
                {option.label}.
              </span>
              <input
                type="text"
                data-testid={`listening-edit-question-option-${question.id}-${index}`}
                aria-label={`第 ${question.number} 题选项 ${option.label} 文本`}
                value={option.text}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                  onChange(patchOptionText(block, question.id, index, event.target.value))
                }
                className={FIELD_CLASS}
              />
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-3 grid gap-2 sm:grid-cols-[8rem_minmax(0,1fr)]">
        <label className={LABEL_CLASS}>
          正确答案
          <select
            data-testid={`listening-edit-question-answer-${question.id}`}
            aria-label={`第 ${question.number} 题正确答案`}
            value={question.answer}
            onChange={(event: ChangeEvent<HTMLSelectElement>) =>
              onChange(patchAnswer(block, question.id, event.target.value))
            }
            className={FIELD_CLASS}
          >
            {choices.map((choice) => (
              <option key={choice} value={choice}>
                {choice === '' ? '（未选择）' : choice}
              </option>
            ))}
          </select>
        </label>
        <label className={LABEL_CLASS}>
          原文依据（可选）
          <input
            type="text"
            data-testid={`listening-edit-question-evidence-${question.id}`}
            aria-label={`第 ${question.number} 题原文依据`}
            value={question.evidenceQuote ?? ''}
            placeholder="可选：原文依据句，用于讲评时证据定位"
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              onChange(patchEvidenceQuote(block, question.id, event.target.value))
            }
            className={FIELD_CLASS}
          />
        </label>
      </div>

      <label className={`${LABEL_CLASS} mt-2`}>
        解析
        <textarea
          rows={2}
          data-testid={`listening-edit-question-analysis-${question.id}`}
          aria-label={`第 ${question.number} 题解析`}
          value={question.analysis}
          placeholder="讲评时展示的解析要点"
          onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
            onChange(patchQuestionAnalysis(block, question.id, event.target.value))
          }
          className={FIELD_CLASS}
        />
      </label>
    </li>
  );
}
