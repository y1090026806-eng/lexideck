/**
 * Task 11 classroom review handout preview modal.
 *
 * Block rendering is resolved exclusively through `blockRegistry`'s `PrintView`
 * (never a hard-coded type switch). Per-class/per-material memory events decide
 * the default "only mistakes" state and feed vocabulary / saved sentences.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Material, MemoryEvent } from '../../core/schema';
import { blockRegistry } from '../../core/registry';
import type { QuestionResultsMap } from '../../core/registry';
import { useAppStore } from '../../app/useAppStore';
import { useStorage } from '../../app/storage-context';
import {
  buildHandoutFileName,
  buildStandalonePrintHtml,
  downloadHtmlFile,
  formatDateLabel,
} from '../../core/services/export/handout-html';

type QuestionResultEvent = Extract<MemoryEvent, { type: 'QUESTION_RESULT' }>;
type WordLookupEvent = Extract<MemoryEvent, { type: 'WORD_LOOKUP' }>;
type SavedSentenceEvent = Extract<MemoryEvent, { type: 'SAVED_SENTENCE' }>;

export interface ReviewHandoutModalProps {
  material: Material;
  classId: string | null;
  onClose: () => void;
}

interface HandoutVocabItem {
  lemma: string;
  word: string;
  meaning: string;
  fromLookup: boolean;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function hasMistakeResult(result: QuestionResultEvent): boolean {
  return result.difficulty === 'critical' || result.difficulty === 'warning';
}

function mergeHandoutVocab(
  material: Material,
  lookups: readonly WordLookupEvent[],
): HandoutVocabItem[] {
  const items = new Map<string, HandoutVocabItem>();
  for (const item of material.contextVocab) {
    const word = item.word.trim() || item.lemma.trim();
    const lemma = (item.lemma.trim() || item.word.trim()).toLowerCase();
    if (lemma === '') {
      continue;
    }
    items.set(lemma, {
      lemma,
      word,
      meaning: item.contextMeaning.trim(),
      fromLookup: false,
    });
  }
  const ordered = [...lookups].sort((a, b) => b.createdAt - a.createdAt);
  for (const lookup of ordered) {
    const word = lookup.word.trim() || lookup.lemma.trim();
    const lemma = (lookup.lemma.trim() || lookup.word.trim()).toLowerCase();
    if (lemma === '' || items.has(lemma)) {
      continue;
    }
    const meaning = lookup.contextMeaning?.trim() ?? '';
    items.set(lemma, {
      lemma,
      word,
      meaning: meaning === '' ? '（课堂查词未记录释义）' : meaning,
      fromLookup: true,
    });
  }
  return [...items.values()];
}

export function ReviewHandoutModal({
  material,
  classId,
  onClose,
}: ReviewHandoutModalProps): ReactNode {
  const storage = useStorage();
  const classes = useAppStore((state) => state.classes);
  const className = classes.find((item) => item.id === classId)?.name ?? '未选择班级';

  const [events, setEvents] = useState<MemoryEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [onlyMistakes, setOnlyMistakes] = useState(false);
  const [includeAnswers, setIncludeAnswers] = useState(true);
  const [includeVocab, setIncludeVocab] = useState(true);
  const [includeSentences, setIncludeSentences] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);
  const userTouchedMistakes = useRef(false);
  const printRef = useRef<HTMLDivElement | null>(null);
  const today = useMemo(() => new Date(), []);

  useEffect(() => {
    userTouchedMistakes.current = false;
    if (classId === null) {
      setEvents([]);
      setLoaded(true);
      setLoading(false);
      setOnlyMistakes(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setLoaded(false);
    storage
      .queryMemoryEvents({ classId, materialId: material.id })
      .then((result) => {
        if (cancelled) {
          return;
        }
        setEvents(result);
        setLoaded(true);
        setLoading(false);
        if (!userTouchedMistakes.current) {
          setOnlyMistakes(
            result.some(
              (event) => event.type === 'QUESTION_RESULT' && hasMistakeResult(event),
            ),
          );
        }
      })
      .catch((cause: unknown) => {
        if (cancelled) {
          return;
        }
        setLoadError(describeError(cause));
        setLoaded(true);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [storage, classId, material.id]);

  const { results, hasMistakes, mergedVocab, savedSentences } = useMemo(() => {
    const resultMap: QuestionResultsMap = {};
    const lookups: WordLookupEvent[] = [];
    const sentences: SavedSentenceEvent[] = [];
    let mistakeExists = false;
    for (const event of events) {
      if (event.type === 'QUESTION_RESULT') {
        resultMap[event.questionId] =
          event.accuracyRate !== undefined
            ? { difficulty: event.difficulty, accuracyRate: event.accuracyRate }
            : { difficulty: event.difficulty };
        if (hasMistakeResult(event)) {
          mistakeExists = true;
        }
      } else if (event.type === 'WORD_LOOKUP') {
        lookups.push(event);
      } else if (event.type === 'SAVED_SENTENCE') {
        sentences.push(event);
      }
    }
    sentences.sort((a, b) => b.createdAt - a.createdAt);
    return {
      results: resultMap,
      hasMistakes: mistakeExists,
      mergedVocab: mergeHandoutVocab(material, lookups),
      savedSentences: sentences,
    };
  }, [events, material]);

  const handlePrint = (): void => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  const handleDownload = (): void => {
    const sheet = printRef.current;
    if (sheet === null) {
      setActionError('预览尚未生成，请稍后再试');
      return;
    }
    try {
      const title = `${className} · ${material.title} · 课堂复盘讲义`;
      const html = buildStandalonePrintHtml(title, sheet.innerHTML);
      downloadHtmlFile(buildHandoutFileName(className, '复盘讲义', today), html);
      setActionError(null);
    } catch (cause) {
      setActionError(`下载失败：${describeError(cause)}`);
    }
  };

  return (
    <div
      className="print-overlay fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="课堂复盘讲义预览"
        className="my-4 w-full max-w-5xl rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="no-print flex flex-wrap items-center gap-2 border-b border-slate-200 px-5 py-3">
          <div className="flex-1">
            <h2 className="text-base font-bold text-slate-900">课堂复盘讲义</h2>
            <p className="text-xs text-slate-500">
              一键切换“学生重做版”与“带解析复盘版”，打印或下载独立 HTML
            </p>
          </div>
          <button
            type="button"
            data-testid="review-handout-close"
            onClick={onClose}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
          >
            关闭
          </button>
        </div>

        <div className="no-print flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-100 px-5 py-3">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
            <input
              type="checkbox"
              data-testid="review-only-mistakes"
              checked={onlyMistakes}
              onChange={(event) => {
                userTouchedMistakes.current = true;
                setOnlyMistakes(event.target.checked);
              }}
            />
            仅含错题（红/黄）
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
            <input
              type="checkbox"
              data-testid="review-include-answers"
              checked={includeAnswers}
              onChange={(event) => setIncludeAnswers(event.target.checked)}
            />
            包含答案与解析
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
            <input
              type="checkbox"
              data-testid="review-include-vocab"
              checked={includeVocab}
              onChange={(event) => setIncludeVocab(event.target.checked)}
            />
            附带本篇词汇表
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
            <input
              type="checkbox"
              data-testid="review-include-sentences"
              checked={includeSentences}
              onChange={(event) => setIncludeSentences(event.target.checked)}
            />
            附带本篇收藏句
          </label>
          {loading ? (
            <span data-testid="review-handout-loading" className="text-xs text-slate-500">
              正在读取本班本篇学情…
            </span>
          ) : null}
          {!loading && loaded && !loadError && !hasMistakes ? (
            <span data-testid="review-mistakes-hint" className="text-xs text-amber-700">
              本班本篇暂无标红/标黄题，已默认关闭“仅含错题”。
            </span>
          ) : null}
          {loadError !== null ? (
            <span
              role="alert"
              data-testid="review-handout-load-error"
              className="text-xs text-red-700"
            >
              读取学情失败：{loadError}
            </span>
          ) : null}
        </div>

        <div className="print-scroll max-h-[70vh] overflow-y-auto bg-slate-100 p-4">
          <div
            ref={printRef}
            data-testid="review-handout-sheet"
            className="print-sheet mx-auto w-full max-w-[820px] rounded-lg border border-slate-200 bg-white p-6 text-[13px] leading-relaxed text-slate-900 shadow-sm"
          >
            <header className="mb-4 border-b-2 border-slate-800 pb-2">
              <div className="flex items-baseline justify-between gap-3">
                <h1 className="text-lg font-bold">课堂复盘讲义</h1>
                <span className="text-xs text-slate-600">{formatDateLabel(today)}</span>
              </div>
              <p className="mt-1 text-sm font-medium text-slate-700">{material.title}</p>
              <p className="mt-0.5 text-xs text-slate-600">
                班级：{className}
                {onlyMistakes ? ' · 仅含错题（红/黄）' : ''}
                {includeAnswers ? ' · 含答案与解析' : ' · 学生重做版'}
              </p>
            </header>

            <div data-testid="review-handout-blocks" className="space-y-4">
              {material.blocks.map((block) => {
                const plugin = blockRegistry.get(block.type);
                if (plugin === undefined) {
                  return (
                    <p key={block.id} className="text-xs text-slate-500">
                      未注册的题型：{block.type}
                    </p>
                  );
                }
                const PrintView = plugin.PrintView;
                return (
                  <section
                    key={block.id}
                    data-testid={`handout-block-${block.id}`}
                    className="break-avoid"
                  >
                    <PrintView
                      block={block}
                      onlyDifficult={onlyMistakes}
                      questionResults={results}
                      includeAnswers={includeAnswers}
                    />
                  </section>
                );
              })}
            </div>

            {includeVocab ? (
              <section data-testid="handout-vocab" className="mt-5">
                <h2 className="border-b border-slate-300 pb-1 text-sm font-bold">本篇词汇表</h2>
                {mergedVocab.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">本篇暂无词汇记录。</p>
                ) : (
                  <ol className="mt-2 grid list-decimal grid-cols-1 gap-x-6 gap-y-1 pl-5 sm:grid-cols-2">
                    {mergedVocab.map((item) => (
                      <li key={item.lemma}>
                        <span className="font-semibold">{item.word}</span>
                        <span className="ml-1 text-xs text-slate-600">{item.meaning}</span>
                        {item.fromLookup ? (
                          <span className="ml-1 text-[10px] text-slate-400">（课堂查词）</span>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            ) : null}

            {includeSentences ? (
              <section data-testid="handout-sentences" className="mt-5">
                <h2 className="border-b border-slate-300 pb-1 text-sm font-bold">本篇收藏句</h2>
                {savedSentences.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">本篇暂无收藏句。</p>
                ) : (
                  <ol className="mt-2 list-decimal space-y-1.5 pl-5">
                    {savedSentences.map((sentence) => (
                      <li key={sentence.id}>
                        <p className="font-medium">{sentence.sentence}</p>
                        {sentence.zh !== undefined && sentence.zh.trim() !== '' ? (
                          <p className="text-xs text-slate-600">{sentence.zh}</p>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            ) : null}
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2 border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            data-testid="review-handout-print"
            onClick={handlePrint}
            className="rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            打印 / 存为 PDF
          </button>
          <button
            type="button"
            data-testid="review-handout-download"
            onClick={handleDownload}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            下载独立打印页 (.html)
          </button>
          {actionError !== null ? (
            <span role="alert" className="text-xs text-red-700">
              {actionError}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
