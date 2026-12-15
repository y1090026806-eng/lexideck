import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import {
  ClassProfileSchema, CURRENT_SCHEMA_VERSION, MIGRATIONS, MemoryEventSchema, SchemaMigrationError,
  migrateClassProfile, migrateMaterial, migrateMemoryEvent, runMigrations,
  type PersistedEntityKind, type RunMigrationsOptions, type SchemaMigration,
} from '../index';

const T = 1_700_000_000_000;
const step = (from: number, to: number, migrate: SchemaMigration['migrate']): SchemaMigration => ({ from, to, migrate });
const MATERIAL_V1 = { id: 'm1', title: '周测讲评', blocks: [], createdAt: T, updatedAt: T };
const WORD_LOOKUP_EVENT = { id: 'e1', type: 'WORD_LOOKUP', classId: 'c1', materialId: 'm1', blockId: 'b1', word: 'felt', lemma: 'feel', createdAt: T };
const QUESTION_RESULT_EVENT = { id: 'e2', type: 'QUESTION_RESULT', classId: 'c1', materialId: 'm1', blockId: 'b1', questionId: 'q1', questionNumber: '21', knowledgeTag: 'reading_detail', difficulty: 'critical', updatedAt: T };
const SAVED_SENTENCE_EVENT = { id: 'e3', type: 'SAVED_SENTENCE', classId: 'c1', materialId: 'm1', sentence: 'Not until the speech ended did he relax.', createdAt: T };
const ANNOTATION_EVENT = { id: 'e4', type: 'ANNOTATION', classId: 'c1', materialId: 'm1', blockId: 'b1', paragraphId: 'p1', startOffset: 4, endOffset: 16, style: 'highlight', createdAt: T };

describe('MIGRATIONS 基线与 SchemaMigrationError', () => {
  it('v1 基线的四类实体均无迁移步骤', () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(1);
    expect(Object.keys(MIGRATIONS).sort()).toEqual(['class_profile', 'material', 'media_asset', 'memory_event']);
    expect(MIGRATIONS.material).toEqual([]);
    expect(MIGRATIONS.class_profile).toEqual([]);
    expect(MIGRATIONS.memory_event).toEqual([]);
    expect(MIGRATIONS.media_asset).toEqual([]);
  });

  it('SchemaMigrationError 携带 kind/version/detail 并生成可读消息', () => {
    const err = new SchemaMigrationError('material', 2, 'boom');
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(SchemaMigrationError);
    expect(err.name).toBe('SchemaMigrationError');
    expect(err.kind).toBe('material');
    expect(err.version).toBe(2);
    expect(err.detail).toBe('boom');
    expect(err.message).toBe('[material] schema v2: boom');
  });
});

