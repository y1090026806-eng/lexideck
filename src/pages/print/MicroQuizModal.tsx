/**
 * Task 11 对症早读微测 generator modal.
 *
 * Preview logic lives in the pure `micro-quiz` service; this component only
 * picks sticky words, toggles optional sections, and renders the A4 sheet.
 */
import { useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { KnowledgeStat, SavedSentenceItem, VocabPainPoint } from '../../core/services/analytics/memory-engine';
import { buildMicroQuiz, buildVariationPrompt } from '../../core/services/export/micro-quiz';
import {
  buildHandoutFileName,
  buildStandalonePrintHtml,
  downloadHtmlFile,
  formatDateLabel,
} from '../../core/services/export/handout-html';
import { getKnowledgeTagLabel } from '../../blocks/shared/labels';

export interface MicroQuizModalProps {
  className: string;
  vocabPainPoints: readonly VocabPainPoint[];
  savedSentences?: readonly SavedSentenceItem[];
  knowledgeStats?: readonly KnowledgeStat[];
  onClose: () => void;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function pointKey(point: VocabPainPoint): string {
  return (point.lemma.trim() || point.word.trim()).toLowerCase();
}

export function MicroQuizModal({
  className,
  vocabPainPoints,
  savedSentences = [],
  knowledgeStats = [],
  onClose,
}: MicroQuizModalProps): ReactNode {
  const [selectedLemmas, setSelectedLemmas] = useState<Set<string>>(
    () => new Set(vocabPainPoints.slice(0, 10).map(pointKey)),
  );
  const [includeSentences, setIncludeSentences] = useState(true);
  const [includeAnswers, setIncludeAnswers] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const printRef = useRef<HTMLDivElement | null>(null);
  const today = useMemo(() => new Date(), []);

  const starredCount = vocabPainPoints.filter((point) => point.flaggedAsTricky).length;
  const selectedVocab = vocabPainPoints.filter((point) => selectedLemmas.has(pointKey(point)));

  const quiz = useMemo(
    () =>
      buildMicroQuiz({
        className,
        vocabPainPoints: selectedVocab,
        savedSentences: includeSentences ? savedSentences : [],
        knowledgeStats,
        generatedAt: today,
      }),
    [className, selectedVocab, includeSentences, savedSentences, knowledgeStats, today],
  );

  const variationPrompt = useMemo(
    () =>
      buildVariationPrompt({
        className,
        vocabPainPoints: selectedVocab,
        knowledgeStats,
        knowledgeLabel: getKnowledgeTagLabel,
      }),
    [className, selectedVocab, knowledgeStats],
  );

  const applyTop = (count: number | 'starred'): void => {
    const pool =
      count === 'starred'
        ? vocabPainPoints.filter((point) => point.flaggedAsTricky)
        : vocabPainPoints.slice(0, count);
    setSelectedLemmas(new Set(pool.map(pointKey)));
  };

  const toggleLemma = (key: string, checked: boolean): void => {
    setSelectedLemmas((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(key);
      } else {
        next.delete(key);
      }
      return next;
    });
  };

  const handlePrint = (): void => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  const handleDownload = (): void => {
    const sheet = printRef.current;
    if (sheet === null) {
      setFeedback('下载失败：预览尚未生成，请稍后再试。');
      return;
    }
    try {
      const title = `${className.trim() === '' ? '班级' : className.trim()} · 早读过关微测`;
      const html = buildStandalonePrintHtml(title, sheet.innerHTML);
      downloadHtmlFile(buildHandoutFileName(className, '早读微测', today), html);
      setFeedback('已生成独立打印页，可用浏览器打开后直接打印。');
    } catch (cause) {
      setFeedback(`下载失败：${describeError(cause)}`);
    }
  };

  const handleCopyPrompt = async (): Promise<void> => {
    const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
    if (clipboard === undefined || typeof clipboard.writeText !== 'function') {
      setFeedback('复制失败：当前浏览器不支持自动复制，请手动选中提示词复制。');
      return;
    }
    try {
      await clipboard.writeText(variationPrompt);
      setFeedback('已复制 AI 变式题提示词，可粘贴到豆包 / DeepSeek 生成新巩固题，再导回 LexiDeck 讲评。');
    } catch (cause) {
      setFeedback(`复制失败：${describeError(cause)}`);
    }
  };

  return (
    <div
      className="print-overlay fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div role="dialog" aria-modal="true" aria-label="对症早读微测" className="my-4 w-full max-w-5xl rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="no-print flex flex-wrap items-center gap-2 border-b border-slate-200 px-5 py-3">
          <div className="flex-1">
            <h2 className="text-base font-bold text-slate-900">对症早读微测</h2>
            <p className="text-xs text-slate-500">
              用本班真实卡壳词生成 5 分钟过关微测，或复制提示词去免费 AI 生成变式题
            </p>
          </div>
          <button
            type="button"
            data-testid="micro-quiz-close"
            onClick={onClose}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
          >
            关闭
          </button>
        </div>

        <div className="no-print grid gap-3 border-b border-slate-100 px-5 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-700">快速勾选</span>
              <button
                type="button"
                data-testid="micro-quiz-preset-top10"
                onClick={() => applyTop(10)}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Top 10
              </button>
              <button
                type="button"
                data-testid="micro-quiz-preset-top15"
                onClick={() => applyTop(15)}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Top 15
              </button>
              <button
                type="button"
                data-testid="micro-quiz-preset-all-starred"
                disabled={starredCount === 0}
                onClick={() => applyTop('starred')}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                全部星标词 ({starredCount})
              </button>
              <span data-testid="micro-quiz-selected-count" className="text-xs text-slate-500">
                已选 {selectedVocab.length} 个
              </span>
            </div>
            {vocabPainPoints.length === 0 ? (
              <p className="mt-2 rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-800">
                暂无卡壳词记录，请先在讲评台点词或到学情页积累本班卡壳词。
              </p>
            ) : (
              <ul className="mt-2 max-h-44 space-y-1 overflow-y-auto rounded-md border border-slate-200 p-2">
                {vocabPainPoints.map((point) => {
                  const key = pointKey(point);
                  return (
                    <li key={key}>
                      <label className="flex items-start gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          data-testid={`micro-vocab-${key}`}
                          checked={selectedLemmas.has(key)}
                          onChange={(event) => toggleLemma(key, event.target.checked)}
                          className="mt-0.5"
                        />
                        <span>
                          <span className="font-semibold text-slate-900">{point.word}</span>
                          {point.flaggedAsTricky ? (
                            <span className="ml-1 text-amber-600">★</span>
                          ) : null}
                          <span className="ml-1 text-slate-400">
                            点击 {point.totalClicks} 次
                            {point.latestContextMeaning.trim() === ''
                              ? ''
                              : ` · ${point.latestContextMeaning.trim()}`}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
              <input
                type="checkbox"
                data-testid="micro-quiz-include-sentences"
                checked={includeSentences}
                onChange={(event) => setIncludeSentences(event.target.checked)}
              />
              附带收藏长难句（第三部分）
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
              <input
                type="checkbox"
                data-testid="micro-quiz-include-answers"
                checked={includeAnswers}
                onChange={(event) => setIncludeAnswers(event.target.checked)}
              />
              附带参考答案区
            </label>
            <p className="text-xs leading-relaxed text-slate-500">
              第三步：若学生仍需巩固，点击下方「复制 AI 变式题提示词」，粘贴给免费豆包 / DeepSeek 生成新的语法填空或单句精练 JSON，再导回 LexiDeck 讲评。
            </p>
          </div>
        </div>

        <div className="print-scroll max-h-[66vh] overflow-y-auto bg-slate-100 p-4">
          <div
            ref={printRef}
            data-testid="micro-quiz-sheet"
            className="print-sheet mx-auto w-full max-w-[820px] rounded-lg border border-slate-200 bg-white p-6 text-[13px] leading-relaxed text-slate-900 shadow-sm"
          >
            <header className="mb-4 border-b-2 border-slate-800 pb-2">
              <div className="flex items-baseline justify-between gap-3">
                <h1 className="text-lg font-bold">早读 5 分钟过关微测</h1>
                <span className="text-xs text-slate-600">{formatDateLabel(today)}</span>
              </div>
              <p className="mt-1 text-sm font-medium text-slate-700">{className || '未选择班级'}</p>
              <p className="mt-0.5 text-xs text-slate-600">
                姓名：__________　学号：__________　用时：____ 分钟
              </p>
              {quiz.knowledgeFocus.length > 0 ? (
                <p className="mt-0.5 text-xs text-slate-600">
                  本班薄弱考点：
                  {quiz.knowledgeFocus
                    .map((item) => getKnowledgeTagLabel(item.knowledgeTag))
                    .join('、')}
                </p>
              ) : null}
            </header>

            {quiz.isEmpty ? (
              <p
                data-testid="micro-quiz-empty"
                className="rounded-md border border-dashed border-slate-300 px-3 py-6 text-center text-sm text-slate-500"
              >
                请至少勾选一个卡壳词，或先在学情页积累卡壳词记录。
              </p>
            ) : (
              <>
                {quiz.contextItems.length > 0 ? (
                  <section data-testid="micro-quiz-section-context" className="mt-4">
                    <h2 className="text-sm font-bold">一、语境释义过关</h2>
                    <p className="text-xs text-slate-500">
                      读原句，在横线上写出加粗词在句中的中文含义。
                    </p>
                    <ol className="mt-2 space-y-3">
                      {quiz.contextItems.map((item, index) => (
                        <li key={item.lemma} className="break-avoid">
                          <p className="text-[13px] leading-6">
                            {index + 1}.{' '}
                            {item.segments.length === 0 ? (
                              <span className="text-slate-500">（原句暂缺）</span>
                            ) : (
                              item.segments.map((segment, segIndex) =>
                                segment.highlight ? (
                                  <strong
                                    key={segIndex}
                                    className="font-bold underline decoration-2 underline-offset-2"
                                  >
                                    {segment.text}
                                  </strong>
                                ) : (
                                  <span key={segIndex}>{segment.text}</span>
                                ),
                              )
                            )}
                          </p>
                          <p className="mt-1 text-xs text-slate-700">
                            释义：
                            <span className="mb-0.5 inline-block min-w-[16rem] border-b border-slate-500 align-bottom">
                              &nbsp;
                            </span>
                          </p>
                          {item.sourceMaterialTitle !== '' ? (
                            <p className="text-[10px] text-slate-400">
                              来源：{item.sourceMaterialTitle}
                            </p>
                          ) : null}
                        </li>
                      ))}
                    </ol>
                  </section>
                ) : null}

                {quiz.spellingItems.length > 0 ? (
                  <section data-testid="micro-quiz-section-spelling" className="mt-4">
                    <h2 className="text-sm font-bold">二、汉译英拼写回译</h2>
                    <ol className="mt-2 space-y-2">
                      {quiz.spellingItems.map((item, index) => (
                        <li key={item.lemma} className="break-avoid">
                          <p className="text-[13px]">
                            {index + 1}. 语境义：{item.meaning}
                          </p>
                          <p className="mt-0.5 font-mono text-[13px] tracking-wide">
                            拼写（首字母提示）：{item.masked}
                          </p>
                        </li>
                      ))}
                    </ol>
                  </section>
                ) : null}

                {quiz.hasSentenceSection ? (
                  <section data-testid="micro-quiz-section-sentences" className="mt-4">
                    <h2 className="text-sm font-bold">三、核心句背诵 / 翻译</h2>
                    <ol className="mt-2 space-y-2">
                      {quiz.sentenceItems.map((item, index) => (
                        <li key={item.id} className="break-avoid">
                          <p className="text-[13px]">
                            {index + 1}. {item.sentence}
                          </p>
                          {item.zh !== undefined ? (
                            <p className="mt-0.5 text-xs text-slate-600">译文提示：{item.zh}</p>
                          ) : item.grammarNote !== undefined ? (
                            <p className="mt-0.5 text-xs text-slate-600">提示：{item.grammarNote}</p>
                          ) : (
                            <p className="mt-0.5 text-xs text-slate-600">请写出译文：____________</p>
                          )}
                          {item.materialTitle !== undefined ? (
                            <p className="text-[10px] text-slate-400">来源：{item.materialTitle}</p>
                          ) : null}
                        </li>
                      ))}
                    </ol>
                  </section>
                ) : null}

                {includeAnswers ? (
                  <section
                    data-testid="micro-quiz-answers"
                    className="mt-5 border-t border-dashed border-slate-400 pt-2"
                  >
                    <h2 className="text-sm font-bold">参考答案</h2>
                    {quiz.answers.contextMeaning.length > 0 ? (
                      <p data-testid="micro-quiz-answer-context" className="mt-1 text-xs">
                        一、语境释义：
                        {quiz.answers.contextMeaning
                          .map((item, index) => `${index + 1}. ${item.word} — ${item.meaning}`)
                          .join('；')}
                      </p>
                    ) : null}
                    {quiz.answers.spelling.length > 0 ? (
                      <p data-testid="micro-quiz-answer-spelling" className="mt-1 text-xs">
                        二、拼写：
                        {quiz.answers.spelling
                          .map((item, index) => `${index + 1}. ${item.word}`)
                          .join('；')}
                      </p>
                    ) : null}
                    {quiz.answers.sentences.length > 0 ? (
                      <p data-testid="micro-quiz-answer-sentences" className="mt-1 text-xs">
                        三、核心句提示：
                        {quiz.answers.sentences
                          .map(
                            (item, index) =>
                              `${index + 1}. ${item.zh ?? '请对照原句背诵'}`,
                          )
                          .join('；')}
                      </p>
                    ) : null}
                  </section>
                ) : null}
              </>
            )}
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2 border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            data-testid="micro-quiz-print"
            onClick={handlePrint}
            className="rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            打印 / 存为 PDF
          </button>
          <button
            type="button"
            data-testid="micro-quiz-download"
            onClick={handleDownload}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            下载独立打印页 (.html)
          </button>
          <button
            type="button"
            data-testid="micro-quiz-copy-prompt"
            onClick={() => void handleCopyPrompt()}
            className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-800 hover:bg-emerald-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            复制 AI 变式题提示词
          </button>
          <span role="status" aria-live="polite" data-testid="micro-quiz-feedback" className="text-xs text-slate-600">
            {feedback ?? ''}
          </span>
        </div>
      </div>
    </div>
  );
}
