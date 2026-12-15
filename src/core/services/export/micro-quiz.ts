/**
 * Pure TS generator for the Task 11 5-minute morning-reading micro quiz.
 *
 * Zero React / DOM / storage dependencies: the page layer renders the returned
 * structures into an A4 sheet, and unit tests exercise the logic directly.
 */
import type { KnowledgeTag } from '../../schema';
import type {
  KnowledgeStat,
  SavedSentenceItem,
  VocabPainPoint,
} from '../analytics/memory-engine';

export interface MicroQuizInput {
  className: string;
  vocabPainPoints: readonly VocabPainPoint[];
  savedSentences?: readonly SavedSentenceItem[];
  knowledgeStats?: readonly KnowledgeStat[];
  generatedAt?: number | Date;
}

export interface HighlightSegment {
  text: string;
  highlight: boolean;
}

export interface ContextMeaningItem {
  lemma: string;
  word: string;
  meaning: string;
  segments: HighlightSegment[];
  sourceSentence: string;
  sourceMaterialTitle: string;
}

export interface SpellingItem {
  lemma: string;
  word: string;
  meaning: string;
  firstLetter: string;
  masked: string;
}

export interface SentenceItem {
  id: string;
  sentence: string;
  zh?: string;
  grammarNote?: string;
  materialTitle?: string;
}

export interface KnowledgeFocusItem {
  knowledgeTag: KnowledgeTag;
  total: number;
  critical: number;
  warning: number;
  riskScore: number;
}

export interface MicroQuizAnswers {
  contextMeaning: { lemma: string; word: string; meaning: string }[];
  spelling: { lemma: string; word: string }[];
  sentences: { id: string; sentence: string; zh?: string }[];
}

export interface MicroQuiz {
  title: string;
  className: string;
  generatedAt: number;
  knowledgeFocus: KnowledgeFocusItem[];
  contextItems: ContextMeaningItem[];
  spellingItems: SpellingItem[];
  sentenceItems: SentenceItem[];
  answers: MicroQuizAnswers;
  hasSentenceSection: boolean;
  isEmpty: boolean;
}

const DEFAULT_MEANING = '（暂无语境释义，请课堂补充）';

/** Split `sentence` into plain/highlighted segments around any target word. */
export function splitSentenceWithHighlight(
  sentence: string,
  targets: readonly string[],
): HighlightSegment[] {
  const cleaned = Array.from(
    new Set(targets.map((target) => target.trim()).filter((target) => target.length > 0)),
  ).sort((a, b) => b.length - a.length);
  if (sentence === '') {
    return [];
  }
  if (cleaned.length === 0) {
    return [{ text: sentence, highlight: false }];
  }
  const lower = sentence.toLowerCase();
  const segments: HighlightSegment[] = [];
  let cursor = 0;
  while (cursor < sentence.length) {
    let bestIndex = -1;
    let bestLength = 0;
    for (const target of cleaned) {
      const targetLower = target.toLowerCase();
      const index = lower.indexOf(targetLower, cursor);
      if (index === -1) {
        continue;
      }
      const better =
        bestIndex === -1 ||
        index < bestIndex ||
        (index === bestIndex && targetLower.length > bestLength);
      if (better) {
        bestIndex = index;
        bestLength = targetLower.length;
      }
    }
    if (bestIndex === -1) {
      break;
    }
    if (bestIndex > cursor) {
      segments.push({ text: sentence.slice(cursor, bestIndex), highlight: false });
    }
    segments.push({ text: sentence.slice(bestIndex, bestIndex + bestLength), highlight: true });
    cursor = bestIndex + bestLength;
  }
  if (cursor < sentence.length) {
    segments.push({ text: sentence.slice(cursor), highlight: false });
  }
  return segments;
}

function resolveMeaning(point: VocabPainPoint): string {
  if (point.latestContextMeaning.trim() !== '') {
    return point.latestContextMeaning.trim();
  }
  const fromHistory = point.history.find(
    (entry) => entry.contextMeaning !== undefined && entry.contextMeaning.trim() !== '',
  );
  return fromHistory?.contextMeaning?.trim() ?? DEFAULT_MEANING;
}

function resolveSource(point: VocabPainPoint): {
  sentence: string;
  materialTitle: string;
} {
  const entry = point.history.find((item) => item.sentence.trim() !== '');
  return {
    sentence: entry?.sentence ?? '',
    materialTitle: entry?.materialTitle ?? '',
  };
}