describe('runMigrations：注入链、执行顺序与纯函数性', () => {
  it('按 from→to 顺序执行 1→2→3 并盖章最终版本', () => {
    const order: string[] = [];
    const migrations: SchemaMigration[] = [
      step(1, 2, (data) => { order.push('1->2'); return { ...data, name: 'v2' }; }),
      step(2, 3, (data) => { order.push('2->3'); return { ...data, name: 'v3' }; }),
    ];
    const input = { id: 'm1', name: 'v1' };
    const result = runMigrations('material', input, { migrations, targetVersion: 3 });
    expect(order).toEqual(['1->2', '2->3']);
    expect(result).toEqual({ id: 'm1', name: 'v3', schemaVersion: 3 });
    expect(input).toEqual({ id: 'm1', name: 'v1' });
    expect(input).not.toHaveProperty('schemaVersion');
  });

  it('只选匹配 from 的步骤，忽略数组顺序与无关步骤', () => {
    const order: string[] = [];
    const migrations: SchemaMigration[] = [
      step(5, 6, (data) => { order.push('5->6'); return data; }),
      step(2, 3, (data) => { order.push('2->3'); return { ...data, v3: true }; }),
      step(1, 2, (data) => { order.push('1->2'); return { ...data, v2: true }; }),
    ];
    expect(runMigrations('material', { id: 'm1' }, { migrations, targetVersion: 3 })).toEqual({ id: 'm1', v2: true, v3: true, schemaVersion: 3 });
    expect(order).toEqual(['1->2', '2->3']);
  });

  it('targetVersion 支持只迁到中间版本、停在 v1 或显式等于当前版本', () => {
    const migrations: SchemaMigration[] = [
      step(1, 2, (data) => ({ ...data, v2: true })),
      step(2, 3, (data) => ({ ...data, v3: true })),
    ];
    expect(runMigrations('material', { id: 'm1' }, { migrations, targetVersion: 2 })).toEqual({ id: 'm1', v2: true, schemaVersion: 2 });
    expect(runMigrations('material', { id: 'm1' }, { migrations, targetVersion: 1 })).toEqual({ id: 'm1', schemaVersion: 1 });
    expect(runMigrations('material', { id: 'm1' }, { migrations, targetVersion: 3 })).toEqual({ id: 'm1', v2: true, v3: true, schemaVersion: 3 });
    expect(runMigrations('material', { id: 'm1', schemaVersion: 2 }, { migrations, targetVersion: 2 })).toEqual({ id: 'm1', schemaVersion: 2 });
  });

  it('默认使用 MIGRATIONS 注册表：v1 数据原样通过', () => {
    expect(runMigrations('material', { id: 'm1' })).toEqual({ id: 'm1', schemaVersion: 1 });
    expect(runMigrations('memory_event', { id: 'e1', schemaVersion: 1 })).toEqual({ id: 'e1', schemaVersion: 1 });
  });

  it('入参不可变：不修改原对象、不写入 schemaVersion，返回新对象', () => {
    const input = { id: 'm1', name: '高一(3)班', grade: '高一' };
    const migrations: SchemaMigration[] = [step(1, 2, (data) => ({ ...data, grade: '高二' }))];
    expect(runMigrations('class_profile', input, { migrations, targetVersion: 2 })).toEqual({ id: 'm1', name: '高一(3)班', grade: '高二', schemaVersion: 2 });
    expect(input).toEqual({ id: 'm1', name: '高一(3)班', grade: '高一' });
    expect(input).not.toHaveProperty('schemaVersion');
    const unchanged = runMigrations('class_profile', input, { migrations: [], targetVersion: 1 });
    expect(unchanged).toEqual({ ...input, schemaVersion: 1 });
    expect(unchanged).not.toBe(input);
    expect(input).not.toHaveProperty('schemaVersion');
  });

  it('步骤无法伪造版本号：pipeline 以 to 覆盖 schemaVersion', () => {
    const result = runMigrations('material', { id: 'm1' }, { migrations: [step(1, 2, (data) => ({ ...data, schemaVersion: 99 }))], targetVersion: 2 });
    expect(result).toEqual({ id: 'm1', schemaVersion: 2 });
  });

  it('保留步骤未删除的字段（含未知字段，不静默丢弃）', () => {
    const result = runMigrations('material', { id: 'm1', legacyField: { keep: true } }, { migrations: [step(1, 2, (data) => ({ ...data, added: 'x' }))], targetVersion: 2 });
    expect(result).toEqual({ id: 'm1', legacyField: { keep: true }, added: 'x', schemaVersion: 2 });
  });
});

