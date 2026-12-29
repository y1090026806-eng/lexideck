import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowLeft, Copy, Trash2 } from 'lucide-react';
import { useStorage } from '../app/storage-context';
import { useAppStore } from '../app/useAppStore';
import type { MemoryEvent } from '../core/schema';
import {
  buildMemoryAnalytics,
} from '../core/services/analytics/memory-engine';
import type {
  AnalyticsRange,
  SavedSentenceItem,
} from '../core/services/analytics/memory-engine';
import { ClassSwitcher } from './shared/ClassSwitcher';
import { AnalyticsBackupBar } from './analytics/AnalyticsBackupBar';
import { EmptyHint, KnowledgeRow, formatDate } from './analytics/AnalyticsRows';
import { MicroQuizModal } from './print/MicroQuizModal';

type AnalyticsTab = 'vocab' | 'knowledge' | 'sentences';

const RANGE_OPTIONS: { value: AnalyticsRange; label: string; testId: string }[] = [
  { value: '7d', label: '近 7 天', testId: 'range-7d' },
  { value: '30d', label: '近 30 天', testId: 'range-30d' },
  { value: 'all', label: '全部', testId: 'range-all' },
];

const TABS: { value: AnalyticsTab; label: string; testId: string }[] = [
  { value: 'vocab', label: '高频卡壳词榜', testId: 'analytics-tab-vocab' },
  { value: 'knowledge', label: '考点错题热力图', testId: 'analytics-tab-knowledge' },
  { value: 'sentences', label: '收藏长难句库', testId: 'analytics-tab-sentences' },
];

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function copyText(text: string): Promise<void> {
  if (typeof navigator === 'undefined' || navigator.clipboard === undefined) {
    throw new Error('当前浏览器不支持自动复制');
  }
  await navigator.clipboard.writeText(text);
}

