import type { KnowledgeTag, Material, MemoryEvent } from '../../schema';
import { getLemmaCandidates, normalizeWord } from '../dict/lemmatizer';
import {
  aggregateKnowledgeStats,
  getMaterialTitleMap,
  UNKNOWN_MATERIAL_TITLE,
} from './memory-engine';
import type { KnowledgeStat } from './memory-engine';

export interface MemoryCallbackSource {
  materialId: string;
  materialTitle: string;
  sentence: string;
  contextMeaning?: string;
  createdAt: number;
}

export interface MemoryCallbackItem {
  lemma: string;
  totalCount: number;
  flaggedAsTricky: boolean;
  sources: MemoryCallbackSource[];
}

export interface MemoryCallbackResult {
  items: MemoryCallbackItem[];
  weakKnowledge: KnowledgeStat[];
}

export interface MemoryCallbackInput {
  material: Material;
  materials: Material[];
  events: MemoryEvent[];
}

interface TrackedWord {
  lemma: string;
  totalCount: number;
  flaggedAsTricky: boolean;
  sources: MemoryCallbackSource[];
}

const ENGLISH_TOKEN = /[A-Za-z][A-Za-z'-]*/g;

function collectMaterialTexts(material: Material): string[] {
  const texts: string[] = [];
  for (const item of material.contextVocab) {
    texts.push(item.word, item.lemma);
  }
  for (const block of material.blocks) {
    if ('paragraphs' in block) {
      for (const paragraph of block.paragraphs) {
        texts.push(paragraph.en);
      }
    }
    if (block.type === 'listening_sync') {
      for (const segment of block.segments) {
        texts.push(segment.transcriptEn);
      }
    }
  }
  return texts;
}

function collectMaterialTags(material: Material): Set<KnowledgeTag> {
  const tags = new Set<KnowledgeTag>();
  for (const block of material.blocks) {
    switch (block.type) {
      case 'reading_mcq':
        for (const question of block.questions) {
          tags.add(question.knowledgeTag);
        }
        break;
      case 'gap_matching':
        for (const gap of block.gaps) {
          tags.add(gap.knowledgeTag);
        }
        break;
      case 'inline_choice':
      case 'inline_fill':
        for (const blank of block.blanks) {
          tags.add(blank.knowledgeTag);
        }
        break;
      case 'listening_sync':
        for (const segment of block.segments) {
          for (const question of segment.questions) {
            tags.add(question.knowledgeTag);
          }
        }
        break;
      case 'sentence_drill':
        for (const item of block.items) {
          tags.add(item.knowledgeTag);
        }
        break;
      default:
        break;
    }
  }
  return tags;
}

function buildTrackedWords(
  events: MemoryEvent[],
  titles: Map<string, string>,
): Map<string, TrackedWord> {
  const grouped = new Map<
    string,
    Extract<MemoryEvent, { type: 'WORD_LOOKUP' }>[]
  >();
  for (const event of events) {
    if (event.type !== 'WORD_LOOKUP') {
      continue;
    }
    const lemma = normalizeWord(event.lemma) || normalizeWord(event.word);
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

  const tracked = new Map<string, TrackedWord>();
  for (const [lemma, lookups] of grouped) {
    const flaggedAsTricky = lookups.some((item) => item.flaggedAsTricky);
    if (lookups.length < 2 && !flaggedAsTricky) {
      continue;
    }
    const sorted = [...lookups].sort((a, b) => b.createdAt - a.createdAt);
    const seen = new Set<string>();
    const sources: MemoryCallbackSource[] = [];
    for (const item of sorted) {
      const sentence = item.sentence ?? '';
      const key = `${item.materialId}|${item.blockId}|${sentence}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      const source: MemoryCallbackSource = {
        materialId: item.materialId,
        materialTitle: titles.get(item.materialId) ?? UNKNOWN_MATERIAL_TITLE,
        sentence,
        createdAt: item.createdAt,
      };
      if (item.contextMeaning !== undefined) {
        source.contextMeaning = item.contextMeaning;
      }
      sources.push(source);
    }
    tracked.set(lemma, {
      lemma,
      totalCount: lookups.length,
      flaggedAsTricky,
      sources,
    });
  }
  return tracked;
}

function matchTrackedLemmas(
  rawWords: string[],
  tracked: Map<string, TrackedWord>,
  hits: Set<string>,
): void {
  for (const raw of rawWords) {
    for (const candidate of getLemmaCandidates(raw)) {
      if (tracked.has(candidate)) {
        hits.add(candidate);
      }
    }
    const normalized = normalizeWord(raw);
    if (normalized !== '' && tracked.has(normalized)) {
      hits.add(normalized);
    }
  }
}

export function findMemoryCallbacks(input: MemoryCallbackInput): MemoryCallbackResult {
  const { material, materials, events } = input;
  const historical = events.filter((event) => event.materialId !== material.id);
  const titles = getMaterialTitleMap(materials);
  const tracked = buildTrackedWords(historical, titles);

  const hits = new Set<string>();
  if (tracked.size > 0) {
    for (const item of material.contextVocab) {
      matchTrackedLemmas([item.word, item.lemma], tracked, hits);
    }
    for (const text of collectMaterialTexts(material)) {
      const tokens = text.match(ENGLISH_TOKEN);
      if (tokens !== null) {
        matchTrackedLemmas(tokens, tracked, hits);
      }
    }
  }

  const items: MemoryCallbackItem[] = [];
  for (const lemma of hits) {
    const word = tracked.get(lemma);
    if (word === undefined) {
      continue;
    }
    items.push({
      lemma: word.lemma,
      totalCount: word.totalCount,
      flaggedAsTricky: word.flaggedAsTricky,
      sources: word.sources,
    });
  }
  items.sort((a, b) => {
    if (a.flaggedAsTricky !== b.flaggedAsTricky) {
      return a.flaggedAsTricky ? -1 : 1;
    }
    return b.totalCount - a.totalCount || a.lemma.localeCompare(b.lemma);
  });

  const currentTags = collectMaterialTags(material);
  const weakKnowledge =
    currentTags.size === 0
      ? []
      : aggregateKnowledgeStats(historical)
          .filter((stat) => currentTags.has(stat.knowledgeTag))
          .slice(0, 3);

  return { items, weakKnowledge };
}
