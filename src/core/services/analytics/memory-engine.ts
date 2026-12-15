import type { KnowledgeTag, Material, MemoryEvent } from '../../schema';

export type AnalyticsRange = '7d' | '30d' | 'all';

const DAY_MS = 86_400_000;
const RANGE_DAYS: Record<Exclude<AnalyticsRange, 'all'>, number> = {
  '7d': 7,
  '30d': 30,
};

export const UNKNOWN_MATERIAL_TITLE = '（资料已删除）';

type WordLookupEvent = Extract<MemoryEvent, { type: 'WORD_LOOKUP' }>;
type QuestionResultEvent = Extract<MemoryEvent, { type: 'QUESTION_RESULT' }>;
type SavedSentenceEvent = Extract<MemoryEvent, { type: 'SAVED_SENTENCE' }>;

export interface VocabHistoryEntry {
  materialId: string;
  materialTitle: string;
  sentence: string;
  createdAt: number;
  contextMeaning?: string;
}

export interface VocabPainPoint {
  lemma: string;
  word: string;
  totalClicks: number;
  flaggedAsTricky: boolean;
  latestContextMeaning: string;
  history: VocabHistoryEntry[];
}

export interface KnowledgeStat {
  knowledgeTag: KnowledgeTag;
  total: number;
  critical: number;
  warning: number;
  mastered: number;
  averageAccuracyRate?: number;
  riskScore: number;
}

export interface SavedSentenceItem {
  id: string;
  classId: string;
  materialId: string;
  materialTitle: string;
  sentence: string;
  zh?: string;
  grammarNote?: string;
  themeTags: string[];
  createdAt: number;
}

export interface MemoryAnalyticsInput {
  events: MemoryEvent[];
  materials: Material[];
  range: AnalyticsRange;
  now?: number;
}

export interface MemoryAnalytics {
  range: AnalyticsRange;
  vocabPainPoints: VocabPainPoint[];
  knowledgeStats: KnowledgeStat[];
  savedSentences: SavedSentenceItem[];
}

export function getMaterialTitleMap(materials: Material[]): Map<string, string> {
  return new Map(materials.map((material) => [material.id, material.title]));
}

export function eventTimestamp(event: MemoryEvent): number {
  return event.type === 'QUESTION_RESULT' ? event.updatedAt : event.createdAt;
}

export function filterEventsByRange(
  events: MemoryEvent[],
  range: AnalyticsRange,
  now: number = Date.now(),
): MemoryEvent[] {
  if (range === 'all') {
    return events;
  }
  const cutoff = now - RANGE_DAYS[range] * DAY_MS;
  return events.filter((event) => eventTimestamp(event) >= cutoff);
}

