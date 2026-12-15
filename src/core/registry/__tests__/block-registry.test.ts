import { afterEach, describe, expect, it } from 'vitest';
import defaultRegistry, {
  blockRegistry,
  createBlockRegistry,
  type BlockPlugin,
  type BlockRegistry,
  type RegisteredBlockPlugin,
} from '../index';
import {
  allQuestionsContext,
  captureError,
  readingBlock,
  readingPlugin,
  ReadingEditView,
  ReadingPrintView,
  ReadingTeachView,
  writingBlock,
  writingPlugin,
  WritingTeachView,
} from './fixtures';

// Safety net: every test starts with an empty shared singleton, even if one
// fails mid-way before its own try/finally cleanup runs.
afterEach(() => {
  for (const plugin of blockRegistry.list()) {
    blockRegistry.unregister(plugin.type);
  }
});

describe('createBlockRegistry', () => {
  it('registers plugins and narrows get() per BlockType', () => {
    const registry = createBlockRegistry();
    registry.register(readingPlugin);
    registry.register(writingPlugin);

    expect(registry.has('reading_mcq')).toBe(true);
    expect(registry.has('writing_lab')).toBe(true);

    const reading: BlockPlugin<'reading_mcq'> | undefined = registry.get('reading_mcq');
    expect(reading).toBe(readingPlugin);
    expect(reading?.type).toBe('reading_mcq');
    expect(reading?.displayName).toBe('阅读理解');
    expect(reading?.TeachView).toBe(ReadingTeachView);
    expect(reading?.QuickEditView).toBe(ReadingEditView);
    expect(reading?.PrintView).toBe(ReadingPrintView);
    expect(reading?.getStepTargets(readingBlock, allQuestionsContext)).toEqual([
      { questionId: 'q-1', questionNumber: '1', evidenceAnchorId: 'anchor-1', paragraphId: 'para-1' },
      { questionId: 'q-2', questionNumber: '2', evidenceAnchorId: undefined, paragraphId: undefined },
    ]);
    expect(
      reading?.getStepTargets(readingBlock, {
        onlyDifficult: true,
        questionResults: { 'q-1': { difficulty: 'critical' }, 'q-2': { difficulty: 'mastered' } },
      }),
    ).toEqual([
      { questionId: 'q-1', questionNumber: '1', evidenceAnchorId: 'anchor-1', paragraphId: 'para-1' },
    ]);

    const writing: BlockPlugin<'writing_lab'> | undefined = registry.get('writing_lab');
    expect(writing).toBe(writingPlugin);
    expect(writing?.type).toBe('writing_lab');
    expect(writing?.displayName).toBe('写作实验室');
    expect(writing?.TeachView).toBe(WritingTeachView);
    expect(writing?.getStepTargets(writingBlock, allQuestionsContext)).toEqual([
      { questionId: 'writing-step-1', questionNumber: 'Opening' },
      { questionId: 'writing-step-2', questionNumber: 'Body' },
    ]);
  });

  it('reports membership with has() and returns undefined for unregistered types', () => {
    const registry = createBlockRegistry();
    expect(registry.has('reading_mcq')).toBe(false);
    expect(registry.has('writing_lab')).toBe(false);
    expect(registry.has('not_a_block_type')).toBe(false);
    expect(registry.get('reading_mcq')).toBeUndefined();
    expect(registry.get('writing_lab')).toBeUndefined();

    registry.register(readingPlugin);
    expect(registry.has('reading_mcq')).toBe(true);
    expect(registry.has('writing_lab')).toBe(false);
    expect(registry.has('not_a_block_type')).toBe(false);
    expect(registry.get('reading_mcq')).toBe(readingPlugin);
    expect(registry.get('writing_lab')).toBeUndefined();
  });

  it('lists plugins in insertion order and returns a defensive copy', () => {
    const registry = createBlockRegistry();
    registry.register(readingPlugin);
    registry.register(writingPlugin);

    const listed: RegisteredBlockPlugin[] = registry.list();
    expect(listed).toEqual([readingPlugin, writingPlugin]);
    expect(listed.map((plugin) => plugin.type)).toEqual(['reading_mcq', 'writing_lab']);
    expect(registry.list()).not.toBe(listed);
    expect(registry.list()).toEqual([readingPlugin, writingPlugin]);

    listed.push(readingPlugin);
    listed.reverse();
    expect(registry.list()).toEqual([readingPlugin, writingPlugin]);

    registry.unregister('reading_mcq');
    expect(registry.list()).toEqual([writingPlugin]);
    registry.register(readingPlugin);
    expect(registry.list().map((plugin) => plugin.type)).toEqual(['writing_lab', 'reading_mcq']);
  });

  it('rejects duplicate registration with a clear error and keeps the original plugin', () => {
    const registry = createBlockRegistry();
    registry.register(readingPlugin);
    const replacement: BlockPlugin<'reading_mcq'> = {
      ...readingPlugin,
      displayName: '阅读理解（替换版）',
    };

    const error = captureError(() => registry.register(replacement));
    expect(error).toBeInstanceOf(Error);
    expect(error instanceof Error ? error.message : '').toMatch(/already registered/i);
    expect(error instanceof Error ? error.message : '').toContain('reading_mcq');
    expect(registry.get('reading_mcq')).toBe(readingPlugin);
    expect(registry.list()).toEqual([readingPlugin]);
    expect(registry.has('reading_mcq')).toBe(true);

    // Even a replacement that is also malformed reports the duplicate first.
    const malformedReplacement = {
      ...readingPlugin,
      displayName: '重复且缺字段',
      TeachView: undefined,
    } as unknown as BlockPlugin<'reading_mcq'>;
    const duplicateError = captureError(() => registry.register(malformedReplacement));
    expect(duplicateError).toBeInstanceOf(Error);
    expect(duplicateError instanceof Error ? duplicateError.message : '').toMatch(
      /already registered/i,
    );
    expect(registry.get('reading_mcq')).toBe(readingPlugin);
    expect(registry.list()).toHaveLength(1);
  });

  it('unregisters plugins, reports whether they existed, and allows re-registering', () => {
    const registry = createBlockRegistry();
    registry.register(readingPlugin);
    registry.register(writingPlugin);

    expect(registry.unregister('reading_mcq')).toBe(true);
    expect(registry.unregister('reading_mcq')).toBe(false);
    expect(registry.has('reading_mcq')).toBe(false);
    expect(registry.get('reading_mcq')).toBeUndefined();
    expect(registry.list()).toEqual([writingPlugin]);

    expect(registry.unregister('writing_lab')).toBe(true);
    expect(registry.list()).toEqual([]);
    expect(registry.unregister('pure_reading')).toBe(false);

    registry.register(readingPlugin);
    expect(registry.get('reading_mcq')).toBe(readingPlugin);
    expect(registry.list()).toEqual([readingPlugin]);
  });

  it('keeps factory-created registries isolated from each other', () => {
    const first: BlockRegistry = createBlockRegistry();
    const second: BlockRegistry = createBlockRegistry();
    expect(first).not.toBe(second);
    expect(first).not.toBe(blockRegistry);
    expect(createBlockRegistry()).not.toBe(blockRegistry);
    expect(first.list()).toEqual([]);
    expect(second.list()).toEqual([]);

    first.register(readingPlugin);
    second.register(writingPlugin);
    expect(first.get('reading_mcq')).toBe(readingPlugin);
    expect(first.get('writing_lab')).toBeUndefined();
    expect(first.has('writing_lab')).toBe(false);
    expect(second.get('writing_lab')).toBe(writingPlugin);
    expect(second.get('reading_mcq')).toBeUndefined();
    expect(second.has('reading_mcq')).toBe(false);
    expect(first.list()).toEqual([readingPlugin]);
    expect(second.list()).toEqual([writingPlugin]);

    second.register(readingPlugin);
    expect(first.unregister('reading_mcq')).toBe(true);
    expect(first.get('reading_mcq')).toBeUndefined();
    expect(second.get('reading_mcq')).toBe(readingPlugin);
    expect(second.list()).toEqual([writingPlugin, readingPlugin]);
  });
});

