import { describe, expect, it } from 'vitest';
import { DifficultyLevelSchema, KnowledgeTagSchema } from '../../../core/schema';
import type { DifficultyLevel, KnowledgeTag } from '../../../core/schema';
import {
  DIFFICULTY_COLORS,
  DIFFICULTY_LABELS,
  DIFFICULTY_LEVELS,
  DIFFICULTY_META,
  KNOWLEDGE_TAG_LABELS,
  getDifficultyMeta,
  getKnowledgeTagLabel,
} from '../labels';

/** Any label in this file must contain at least one CJK character. */
const CJK = /[\u4e00-\u9fff]/;

const SCHEMA_TAGS: readonly KnowledgeTag[] = KnowledgeTagSchema.options;
const SCHEMA_LEVELS: readonly DifficultyLevel[] = DifficultyLevelSchema.options;

/** Runtime value that is intentionally outside the `KnowledgeTag` union. */
const UNKNOWN_TAG: string = 'not_a_real_knowledge_tag';

describe('knowledge tag labels', () => {
  it('exposes exactly the 17 schema KnowledgeTags and nothing else', () => {
    expect(SCHEMA_TAGS).toHaveLength(17);
    expect(Object.keys(KNOWLEDGE_TAG_LABELS)).toHaveLength(17);
    expect(Object.keys(KNOWLEDGE_TAG_LABELS).sort()).toEqual([...SCHEMA_TAGS].sort());
  });

  it('maps every KnowledgeTag to a non-empty, distinct Chinese label', () => {
    const seen = new Set<string>();
    for (const tag of SCHEMA_TAGS) {
      const label = KNOWLEDGE_TAG_LABELS[tag];
      expect(typeof label).toBe('string');
      expect(label.trim().length).toBeGreaterThan(0);
      expect(CJK.test(label)).toBe(true);
      expect(seen.has(label)).toBe(false);
      seen.add(label);
      expect(getKnowledgeTagLabel(tag)).toBe(label);
    }
    expect(seen.size).toBe(SCHEMA_TAGS.length);
  });

  it('falls back to 其他 for an unknown runtime tag', () => {
    expect(getKnowledgeTagLabel(UNKNOWN_TAG as KnowledgeTag)).toBe(KNOWLEDGE_TAG_LABELS.other);
    expect(KNOWLEDGE_TAG_LABELS.other).toBe('其他');
    expect(getKnowledgeTagLabel('' as KnowledgeTag)).toBe(KNOWLEDGE_TAG_LABELS.other);
  });
});

describe('difficulty palette', () => {
  it('lists exactly the three schema difficulty levels in red/amber/green order', () => {
    expect(SCHEMA_LEVELS).toEqual(['critical', 'warning', 'mastered']);
    expect(DIFFICULTY_LEVELS).toEqual(['critical', 'warning', 'mastered']);
    expect(Array.from(DIFFICULTY_LEVELS)).toEqual(Array.from(DifficultyLevelSchema.options));
    expect(new Set(DIFFICULTY_LEVELS).size).toBe(3);
  });

  it('defines labels, icons, descriptions and classes for every level', () => {
    const icons = new Set<string>();
    const activeClasses = new Set<string>();
    for (const level of DIFFICULTY_LEVELS) {
      const palette = DIFFICULTY_COLORS[level];
      expect(palette).toBeDefined();
      expect(palette.icon.trim().length).toBeGreaterThan(0);
      expect(palette.label.trim().length).toBeGreaterThan(0);
      expect(CJK.test(palette.label)).toBe(true);
      expect(palette.description.trim().length).toBeGreaterThan(0);
      expect(CJK.test(palette.description)).toBe(true);
      for (const className of [palette.chip, palette.active, palette.text]) {
        expect(typeof className).toBe('string');
        expect(className.trim().length).toBeGreaterThan(0);
      }
      expect(palette.label).toBe(DIFFICULTY_LABELS[level]);
      expect(palette.icon).toBe(palette.icon.trim());
      expect(icons.has(palette.icon)).toBe(false);
      expect(activeClasses.has(palette.active)).toBe(false);
      icons.add(palette.icon);
      activeClasses.add(palette.active);
      expect(getDifficultyMeta(level)).toBe(palette);
    }
    expect(Object.keys(DIFFICULTY_COLORS).sort()).toEqual([...DIFFICULTY_LEVELS].sort());
    expect(Object.keys(DIFFICULTY_LABELS).sort()).toEqual([...DIFFICULTY_LEVELS].sort());
    expect(icons.size).toBe(3);
    expect(activeClasses.size).toBe(3);
    expect(DIFFICULTY_META).toBe(DIFFICULTY_COLORS);
  });

  it('pins each level to its semantic palette family and Chinese label', () => {
    expect(DIFFICULTY_LABELS).toEqual({
      critical: '重灾',
      warning: '易错',
      mastered: '过关',
    });
    expect(DIFFICULTY_COLORS.critical.icon).toBe('🔴');
    expect(DIFFICULTY_COLORS.warning.icon).toBe('🟡');
    expect(DIFFICULTY_COLORS.mastered.icon).toBe('🟢');
    expect(DIFFICULTY_COLORS.critical.text).toContain('red');
    expect(DIFFICULTY_COLORS.warning.text).toContain('amber');
    expect(DIFFICULTY_COLORS.mastered.text).toContain('emerald');
    for (const level of DIFFICULTY_LEVELS) {
      expect(DIFFICULTY_COLORS[level].active).not.toBe(DIFFICULTY_COLORS[level].chip);
    }
  });
});
