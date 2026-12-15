import type { ReactNode } from 'react';
import type { ChoiceBlank, InlineChoiceBlock } from '../types';
import {
  updateChoiceAnswer,
  updateChoiceClue,
  updateChoiceOption,
} from './edit-helpers';
import { FIELD_CLASS, ITEM_CLASS, LABEL_CLASS } from './field-styles';

export interface ChoiceEditBlankProps {
  block: InlineChoiceBlock;
  blank: ChoiceBlank;
  onChange: (next: InlineChoiceBlock) => void;
}

/**
 * QuickEdit card for one inline-choice blank: the option texts / zh glosses,
 * the answer letter and the clue. Field ids are scoped by blank id so several
 * blanks can be edited on the same page without label collisions.
 */
export function ChoiceEditBlank({ block, blank, onChange }: ChoiceEditBlankProps): ReactNode {
  const emit = (next: InlineChoiceBlock): void => onChange(next);
  const labels = blank.options.map((option) => option.label).join(' / ');

  return (
    <div
      data-testid={`choice-edit-blank-${blank.id}`}
      data-blank-id={blank.id}
      data-blank-number={blank.number}
      className={ITEM_CLASS}
    >
      <p
        data-testid={`choice-edit-blank-number-${blank.id}`}
        className="m-0 text-xs font-semibold text-slate-700"
      >
        第 {blank.number} 空（选项 {labels}）
      </p>

      <div className="grid gap-1.5 sm:grid-cols-2">
        {blank.options.map((option) => (
          <div
            key={option.label}
            data-testid={`choice-edit-option-${blank.id}-${option.label}`}
            data-option-label={option.label}
            className="space-y-1.5 rounded border border-slate-200 bg-white p-2"
          >
            <div className="flex items-center gap-1.5">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-800 text-[11px] font-semibold text-white">
                {option.label}
              </span>
              <span className="text-xs font-semibold text-slate-500">
                选项 {option.label}
              </span>
            </div>
            <div>
              <label
                htmlFor={`choice-edit-option-text-${blank.id}-${option.label}`}
                className={LABEL_CLASS}
              >
                选项 {option.label} · 英文
              </label>
              <textarea
                id={`choice-edit-option-text-${blank.id}-${option.label}`}
                data-testid={`choice-edit-option-text-${blank.id}-${option.label}`}
                data-field="option-text"
                data-blank-id={blank.id}
                data-option-label={option.label}
                rows={2}
                value={option.text}
                className={FIELD_CLASS}
                onChange={(event) =>
                  emit(
                    updateChoiceOption(block, blank.id, option.label, {
                      text: event.target.value,
                    }),
                  )
                }
              />
            </div>
            <div>
              <label
                htmlFor={`choice-edit-option-zh-${blank.id}-${option.label}`}
                className={LABEL_CLASS}
              >
                选项 {option.label} · 中文
              </label>
              <input
                id={`choice-edit-option-zh-${blank.id}-${option.label}`}
                data-testid={`choice-edit-option-zh-${blank.id}-${option.label}`}
                data-field="option-zh"
                data-blank-id={blank.id}
                data-option-label={option.label}
                type="text"
                value={option.zh ?? ''}
                placeholder="中文释义（可选）"
                className={FIELD_CLASS}
                onChange={(event) =>
                  emit(
                    updateChoiceOption(block, blank.id, option.label, {
                      zh: event.target.value,
                    }),
                  )
                }
              />
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-1.5 sm:grid-cols-[8rem_minmax(0,1fr)]">
        <div>
          <label
            htmlFor={`choice-edit-answer-${blank.id}`}
            className={LABEL_CLASS}
          >
            答案（选项字母）
          </label>
          <input
            id={`choice-edit-answer-${blank.id}`}
            data-testid={`choice-edit-answer-${blank.id}`}
            data-field="answer"
            data-blank-id={blank.id}
            type="text"
            value={blank.answer}
            placeholder="如 B"
            aria-label="答案"
            className={FIELD_CLASS}
            onChange={(event) =>
              emit(updateChoiceAnswer(block, blank.id, event.target.value))
            }
          />
        </div>
        <div>
          <label htmlFor={`choice-edit-clue-${blank.id}`} className={LABEL_CLASS}>
            线索
          </label>
          <textarea
            id={`choice-edit-clue-${blank.id}`}
            data-testid={`choice-edit-clue-${blank.id}`}
            data-field="clue"
            data-blank-id={blank.id}
            rows={2}
            value={blank.clue}
            placeholder="解题依据 / 上下文线索"
            className={FIELD_CLASS}
            onChange={(event) =>
              emit(updateChoiceClue(block, blank.id, event.target.value))
            }
          />
        </div>
      </div>
    </div>
  );
}