type Kind = PersistedEntityKind;
const ERROR_CASES: Array<[string, Kind, unknown, RunMigrationsOptions, number, string]> = [
  ['null 输入', 'material', null, {}, 0, 'persisted record must be a plain object'],
  ['数组输入', 'material', [], {}, 0, 'persisted record must be a plain object'],
  ['字符串输入', 'material', 'raw', {}, 0, 'persisted record must be a plain object'],
  ['undefined 输入', 'material', undefined, {}, 0, 'persisted record must be a plain object'],
  ['targetVersion=0', 'material', { id: 'm1' }, { targetVersion: 0 }, 0, 'targetVersion must be a positive integer'],
  ['targetVersion=-1', 'material', { id: 'm1' }, { targetVersion: -1 }, -1, 'targetVersion must be a positive integer'],
  ['targetVersion=1.5', 'material', { id: 'm1' }, { targetVersion: 1.5 }, 1.5, 'targetVersion must be a positive integer'],
  ['schemaVersion 非数字', 'material', { id: 'm1', schemaVersion: '2' }, {}, 0, 'schemaVersion must be a positive integer, received "2"'],
  ['schemaVersion 非整数', 'material', { id: 'm1', schemaVersion: 1.5 }, {}, 1.5, 'schemaVersion must be a positive integer, received 1.5'],
  ['schemaVersion=0', 'material', { id: 'm1', schemaVersion: 0 }, {}, 0, 'schemaVersion must be a positive integer, received 0'],
  ['缺失迁移路径（v1→v3 无步骤）', 'material', { id: 'm1' }, { migrations: [], targetVersion: 3 }, 1, 'no migration registered from v1 toward v3'],
  ['迁移链中断（缺 2→3）', 'class_profile', { id: 'c1' }, { migrations: [step(1, 2, (data) => ({ ...data, v2: true }))], targetVersion: 3 }, 2, 'no migration registered from v2 toward v3'],
  ['未来版本降级（v2→v1）', 'material', { id: 'm1', schemaVersion: 2 }, {}, 2, 'cannot downgrade from v2 to v1'],
  ['目标版本低于当前版本（v3→v2）', 'material', { id: 'm1', schemaVersion: 3 }, { targetVersion: 2 }, 3, 'cannot downgrade from v3 to v2'],
  ['未来版本无迁移路径（v2→v3）', 'memory_event', { id: 'e1', schemaVersion: 2 }, { targetVersion: 3, migrations: [] }, 2, 'no migration registered from v2 toward v3'],
  ['迁移不前进（to==from）', 'material', { id: 'm1' }, { migrations: [step(1, 1, (data) => data)], targetVersion: 2 }, 1, 'migration must advance to a higher version, received v1'],
  ['迁移倒退（to<from）', 'material', { id: 'm1' }, { migrations: [step(1, 0, (data) => data)], targetVersion: 2 }, 1, 'migration must advance to a higher version, received v0'],
  ['迁移 to 非整数', 'material', { id: 'm1' }, { migrations: [step(1, 1.5, (data) => data)], targetVersion: 2 }, 1, 'migration must advance to a higher version, received v1.5'],
  ['迁移 overshoot（1→3，target=2）', 'material', { id: 'm1' }, { migrations: [step(1, 3, (data) => data)], targetVersion: 2 }, 1, 'migration v1 -> v3 overshoots target v2'],
  ['迁移返回 null', 'material', { id: 'm1' }, { migrations: [step(1, 2, () => null as unknown as Record<string, unknown>)], targetVersion: 2 }, 1, 'migration v1 -> v2 must return a plain object'],
  ['迁移返回数组', 'material', { id: 'm1' }, { migrations: [step(1, 2, () => [] as unknown as Record<string, unknown>)], targetVersion: 2 }, 1, 'migration v1 -> v2 must return a plain object'],
];

describe('runMigrations：错误路径', () => {
  it.each(ERROR_CASES)('%s → SchemaMigrationError 且不污染入参', (_name, kind, input, options, version, detail) => {
    const before = input !== null && typeof input === 'object' && !Array.isArray(input) ? { ...input } : input;
    let err: SchemaMigrationError | undefined;
    try {
      runMigrations(kind, input, options);
    } catch (error) {
      if (error instanceof SchemaMigrationError) err = error;
      else throw error;
    }
    expect(err).toBeInstanceOf(SchemaMigrationError);
    expect(err?.kind).toBe(kind);
    expect(err?.version).toEqual(version);
    expect(err?.detail).toBe(detail);
    expect(err?.message).toBe(`[${kind}] schema v${version}: ${detail}`);
    expect(input).toEqual(before);
  });
});