function maskWord(word: string): { firstLetter: string; masked: string } {
  const trimmed = word.trim();
  if (trimmed === '') {
    return { firstLetter: '', masked: '________' };
  }
  const firstLetter = trimmed.slice(0, 1);
  const underscores = Math.max(trimmed.length - 1, 5);
  return { firstLetter, masked: `${firstLetter}${'_'.repeat(underscores)}` };
}

export function buildMicroQuiz(input: MicroQuizInput): MicroQuiz {
  const generatedAt =
    input.generatedAt instanceof Date
      ? input.generatedAt.getTime()
      : typeof input.generatedAt === 'number'
        ? input.generatedAt
        : Date.now();

  const seenLemmas = new Set<string>();
  const contextItems: ContextMeaningItem[] = [];
  const spellingItems: SpellingItem[] = [];
  for (const point of input.vocabPainPoints) {
    const word = point.word.trim() || point.lemma.trim();
    const lemma = (point.lemma.trim() || point.word.trim()).toLowerCase();
    if (word === '' || lemma === '' || seenLemmas.has(lemma)) {
      continue;
    }
    seenLemmas.add(lemma);
    const meaning = resolveMeaning(point);
    const source = resolveSource(point);
    contextItems.push({
      lemma,
      word,
      meaning,
      segments: splitSentenceWithHighlight(source.sentence, [word, point.lemma]),
      sourceSentence: source.sentence,
      sourceMaterialTitle: source.materialTitle,
    });
    const { firstLetter, masked } = maskWord(word);
    spellingItems.push({ lemma, word, meaning, firstLetter, masked });
  }

  const seenSentenceIds = new Set<string>();
  const sentenceItems: SentenceItem[] = [];
  for (const item of input.savedSentences ?? []) {
    const sentence = item.sentence.trim();
    if (sentence === '' || seenSentenceIds.has(item.id)) {
      continue;
    }
    seenSentenceIds.add(item.id);
    const entry: SentenceItem = { id: item.id, sentence };
    if (item.zh !== undefined && item.zh.trim() !== '') {
      entry.zh = item.zh.trim();
    }
    if (item.grammarNote !== undefined && item.grammarNote.trim() !== '') {
      entry.grammarNote = item.grammarNote.trim();
    }
    if (item.materialTitle.trim() !== '') {
      entry.materialTitle = item.materialTitle.trim();
    }
    sentenceItems.push(entry);
  }

  const knowledgeFocus: KnowledgeFocusItem[] = [...(input.knowledgeStats ?? [])]
    .filter((stat) => stat.total > 0 && stat.critical + stat.warning > 0)
    .sort((a, b) => b.riskScore - a.riskScore || b.total - a.total)
    .slice(0, 3)
    .map((stat) => ({
      knowledgeTag: stat.knowledgeTag,
      total: stat.total,
      critical: stat.critical,
      warning: stat.warning,
      riskScore: stat.riskScore,
    }));

  const title =
    input.className.trim() === ''
      ? '早读 5 分钟过关微测'
      : `${input.className.trim()} · 早读 5 分钟过关微测`;

  return {
    title,
    className: input.className.trim(),
    generatedAt,
    knowledgeFocus,
    contextItems,
    spellingItems,
    sentenceItems,
    answers: {
      contextMeaning: contextItems.map((item) => ({
        lemma: item.lemma,
        word: item.word,
        meaning: item.meaning,
      })),
      spelling: spellingItems.map((item) => ({ lemma: item.lemma, word: item.word })),
      sentences: sentenceItems.map((item) => {
        const answer: { id: string; sentence: string; zh?: string } = {
          id: item.id,
          sentence: item.sentence,
        };
        if (item.zh !== undefined) {
          answer.zh = item.zh;
        }
        return answer;
      }),
    },
    hasSentenceSection: sentenceItems.length > 0,
    isEmpty: contextItems.length === 0 && sentenceItems.length === 0,
  };
}

export interface VariationPromptInput {
  className?: string;
  vocabPainPoints: readonly VocabPainPoint[];
  knowledgeStats?: readonly KnowledgeStat[];
  knowledgeLabel?: (tag: KnowledgeTag) => string;
  materialTitle?: string;
}

/**
 * Build a copy-pastable prompt for free Doubao / DeepSeek that re-tests this
 * class's real sticky words and weak knowledge tags in a fresh context, and
 * asks for LexiDeck import-ready Material JSON.
 */
