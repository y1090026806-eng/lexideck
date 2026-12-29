import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { BlockTeachProps } from '../../core/registry';
import { ClickableText } from '../../shared/word-engine';
import {
  DifficultyRater,
  getKnowledgeTagLabel,
  isQuestionVisible,
  useScrollActiveIntoView,
} from '../shared';

interface DrillItemCardProps {
  blockId: string;
  item: BlockTeachProps<'sentence_drill'>['block']['items'][number];
  result: BlockTeachProps<'sentence_drill'>['questionResults'][string];
  active: boolean;
  answerVisible: boolean;
  onToggleReveal: (id: string) => void;
  onRateQuestion: BlockTeachProps<'sentence_drill'>['onRateQuestion'];
}

function DrillItemCard({
  blockId,
  item,
  result,
  active,
  answerVisible,
  onToggleReveal,
  onRateQuestion,
}: DrillItemCardProps): ReactNode {
  const cardRef = useRef<HTMLElement | null>(null);
  useScrollActiveIntoView(cardRef, active);

  return (
    <article
      ref={cardRef}
      data-testid={`sentence-drill-item-${item.id}`}
      data-answer-visible={answerVisible ? 'true' : 'false'}
      className={[
        'rounded-lg border bg-white p-3 transition-colors',
        active ? 'border-sky-400 ring-2 ring-sky-200' : 'border-slate-200',
      ].join(' ')}
    >
      <header className="mb-2 flex flex-wrap items-center gap-2">
        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
          第 {item.number} 题
        </span>
        <span
          data-testid="knowledge-tag"
          className="rounded bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700"
        >
          {getKnowledgeTagLabel(item.knowledgeTag)}
        </span>
        <DifficultyRater
          questionId={item.id}
          questionNumber={item.number}
          knowledgeTag={item.knowledgeTag}
          value={result?.difficulty}
          accuracyRate={result?.accuracyRate}
          onRateQuestion={onRateQuestion}
          className="ml-auto"
        />
      </header>

      <div
        data-testid="sentence-drill-prompt"
        className="text-[length:var(--lexi-question-fs,18px)] leading-relaxed font-medium text-slate-900"
      >
        <ClickableText text={item.prompt} blockId={blockId} />
      </div>

      {item.typicalError !== undefined && item.typicalError.trim() !== '' ? (
        <div
          data-testid="sentence-drill-typical-error"
          className="mt-2 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[length:var(--lexi-question-fs,18px)] text-amber-800"
        >
          <span className="mr-1 text-xs font-semibold">典型错句</span>
          <ClickableText text={item.typicalError} blockId={blockId} />
        </div>
      ) : null}

      <div className="mt-2">
        <button
          type="button"
          data-testid={`sentence-drill-reveal-${item.id}`}
          aria-expanded={answerVisible}
          onClick={() => onToggleReveal(item.id)}
          className="rounded-md border border-sky-300 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          {answerVisible ? '收起答案' : '显示答案'}
        </button>
      </div>

      {answerVisible ? (
        <div
          data-testid={`sentence-drill-answer-${item.id}`}
          className="mt-2 space-y-1 rounded border border-emerald-200 bg-emerald-50 p-2"
        >
          <div className="text-[length:var(--lexi-question-fs,18px)] font-medium text-emerald-900">
            <span className="mr-1 text-xs font-semibold">参考答案</span>
            <ClickableText text={item.answer} blockId={blockId} />
          </div>
          <div className="text-[length:var(--lexi-question-fs,18px)] text-slate-700">
            <span className="mr-1 text-xs font-semibold text-slate-500">解析</span>
            <ClickableText text={item.analysis} blockId={blockId} />
          </div>
        </div>
      ) : null}
    </article>
  );
}

/**
 * Sentence drill card list.
 *
 * Classroom zero-spoiler rule: `answer` and `analysis` stay hidden by default
 * and only appear when the teacher clicks "显示答案" or reaches the stepper's
 * `answer` beat for that item.
 */
export function SentenceDrillTeachView({
  block,
  onlyDifficult,
  questionResults,
  onRateQuestion,
  spotlight,
}: BlockTeachProps<'sentence_drill'>): ReactNode {
  const [revealedIds, setRevealedIds] = useState<ReadonlySet<string>>(() => new Set());

  const visibleItems = block.items.filter((item) =>
    isQuestionVisible(item.id, onlyDifficult, questionResults),
  );

  const toggleReveal = (id: string): void => {
    setRevealedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  if (visibleItems.length === 0) {
    return (
      <div data-testid="sentence-drill-empty" className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
        当前筛选下暂无单句练习。
      </div>
    );
  }

  return (
    <section data-testid="sentence-drill-teach" className="mx-auto max-w-3xl space-y-3">
      {block.title.trim() !== '' ? (
        <h1 className="text-lg font-semibold text-slate-900">{block.title}</h1>
      ) : null}
      {visibleItems.map((item) => {
        const result = questionResults[item.id];
        const spotlightAnswer =
          spotlight.phase === 'answer' && spotlight.activeQuestionId === item.id;
        const answerVisible = revealedIds.has(item.id) || spotlightAnswer;
        const active =
          spotlight.phase !== 'idle' && spotlight.activeQuestionId === item.id;
        return (
          <DrillItemCard
            key={item.id}
            blockId={block.id}
            item={item}
            result={result}
            active={active}
            answerVisible={answerVisible}
            onToggleReveal={toggleReveal}
            onRateQuestion={onRateQuestion}
          />
        );
      })}
    </section>
  );
}

export default SentenceDrillTeachView;