describe('migrateMaterial / migrateClassProfile / migrateMemoryEvent 封装', () => {
  it('缺省 v1 输入经迁移和 Zod 校验后补齐默认值', () => {
    const materialInput = { ...MATERIAL_V1 };
    expect(migrateMaterial(materialInput)).toEqual({
      schemaVersion: 1, id: 'm1', title: '周测讲评', sourceType: 'custom', tags: [], contextVocab: [], blocks: [], createdAt: T, updatedAt: T,
    });
    expect(materialInput).not.toHaveProperty('schemaVersion');
    expect(migrateClassProfile({ id: 'c1', name: '高一(3)班', createdAt: T })).toEqual({
      schemaVersion: 1, id: 'c1', name: '高一(3)班', grade: '高一', createdAt: T,
    });
  });

  it('migrateMemoryEvent 按 4 类事件分别补齐 schemaVersion 与默认值', () => {
    expect(migrateMemoryEvent(WORD_LOOKUP_EVENT)).toEqual({ ...WORD_LOOKUP_EVENT, schemaVersion: 1, flaggedAsTricky: false });
    expect(migrateMemoryEvent(QUESTION_RESULT_EVENT)).toEqual({ ...QUESTION_RESULT_EVENT, schemaVersion: 1 });
    expect(migrateMemoryEvent(SAVED_SENTENCE_EVENT)).toEqual({ ...SAVED_SENTENCE_EVENT, schemaVersion: 1, themeTags: [] });
    expect(migrateMemoryEvent(ANNOTATION_EVENT)).toEqual({ ...ANNOTATION_EVENT, schemaVersion: 1, color: 'yellow' });
  });

  it('非对象输入由 runMigrations 拒绝（SchemaMigrationError，而非 ZodError）', () => {
    for (const call of [() => migrateMaterial(null), () => migrateClassProfile('x'), () => migrateMemoryEvent(42)]) {
      expect(call).toThrow(SchemaMigrationError);
    }
  });

  it.each([
    ['material 缺 title', migrateMaterial, { id: 'm1', blocks: [], createdAt: T, updatedAt: T }],
    ['class_profile 缺 name', migrateClassProfile, { id: 'c1', createdAt: T }],
    ['memory_event 未知 type', migrateMemoryEvent, { id: 'e1', type: 'NOTE', classId: 'c1', materialId: 'm1' }],
  ] as Array<[string, (input: unknown) => unknown, unknown]>)('%s 经封装抛出 ZodError', (_name, fn, bad) => {
    expect(() => fn(bad)).toThrow(ZodError);
  });

  it('未来版本输入不可降级：三个封装均抛含 kind 的 SchemaMigrationError', () => {
    const cases: Array<[string, () => unknown]> = [
      ['material', () => migrateMaterial({ ...MATERIAL_V1, schemaVersion: 2 })],
      ['class_profile', () => migrateClassProfile({ id: 'c1', name: 'n', createdAt: T, schemaVersion: 2 })],
      ['memory_event', () => migrateMemoryEvent({ ...WORD_LOOKUP_EVENT, schemaVersion: 2 })],
    ];
    for (const [kind, call] of cases) {
      expect(call).toThrow(SchemaMigrationError);
      expect(call).toThrow(`[${kind}] schema v2: cannot downgrade from v2 to v1`);
    }
  });

  it('封装层拒绝非法 schemaVersion（0 / 1.5 / 字符串）', () => {
    for (const schemaVersion of [0, 1.5, '1']) {
      expect(() => migrateMaterial({ ...MATERIAL_V1, schemaVersion })).toThrow(SchemaMigrationError);
      expect(() => migrateClassProfile({ id: 'c1', name: 'n', createdAt: T, schemaVersion })).toThrow(SchemaMigrationError);
      expect(() => migrateMemoryEvent({ ...WORD_LOOKUP_EVENT, schemaVersion })).toThrow(SchemaMigrationError);
    }
  });
});