export function AnalyticsPage(): ReactNode {
  const storage = useStorage();
  const classes = useAppStore((state) => state.classes);
  const currentClassId = useAppStore((state) => state.currentClassId);
  const materials = useAppStore((state) => state.materials);
  const openLibrary = useAppStore((state) => state.openLibrary);

  const [range, setRange] = useState<AnalyticsRange>('all');
  const [tab, setTab] = useState<AnalyticsTab>('vocab');
  const [events, setEvents] = useState<MemoryEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [sentenceKeyword, setSentenceKeyword] = useState('');
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [sentenceError, setSentenceError] = useState<string | null>(null);
  const [microQuizOpen, setMicroQuizOpen] = useState(false);

  useEffect(() => {
    setMicroQuizOpen(false);
  }, [currentClassId]);

  useEffect(() => {
    if (currentClassId === null) {
      setEvents([]);
      setLoadError(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    storage
      .queryMemoryEvents({ classId: currentClassId })
      .then((result) => {
        if (!cancelled) {
          setEvents(result);
          setLoading(false);
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setLoadError(describeError(cause));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [storage, currentClassId, refreshToken]);

  const analytics = useMemo(
    () => buildMemoryAnalytics({ events, materials, range }),
    [events, materials, range],
  );
  const visibleVocab = onlyStarred
    ? analytics.vocabPainPoints.filter((item) => item.flaggedAsTricky)
    : analytics.vocabPainPoints;
  const keywordLower = sentenceKeyword.trim().toLowerCase();
  const visibleSentences = analytics.savedSentences.filter((item) => {
    if (keywordLower === '') {
      return true;
    }
    return [item.sentence, item.zh, item.grammarNote, item.materialTitle].some(
      (text) => text !== undefined && text.toLowerCase().includes(keywordLower),
    );
  });

  const handleCopy = async (text: string, okMessage: string): Promise<void> => {
    try {
      await copyText(text);
      setCopyFeedback(okMessage);
    } catch (error) {
      setCopyFeedback(`复制失败：${describeError(error)}`);
    }
  };

  const handleDeleteSentence = async (id: string): Promise<void> => {
    setSentenceError(null);
    try {
      await storage.deleteMemoryEvent(id);
      setEvents((current) => current.filter((event) => event.id !== id));
    } catch (error) {
      setSentenceError(`删除失败：${describeError(error)}`);
    }
  };

  const vocabCopyText = visibleVocab
    .map((item) =>
      item.latestContextMeaning === ''
        ? item.lemma
        : `${item.lemma}\t${item.latestContextMeaning}`,
    )
    .join('\n');

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-800">
      <header className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-3 px-4 py-2.5 sm:px-6">
          <button
            type="button"
            data-testid="analytics-back"
            onClick={openLibrary}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            返回资料库
          </button>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">学情与备份</h1>
            <p className="text-xs text-slate-500">按班级查看卡壳词、错题考点与收藏长难句</p>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="open-micro-quiz"
              disabled={currentClassId === null}
              onClick={() => setMicroQuizOpen(true)}
              title="用本班卡壳词生成 5 分钟早读过关微测"
              className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              生成早读微测
            </button>
            <ClassSwitcher allowCreate selectTestId="analytics-class-select" />
          </div>
        </div>
      </header>
      <main
        data-testid="analytics-page"
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6"
      >
        <div className="flex flex-wrap items-center gap-2">
          {RANGE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              data-testid={option.testId}
              aria-pressed={range === option.value}
              onClick={() => setRange(option.value)}
              className={`rounded-lg border px-3 py-1.5 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                range === option.value
                  ? 'border-sky-600 bg-sky-600 text-white'
                  : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {option.label}
            </button>
          ))}
          {loading ? <span className="text-xs text-slate-500">正在读取学情记忆…</span> : null}
        </div>
        {currentClassId === null ? (
          <p
            data-testid="analytics-no-class"
            className="mt-4 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500"
          >
            {classes.length === 0
              ? '还没有班级，请先在右上角新建班级并导入资料。'
              : '请先选择班级。'}
          </p>
        ) : null}
        {loadError !== null ? (
          <p
            role="alert"
            data-testid="analytics-load-error"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            读取学情记忆失败：{loadError}
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap gap-1 border-b border-slate-200" role="tablist">
          {TABS.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              data-testid={item.testId}
              aria-selected={tab === item.value}
              onClick={() => setTab(item.value)}
              className={`-mb-px rounded-t-lg border-b-2 px-3 py-2 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                tab === item.value
                  ? 'border-sky-600 text-sky-700'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {copyFeedback !== null ? (
          <p
            data-testid="copy-feedback"
            role="status"
            className="mt-3 text-xs text-slate-600"
          >
            {copyFeedback}
          </p>
        ) : null}
        <section role="tabpanel" className="mt-4">
          {tab === 'vocab' ? (
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 text-sm text-slate-600">
                  <input
                    type="checkbox"
                    data-testid="only-starred-toggle"
                    checked={onlyStarred}
                    onChange={(event) => setOnlyStarred(event.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  仅看熟词生义 / 星标
                </label>
                <button
                  type="button"
                  data-testid="copy-vocab-list"
                  disabled={visibleVocab.length === 0}
                  onClick={() =>
                    void handleCopy(vocabCopyText, `已复制 ${visibleVocab.length} 个卡壳词`)
                  }
                  className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  一键复制词表
                </button>
              </div>
              {visibleVocab.length === 0 ? (
                <div className="mt-3">
                  <EmptyHint
                    text={
                      onlyStarred
                        ? '当前时间范围内没有星标卡壳词。'
                        : '当前时间范围内还没有卡壳词记录。'
                    }
                  />
                </div>
              ) : (
                <ul className="mt-3 space-y-2">
                  {visibleVocab.map((item) => (
                    <li
                      key={item.lemma}
                      data-testid={`vocab-item-${item.lemma}`}
                      className="rounded-xl border border-slate-200 bg-white px-4 py-3"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-semibold text-slate-900">{item.word}</span>
                        {item.word.toLowerCase() !== item.lemma ? (
                          <span className="text-xs text-slate-400">lemma: {item.lemma}</span>
                        ) : null}
                        {item.flaggedAsTricky ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                            星标
                          </span>
                        ) : null}
                        <span className="ml-auto text-sm text-slate-500">
                          点击 {item.totalClicks} 次
                        </span>
                      </div>
                      {item.latestContextMeaning !== '' ? (
                        <p className="mt-1 text-sm text-slate-600">
                          最新语境义：{item.latestContextMeaning}
                        </p>
                      ) : null}
                      {item.history.length > 0 ? (
                        <details className="mt-2">
                          <summary className="cursor-pointer text-xs text-sky-700">
                            历史原句与出处（{item.history.length}）
                          </summary>
                          <ul className="mt-1 space-y-1">
                            {item.history.map((history, index) => (
                              <li
                                key={`${history.materialId}-${history.createdAt}-${index}`}
                                className="rounded bg-slate-50 px-2 py-1.5 text-xs text-slate-600"
                              >
                                <span className="font-medium text-slate-700">
                                  {history.materialTitle}
                                </span>{' '}
                                · {formatDate(history.createdAt)}
                                {history.sentence !== '' ? (
                                  <p className="mt-0.5 text-slate-700">“{history.sentence}”</p>
                                ) : null}
                              </li>
                            ))}
                          </ul>
                        </details>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
          {tab === 'knowledge' ? (
            analytics.knowledgeStats.length === 0 ? (
              <EmptyHint text="当前时间范围内还没有错题评定记录。" />
            ) : (
              <ul className="space-y-2">
                {analytics.knowledgeStats.map((stat) => (
                  <KnowledgeRow key={stat.knowledgeTag} stat={stat} />
                ))}
              </ul>
            )
          ) : null}
          {tab === 'sentences' ? (
            <div>
              <input
                type="search"
                data-testid="sentence-search"
                aria-label="搜索收藏长难句"
                placeholder="搜索原句、翻译、语法或出处资料…"
                value={sentenceKeyword}
                onChange={(event) => setSentenceKeyword(event.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 sm:max-w-md"
              />
              {sentenceError !== null ? (
                <p role="alert" className="mt-2 text-sm text-red-600">
                  {sentenceError}
                </p>
              ) : null}
              {visibleSentences.length === 0 ? (
                <div className="mt-3">
                  <EmptyHint
                    text={
                      keywordLower === ''
                        ? '还没有收藏长难句。讲评时点句收藏后会出现在这里。'
                        : '没有匹配的收藏句。'
                    }
                  />
                </div>
              ) : (
                <ul className="mt-3 space-y-2">
                  {visibleSentences.map((item: SavedSentenceItem) => (
                    <li
                      key={item.id}
                      data-testid={`sentence-item-${item.id}`}
                      className="rounded-xl border border-slate-200 bg-white px-4 py-3"
                    >
                      <p className="text-sm font-medium leading-relaxed text-slate-800">
                        {item.sentence}
                      </p>
                      {item.zh !== undefined ? (
                        <p className="mt-1 text-sm text-slate-500">{item.zh}</p>
                      ) : null}
                      {item.grammarNote !== undefined ? (
                        <p className="mt-1 text-xs text-slate-500">语法：{item.grammarNote}</p>
                      ) : null}
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>{item.materialTitle}</span>
                        <span>·</span>
                        <span>{formatDate(item.createdAt)}</span>
                        {item.themeTags.map((tag) => (
                          <span key={tag} className="rounded bg-slate-100 px-1.5 py-0.5">
                            {tag}
                          </span>
                        ))}
                        <span className="ml-auto inline-flex gap-1">
                          <button
                            type="button"
                            data-testid={`sentence-copy-${item.id}`}
                            onClick={() => void handleCopy(item.sentence, '已复制收藏句')}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 hover:bg-slate-50"
                          >
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            复制
                          </button>
                          <button
                            type="button"
                            data-testid={`sentence-delete-${item.id}`}
                            onClick={() => void handleDeleteSentence(item.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            删除
                          </button>
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </section>
        <section className="mt-8 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm">
          <h2 className="mb-2 text-sm font-semibold text-slate-800">教学库备份</h2>
          <AnalyticsBackupBar onImported={() => setRefreshToken((value) => value + 1)} />
        </section>
      </main>
      {microQuizOpen && currentClassId !== null ? (
        <MicroQuizModal
          className={classes.find((item) => item.id === currentClassId)?.name ?? '未选择班级'}
          vocabPainPoints={analytics.vocabPainPoints}
          savedSentences={analytics.savedSentences}
          knowledgeStats={analytics.knowledgeStats}
          onClose={() => setMicroQuizOpen(false)}
        />
      ) : null}
    </div>
  );
}