export function buildVariationPrompt(input: VariationPromptInput): string {
  const className = input.className?.trim() ?? '';
  const classLabel = className === '' ? '本班' : className;
  const labelOf = input.knowledgeLabel ?? ((tag: KnowledgeTag): string => tag);

  const vocabLines = input.vocabPainPoints.map((point, index) => {
    const meaning = resolveMeaning(point);
    const flagged = point.flaggedAsTricky ? '，已星标卡壳' : '';
    return `${index + 1}. ${point.word}（原型 ${point.lemma}）—— 本文语境义：${meaning}；近阶段点击 ${point.totalClicks} 次${flagged}`;
  });
  const vocabText =
    vocabLines.length === 0 ? '（暂无卡壳词记录，请结合薄弱考点自行选择高频词）' : vocabLines.join('\n');

  const weakKnowledge = [...(input.knowledgeStats ?? [])]
    .filter((stat) => stat.total > 0 && stat.critical + stat.warning > 0)
    .sort((a, b) => b.riskScore - a.riskScore || b.total - a.total)
    .slice(0, 5);
  const knowledgeText =
    weakKnowledge.length === 0
      ? '（暂无薄弱考点记录，请围绕高频卡壳词设计）'
      : weakKnowledge
          .map(
            (stat, index) =>
              `${index + 1}. ${labelOf(stat.knowledgeTag)}（枚举 ${stat.knowledgeTag}）—— 累计错题 ${stat.critical + stat.warning} 次（红 ${stat.critical} / 黄 ${stat.warning}），风险分 ${stat.riskScore.toFixed(2)}`,
          )
          .join('\n');

  const sourceHint =
    input.materialTitle !== undefined && input.materialTitle.trim() !== ''
      ? `本篇来源资料：《${input.materialTitle.trim()}》。`
      : '';

  return [
    `你是一位资深高中英语教研员。请为${classLabel}的学生设计一份「对症变式巩固练习」，把下列本班近期真实卡壳的词汇与薄弱考点放进全新的语境中重新考查。${sourceHint}`,
    '',
    '【必须覆盖的高频卡壳词】',
    vocabText,
    '',
    '【必须重点覆盖的薄弱考点】',
    knowledgeText,
    '',
    '【输出硬性规则】',
    '1. 只输出一个合法的 ```json 代码块，不要输出任何开场白或结束语。',
    '2. 顶层必须是一个 JSON 对象（不要输出数组或纯文本），字段：schemaVersion（当前为 1）、title（资料标题）、sourceType（四选一：newspaper / exam / workbook / custom）、tags（字符串数组）、contextVocab（词条数组）、blocks（题型块数组）。',
    '3. 每个 block 的公共字段：id（整份资料内唯一）、type、title（块标题）、structureNodes（可为空数组）、keyExpressions（可为空数组）。',
    '4. 至少生成 1 个 inline_fill（语法填空）或 sentence_drill（单句精练）题型块，也可两种都生成，总题量 5–10 题；每个卡壳词至少出现在 1 道题中被重新考查，优先考查它的核心含义与搭配。',
    '5. inline_fill：paragraphs 每段 { "id", "en", "zh"? }，空位用 {{题号}} 占位；blanks 每空 { "id", "number", "hint"?（提示词）, "acceptedAnswers": [可接受答案], "knowledgeTag", "analysis" }。',
    '6. sentence_drill：items 每题 { "id", "number", "prompt", "typicalError"?（典型错句/错误选项）, "answer", "knowledgeTag", "analysis" }；prompt 内不要泄露答案。',
    '7. 每道题必须标注标准 knowledgeTag（枚举值：reading_detail, reading_inference, reading_main_idea, reading_vocab, reading_purpose, discourse_cohesion, vocab_context, vocab_collocation, grammar_tense, grammar_non_finite, grammar_clause, grammar_morphology, grammar_function_word, listening_detail, listening_inference, writing_structure, other），并优先选用上面列出的薄弱考点。',
    '8. 所有题号 number 与 id 必须用英文双引号包成字符串；没有内容的选填字段直接省略，不要输出 null。',
    '9. 生成的 JSON 将直接粘贴回 LexiDeck 的解析导入台进行讲评，务必保证可被 JSON.parse 直接解析。',
  ].join('\n');
}