describe('blockRegistry singleton', () => {
  it('exports one shared instance as both default and named export', () => {
    expect(defaultRegistry).toBe(blockRegistry);
    expect(blockRegistry.list()).toEqual([]);

    try {
      blockRegistry.register(readingPlugin);
      expect(blockRegistry.get('reading_mcq')).toBe(readingPlugin);

      const local = createBlockRegistry();
      local.register(writingPlugin);
      expect(local.get('writing_lab')).toBe(writingPlugin);
      expect(blockRegistry.has('writing_lab')).toBe(false);
      expect(blockRegistry.get('writing_lab')).toBeUndefined();
      expect(blockRegistry.list()).toEqual([readingPlugin]);
    } finally {
      blockRegistry.unregister('reading_mcq');
    }
    expect(blockRegistry.list()).toEqual([]);
    expect(blockRegistry.has('reading_mcq')).toBe(false);
  });

  it('supports registering and cleaning up plugins on the shared singleton', () => {
    expect(blockRegistry.list()).toEqual([]);
    try {
      blockRegistry.register(readingPlugin);
      blockRegistry.register(writingPlugin);
      expect(blockRegistry.list().map((plugin) => plugin.type)).toEqual([
        'reading_mcq',
        'writing_lab',
      ]);
      expect(blockRegistry.get('writing_lab')).toBe(writingPlugin);
      expect(blockRegistry.unregister('reading_mcq')).toBe(true);
      expect(blockRegistry.has('reading_mcq')).toBe(false);
    } finally {
      blockRegistry.unregister('reading_mcq');
      blockRegistry.unregister('writing_lab');
    }
    expect(blockRegistry.list()).toEqual([]);
    expect(blockRegistry.has('reading_mcq')).toBe(false);
    expect(blockRegistry.has('writing_lab')).toBe(false);
  });
});