export function aggregateVocabPainPoints(
  events: MemoryEvent[],
  materials: Material[],
): VocabPainPoint[] {
  const titles = getMaterialTitleMap(materials);
  const grouped = new Map<string, WordLookupEvent[]>();
  for (const event of events) {
    if (event.type !== 'WORD_LOOKUP') {
      continue;
    }
    const lemma = event.lemma.trim().toLowerCase();
    if (lemma === '') {
      continue;
    }
    const existing = grouped.get(lemma);
    if (existing === undefined) {
      grouped.set(lemma, [event]);
    } else {
      existing.push(event);
    }
  }

  const painPoints: VocabPainPoint[] = [];
  for (const [lemma, lookups] of grouped) {
    const sorted = [...lookups].sort((a, b) => b.createdAt - a.createdAt);
    const latest = sorted[0];
    if (latest === undefined) {
      continue;
    }
    const seen = new Set<string>();
    const history: VocabHistoryEntry[] = [];
    for (const item of sorted) {
      const sentence = item.sentence ?? '';
      const key = `${item.materialId}|${item.blockId}|${sentence}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      const entry: VocabHistoryEntry = {
        materialId: item.materialId,
        materialTitle: titles.get(item.materialId) ?? UNKNOWN_MATERIAL_TITLE,
        sentence,
        createdAt: item.createdAt,
      };
      if (item.contextMeaning !== undefined) {
        entry.contextMeaning = item.contextMeaning;
      }
      history.push(entry);
    }
    const latestMeaning = sorted.find(
      (item) => item.contextMeaning !== undefined && item.contextMeaning !== '',
    )?.contextMeaning;
    painPoints.push({
      lemma,
      word: latest.word,
      totalClicks: lookups.length,
      flaggedAsTricky: lookups.some((item) => item.flaggedAsTricky),
      latestContextMeaning: latestMeaning ?? '',
      history,
    });
  }
  return painPoints.sort((a, b) => {
    if (a.flaggedAsTricky !== b.flaggedAsTricky) {
      return a.flaggedAsTricky ? -1 : 1;
    }
    return b.totalClicks - a.totalClicks || a.lemma.localeCompare(b.lemma);
  });
}

export function aggregateKnowledgeStats(events: MemoryEvent[]): KnowledgeStat[] {
  const grouped = new Map<KnowledgeTag, QuestionResultEvent[]>();
  for (const event of events) {
    if (event.type !== 'QUESTION_RESULT') {
      continue;
    }
    const existing = grouped.get(event.knowledgeTag);
    if (existing === undefined) {
      grouped.set(event.knowledgeTag, [event]);
    } else {
      existing.push(event);
    }
  }

  const stats: KnowledgeStat[] = [];
  for (const [knowledgeTag, results] of grouped) {
    let critical = 0;
    let warning = 0;
    let mastered = 0;
    let accuracySum = 0;
    let accuracyCount = 0;
    for (const result of results) {
      if (result.difficulty === 'critical') {
        critical += 1;
      } else if (result.difficulty === 'warning') {
        warning += 1;
      } else {
        mastered += 1;
      }
      if (result.accuracyRate !== undefined) {
        accuracySum += result.accuracyRate;
        accuracyCount += 1;
      }
    }
    const total = results.length;
    const stat: KnowledgeStat = {
      knowledgeTag,
      total,
      critical,
      warning,
      mastered,
      riskScore: total === 0 ? 0 : (critical * 2 + warning) / total,
    };
    if (accuracyCount > 0) {
      stat.averageAccuracyRate = Math.round((accuracySum / accuracyCount) * 10) / 10;
    }
    stats.push(stat);
  }
  return stats.sort(
    (a, b) => b.riskScore - a.riskScore || b.total - a.total || a.knowledgeTag.localeCompare(b.knowledgeTag),
  );
}

export function aggregateSavedSentences(
  events: MemoryEvent[],
  materials: Material[],
): SavedSentenceItem[] {
  const titles = getMaterialTitleMap(materials);
  const items: SavedSentenceItem[] = [];
  for (const event of events) {
    if (event.type !== 'SAVED_SENTENCE') {
      continue;
    }
    items.push(toSavedSentenceItem(event, titles));
  }
  return items.sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
}

function toSavedSentenceItem(
  event: SavedSentenceEvent,
  titles: Map<string, string>,
): SavedSentenceItem {
  const item: SavedSentenceItem = {
    id: event.id,
    classId: event.classId,
    materialId: event.materialId,
    materialTitle: titles.get(event.materialId) ?? UNKNOWN_MATERIAL_TITLE,
    sentence: event.sentence,
    themeTags: [...event.themeTags],
    createdAt: event.createdAt,
  };
  if (event.zh !== undefined) {
    item.zh = event.zh;
  }
  if (event.grammarNote !== undefined) {
    item.grammarNote = event.grammarNote;
  }
  return item;
}

export function buildMemoryAnalytics(input: MemoryAnalyticsInput): MemoryAnalytics {
  const now = input.now ?? Date.now();
  const events = filterEventsByRange(input.events, input.range, now);
  return {
    range: input.range,
    vocabPainPoints: aggregateVocabPainPoints(events, input.materials),
    knowledgeStats: aggregateKnowledgeStats(events),
    savedSentences: aggregateSavedSentences(events, input.materials),
  };
}
