import type { DifficultyLevel, KnowledgeTag } from '../../core/schema';

/** Chinese display names for every `KnowledgeTag` in the schema. */
export const KNOWLEDGE_TAG_LABELS: Record<KnowledgeTag, string> = {
  reading_detail: '细节理解',
  reading_inference: '推理判断',
  reading_main_idea: '主旨大意',
  reading_vocab: '词义猜测',
  reading_purpose: '写作意图',
  discourse_cohesion: '语篇衔接（七选五）',
  vocab_context: '语境词义辨析（完形）',
  vocab_collocation: '固定搭配',
  grammar_tense: '时态语态',
  grammar_non_finite: '非谓语动词',
  grammar_clause: '从句（定/状/名）',
  grammar_morphology: '词性转换与派生',
  grammar_function_word: '功能词（介/冠/连/代）',
  listening_detail: '听力细节',
  listening_inference: '听力推理',
  writing_structure: '写作布局与衔接',
  other: '其他',
};

export const DIFFICULTY_LEVELS: readonly DifficultyLevel[] = [
  'critical',
  'warning',
  'mastered',
];

export interface DifficultyPalette {
  icon: string;
  label: string;
  description: string;
  /** Default (unselected) chip classes. */
  chip: string;
  /** Selected chip classes. */
  active: string;
  /** Accent text class. */
  text: string;
}

/** Three-tier wrong-question palette: red / amber / emerald. */
export const DIFFICULTY_COLORS: Record<DifficultyLevel, DifficultyPalette> = {
  critical: {
    icon: '🔴',
    label: '重灾',
    description: '重灾精讲（<50%）',
    chip: 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100',
    active: 'border-red-600 bg-red-600 text-white',
    text: 'text-red-600',
  },
  warning: {
    icon: '🟡',
    label: '易错',
    description: '易错点拨（50–75%）',
    chip: 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100',
    active: 'border-amber-500 bg-amber-500 text-white',
    text: 'text-amber-600',
  },
  mastered: {
    icon: '🟢',
    label: '过关',
    description: '过关略过（>75%）',
    chip: 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100',
    active: 'border-emerald-600 bg-emerald-600 text-white',
    text: 'text-emerald-600',
  },
};

/** Convenience alias grouping the three labels/icons/descriptions. */
export const DIFFICULTY_META = DIFFICULTY_COLORS;

export const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  critical: '重灾',
  warning: '易错',
  mastered: '过关',
};

/** Look up a tag's Chinese display name, falling back to `其他` for unknown runtime values. */
export function getKnowledgeTagLabel(tag: KnowledgeTag): string {
  if (Object.prototype.hasOwnProperty.call(KNOWLEDGE_TAG_LABELS, tag)) {
    return KNOWLEDGE_TAG_LABELS[tag];
  }
  return KNOWLEDGE_TAG_LABELS.other;
}

/** Look up the full palette entry for a difficulty level. */
export function getDifficultyMeta(level: DifficultyLevel): DifficultyPalette {
  return DIFFICULTY_COLORS[level];
}
