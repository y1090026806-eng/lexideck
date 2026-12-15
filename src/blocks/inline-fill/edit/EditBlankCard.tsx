import type { ReactNode } from 'react';
import { getKnowledgeTagLabel } from '../../shared';
import type { InlineFillBlank } from '../display';

export interface EditBlankCardProps {
  blank: InlineFillBlank;
  onHintChange: (value: string) => void;
  onAnalysisChange: (value: string) => void;
  onAnswerChange: (answerIndex: number, value: string) => void;
  onAddAnswer: () => void;
  onRemoveAnswer: (answerIndex: number) => void;
}

const INPUT_CLASS =
  'w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-300';
const LABEL_CLASS = 'block space-y-1 text-xs font-medium text-slate-600';

/**
 * QuickEdit form for one blank: hint, accepted answers (add/remove, primary
 * answer can never be deleted), and analysis. The knowledge tag and blank
 * number/id are read-only here and always preserved by the update helpers.
 */
export function EditBlankCard({
  blank,
  onHintChange,
  onAnalysisChange,
  onAnswerChange,
  onAddAnswer,
  onRemoveAnswer,
}: EditBlankCardProps): ReactNode {
  // Schema allows an empty acceptedAnswers array; show one primary slot so the
  // author can always type an answer (updateAcceptedAnswer materializes it).
  const answers = blank.acceptedAnswers.length > 0 ? blank.acceptedAnswers : [''];
  return (
    <article
      data-testid={`fill-edit-blank-${blank.id}`}
      data-blank-id={blank.id}
      className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3"
    >
      <header className="flex flex-wrap items-center gap-2">
        <span className="inline-flex min-w-[1.5rem] items-center justify-center rounded-full bg-slate-700 px-1 text-[11px] font-semibold leading-4 text-white">
          {blank.number}
        </span>
        <span className="text-sm font-medium text-slate-800">第 {blank.number} 题</span>
        <span
          data-testid={`fill-edit-tag-${blank.id}`}
          className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700"
        >
          {getKnowledgeTagLabel(blank.knowledgeTag)}
        </span>
        <span className="ml-auto text-[11px] text-slate-400">id: {blank.id}</span>
      </header>

      <label className={LABEL_CLASS}>
        <span>提示（hint，渲染为括号提示；留空则不显示）</span>
        <input
          type="text"
          data-testid={`fill-edit-hint-${blank.id}`}
          aria-label={`第 ${blank.number} 题提示`}
          value={blank.hint ?? ''}
          onChange={(event) => onHintChange(event.target.value)}
          placeholder="如 be / walk"
          className={INPUT_CLASS}
        />
      </label>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600">
            可接受答案（首个为主答案，批改时任一匹配即正确）
          </span>
          <button
            type="button"
            data-testid={`fill-edit-add-answer-${blank.id}`}
            onClick={onAddAnswer}
            className="inline-flex items-center rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 transition-colors hover:border-emerald-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            + 添加答案
          </button>
        </div>
        <div className="space-y-1.5">
          {answers.map((answer, index) => {
            const removable = blank.acceptedAnswers.length > 1;
            return (
              <div key={`${blank.id}-answer-${index}`} className="flex items-center gap-1.5">
                <span className="w-12 shrink-0 text-[11px] text-slate-400">
                  {index === 0 ? '主答案' : `备选 ${index}`}
                </span>
                <input
                  type="text"
                  data-testid={`fill-edit-answer-${blank.id}-${index}`}
                  aria-label={`第 ${blank.number} 题答案 ${index + 1}`}
                  value={answer}
                  onChange={(event) => onAnswerChange(index, event.target.value)}
                  placeholder={index === 0 ? '主答案' : '备选答案'}
                  className={INPUT_CLASS}
                />
                <button
                  type="button"
                  data-testid={`fill-edit-remove-answer-${blank.id}-${index}`}
                  onClick={() => onRemoveAnswer(index)}
                  disabled={!removable}
                  title={removable ? '删除该答案' : '至少保留一个主答案'}
                  aria-label={`删除第 ${blank.number} 题答案 ${index + 1}`}
                  className="shrink-0 rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-600 transition-colors hover:border-rose-400 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  删除
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <label className={LABEL_CLASS}>
        <span>解析</span>
        <textarea
          data-testid={`fill-edit-analysis-${blank.id}`}
          aria-label={`第 ${blank.number} 题解析`}
          value={blank.analysis}
          onChange={(event) => onAnalysisChange(event.target.value)}
          rows={2}
          placeholder="讲解考点与判断依据"
          className={`${INPUT_CLASS} resize-y leading-5`}
        />
      </label>
    </article>
  );
}