const VALID_EVENTS: Array<[string, unknown, Record<string, unknown>]> = [
  ['WORD_LOOKUP', WORD_LOOKUP_EVENT, { flaggedAsTricky: false }],
  ['QUESTION_RESULT', QUESTION_RESULT_EVENT, { difficulty: 'critical' }],
  ['SAVED_SENTENCE', SAVED_SENTENCE_EVENT, { themeTags: [] }],
  ['ANNOTATION', ANNOTATION_EVENT, { color: 'yellow' }],
];

describe('MemoryEventSchema：4 类事件、默认值与 accuracyRate 边界', () => {
  it.each(VALID_EVENTS)('%s 通过并补齐 schemaVersion 与默认值', (type, event, defaults) => {
    const parsed = MemoryEventSchema.parse(event);
    expect(parsed).toMatchObject({ type, schemaVersion: 1, ...defaults });
    expect(parsed).not.toBe(event);
  });

  it('WORD_LOOKUP / SAVED_SENTENCE / ANNOTATION 保留可选字段', () => {
    expect(MemoryEventSchema.parse({ ...WORD_LOOKUP_EVENT, contextMeaning: '感到', sentence: 'Tom felt nervous.', flaggedAsTricky: true }))
      .toMatchObject({ type: 'WORD_LOOKUP', contextMeaning: '感到', sentence: 'Tom felt nervous.', flaggedAsTricky: true, schemaVersion: 1 });
    expect(MemoryEventSchema.parse({ ...SAVED_SENTENCE_EVENT, zh: '直到演讲结束他才放松下来。', grammarNote: 'not until 置于句首部分倒装', themeTags: ['长难句', '倒装'] }))
      .toMatchObject({ zh: '直到演讲结束他才放松下来。', grammarNote: 'not until 置于句首部分倒装', themeTags: ['长难句', '倒装'], schemaVersion: 1 });
    for (const style of ['highlight', 'underline', 'wavy']) {
      expect(MemoryEventSchema.parse({ ...ANNOTATION_EVENT, style, color: 'blue', note: '此处为倒装' }))
        .toMatchObject({ style, color: 'blue', note: '此处为倒装', schemaVersion: 1 });
    }
  });

  it.each([0, 0.5, 42, 99.5, 100])('QUESTION_RESULT 接受 accuracyRate=%s', (accuracyRate) => {
    expect(MemoryEventSchema.parse({ ...QUESTION_RESULT_EVENT, accuracyRate })).toMatchObject({ type: 'QUESTION_RESULT', accuracyRate, schemaVersion: 1 });
  });

  it.each([-1, -0.1, 100.1, 101, Number.NaN, Number.POSITIVE_INFINITY])('QUESTION_RESULT 拒绝越界 accuracyRate=%s', (accuracyRate) => {
    const res = MemoryEventSchema.safeParse({ ...QUESTION_RESULT_EVENT, accuracyRate });
    expect(res.success).toBe(false);
    if (!res.success) expect(res.error.issues[0]?.path).toEqual(['accuracyRate']);
  });

  it('QUESTION_RESULT 省略 accuracyRate 时输出不含该键，接受 3 种 difficulty', () => {
    const parsed = MemoryEventSchema.parse(QUESTION_RESULT_EVENT);
    expect(parsed).toMatchObject({ type: 'QUESTION_RESULT', difficulty: 'critical', schemaVersion: 1 });
    expect(parsed).not.toHaveProperty('accuracyRate');
    for (const difficulty of ['critical', 'warning', 'mastered']) {
      expect(MemoryEventSchema.parse({ ...QUESTION_RESULT_EVENT, difficulty })).toMatchObject({ difficulty });
    }
  });

  const INVALID_EVENTS: Array<[string, unknown, Array<string | number>]> = [
    ['未知 type', { ...WORD_LOOKUP_EVENT, type: 'NOTE' }, ['type']],
    ['WORD_LOOKUP 缺 word', { ...WORD_LOOKUP_EVENT, word: undefined }, ['word']],
    ['WORD_LOOKUP 缺 lemma', { ...WORD_LOOKUP_EVENT, lemma: undefined }, ['lemma']],
    ['WORD_LOOKUP 非法 flaggedAsTricky', { ...WORD_LOOKUP_EVENT, flaggedAsTricky: 'yes' }, ['flaggedAsTricky']],
    ['WORD_LOOKUP 缺 createdAt', { ...WORD_LOOKUP_EVENT, createdAt: undefined }, ['createdAt']],
    ['QUESTION_RESULT 缺 questionId', { ...QUESTION_RESULT_EVENT, questionId: undefined }, ['questionId']],
    ['QUESTION_RESULT 缺 knowledgeTag', { ...QUESTION_RESULT_EVENT, knowledgeTag: undefined }, ['knowledgeTag']],
    ['QUESTION_RESULT 非法 knowledgeTag', { ...QUESTION_RESULT_EVENT, knowledgeTag: 'reading_guess' }, ['knowledgeTag']],
    ['QUESTION_RESULT 非法 difficulty', { ...QUESTION_RESULT_EVENT, difficulty: 'easy' }, ['difficulty']],
    ['SAVED_SENTENCE 缺 sentence', { ...SAVED_SENTENCE_EVENT, sentence: undefined }, ['sentence']],
    ['ANNOTATION 缺 blockId', { ...ANNOTATION_EVENT, blockId: undefined }, ['blockId']],
    ['ANNOTATION 缺 paragraphId', { ...ANNOTATION_EVENT, paragraphId: undefined }, ['paragraphId']],
    ['ANNOTATION 缺 style', { ...ANNOTATION_EVENT, style: undefined }, ['style']],
    ['ANNOTATION 非法 style', { ...ANNOTATION_EVENT, style: 'bold' }, ['style']],
    ['ANNOTATION 非法 color', { ...ANNOTATION_EVENT, color: 'purple' }, ['color']],
    ['ANNOTATION startOffset 非数字', { ...ANNOTATION_EVENT, startOffset: '4' }, ['startOffset']],
  ];

  it.each(INVALID_EVENTS)('拒绝非法 MemoryEvent：%s（错误定位 %j）', (_name, bad, path) => {
    const res = MemoryEventSchema.safeParse(bad);
    expect(res.success).toBe(false);
    if (!res.success) expect(res.error.issues[0]?.path).toEqual(path);
  });
});

