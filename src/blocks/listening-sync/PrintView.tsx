import type { ReactNode } from 'react';
import type { BlockPrintProps } from '../../core/registry/block-plugin';
import { ClickableText } from '../../shared/word-engine';
import { PrintQuestion } from './PrintQuestion';
import { getVisibleListeningQuestions } from './steps';
import type { ListeningQuestion, ListeningSegment } from './types';

/**
 * Compact A4 handout for a listening-sync block.
 *
 * - Question visibility reuses `getVisibleListeningQuestions` (the same
 *   `isQuestionVisible` rule as the clicker and TeachView), so "只打印错题"
 *   means the same thing everywhere.
 * - Segments always print in block order with their label and English
 *   transcript; under each segment only the visible questions are printed.
 *   The Chinese transcript is a teacher aid, so it prints only when
 *   `includeAnswers` is true and the segment actually has one.
 * - Answers, evidence quotes and analyses are only rendered when
 *   `includeAnswers` is true: a student handout never leaks answers.
 * - No interactive controls: the only click targets are the shared
 *   `<ClickableText />` word-lookup spans.
 *
 * Test ids: root `listening-print` (with `data-include-answers` and
 * `data-visible-count`); empty state `listening-print-empty` (with
 * `data-empty-reason` = `only-difficult` | `no-questions`); per segment
 * `listening-print-segment-{segmentId}`, `listening-print-transcript-{segmentId}`,
 * optional `listening-print-segment-range-{segmentId}`,
 * `listening-print-transcript-zh-{segmentId}`,
 * `listening-print-questions-{segmentId}`; per question see `PrintQuestion`.
 */
function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${rest.toString().padStart(2, '0')}`;
}

/** Compact `m:ss–m:ss` label when both calibration bounds are present. */
function timeRange(segment: ListeningSegment): string {
  if (segment.startSec === undefined || segment.endSec === undefined) return '';
  return `${formatClock(segment.startSec)}–${formatClock(segment.endSec)}`;
}

export function PrintView({
  block,
  onlyDifficult,
  questionResults,
  includeAnswers,
}: BlockPrintProps<'listening_sync'>): ReactNode {
  const visible = getVisibleListeningQuestions(block, onlyDifficult, questionResults);
  const hasQuestionBank = block.segments.some((segment) => segment.questions.length > 0);
  const visibleBySegment = new Map<string, ListeningQuestion[]>();
  for (const { segment, question } of visible) {
    const list = visibleBySegment.get(segment.id);
    if (list === undefined) visibleBySegment.set(segment.id, [question]);
    else list.push(question);
  }

  return (
    <article
      data-testid="listening-print"
      data-include-answers={includeAnswers ? 'true' : 'false'}
      data-visible-count={visible.length}
      className="mx-auto w-full max-w-[820px] bg-white p-4 text-[13px] leading-snug text-slate-900 print:max-w-none print:p-0"
    >
      <header className="mb-2 border-b border-slate-300 pb-1.5">
        <h2 className="text-base font-semibold leading-tight">{block.title}</h2>
        {block.subtitle ? <p className="text-xs text-slate-500">{block.subtitle}</p> : null}
        <p className="mt-0.5 text-[11px] text-slate-500">
          听力分段精讲 · {visible.length} 题
          {onlyDifficult ? ' · 仅错题（🔴🟡）' : ''}
          {includeAnswers ? ' · 含答案与解析' : ' · 不含答案'}
        </p>
      </header>

      {visible.length === 0 ? (
        <div
          data-testid="listening-print-empty"
          data-empty-reason={hasQuestionBank ? 'only-difficult' : 'no-questions'}
          className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center"
        >
          <p className="text-sm font-medium text-slate-700">
            {hasQuestionBank ? '本节暂无错题 🎉' : '本节暂无题目'}
          </p>
          <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
            {hasQuestionBank
              ? '「仅看错题」筛选下没有 🔴 重灾或 🟡 易错题目，关闭筛选即可打印全部题目。'
              : '请先在备课态录入听力分段与题目，再打印讲义。'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {block.segments.map((segment) => {
            const segmentQuestions = visibleBySegment.get(segment.id) ?? [];
            const range = timeRange(segment);
            const zh = includeAnswers ? (segment.transcriptZh?.trim() ?? '') : '';
            return (
              <section
                key={segment.id}
                data-testid={`listening-print-segment-${segment.id}`}
                data-segment-id={segment.id}
                className="break-inside-avoid"
              >
                <h3 className="mb-1 flex items-baseline gap-1.5 text-[12.5px] font-semibold text-slate-800">
                  <span>{segment.label}</span>
                  {range !== '' ? (
                    <span
                      data-testid={`listening-print-segment-range-${segment.id}`}
                      className="text-[10px] font-normal text-slate-400"
                    >
                      {range}
                    </span>
                  ) : null}
                </h3>
                <p
                  data-testid={`listening-print-transcript-${segment.id}`}
                  className="text-[12.5px] leading-relaxed text-slate-800"
                >
                  <ClickableText text={segment.transcriptEn} blockId={block.id} />
                </p>
                {zh !== '' ? (
                  <p
                    data-testid={`listening-print-transcript-zh-${segment.id}`}
                    className="mt-0.5 text-[11.5px] leading-relaxed text-slate-500"
                  >
                    {zh}
                  </p>
                ) : null}
                {segmentQuestions.length > 0 ? (
                  <ol
                    data-testid={`listening-print-questions-${segment.id}`}
                    className="mt-1.5 list-none space-y-1.5 pl-0"
                  >
                    {segmentQuestions.map((question) => (
                      <PrintQuestion
                        key={question.id}
                        question={question}
                        blockId={block.id}
                        includeAnswers={includeAnswers}
                      />
                    ))}
                  </ol>
                ) : null}
              </section>
            );
          })}
        </div>
      )}
    </article>
  );
}