describe('ClassProfileSchema：grade 默认值与非法输入', () => {
  it('最小合法输入补齐 schemaVersion 与 grade=高一', () => {
    expect(ClassProfileSchema.parse({ id: 'c1', name: '高一(3)班', createdAt: T })).toEqual({
      schemaVersion: 1, id: 'c1', name: '高一(3)班', grade: '高一', createdAt: T,
    });
    expect(ClassProfileSchema.parse({ id: 'c2', name: '高二(1)班', grade: '高二', createdAt: T })).toMatchObject({ grade: '高二', schemaVersion: 1 });
  });

  it.each([
    ['缺 name', { id: 'c1', createdAt: T }, ['name']],
    ['缺 id', { name: '高一(3)班', createdAt: T }, ['id']],
    ['缺 createdAt', { id: 'c1', name: '高一(3)班' }, ['createdAt']],
    ['grade 非字符串', { id: 'c1', name: '高一(3)班', grade: 1, createdAt: T }, ['grade']],
  ] as Array<[string, unknown, Array<string | number>]>)('拒绝非法 ClassProfile：%s', (_name, bad, path) => {
    const res = ClassProfileSchema.safeParse(bad);
    expect(res.success).toBe(false);
    if (!res.success) expect(res.error.issues[0]?.path).toEqual(path);
  });
});
