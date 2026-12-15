import { describe, expect, it } from 'vitest';
import { blockRegistry, createBlockRegistry } from '../../core/registry';
import type { BlockPlugin } from '../../core/registry/block-plugin';
import { gapMatchingPlugin } from '../gap-matching';
import { CORE_BLOCK_PLUGINS, registerCoreBlocks } from '../index';
import { material } from './fixtures';

const V01_TYPES = ['reading_mcq', 'gap_matching', 'inline_choice', 'inline_fill'];
const CORE_TYPES = [
  ...V01_TYPES,
  'listening_sync',
  'pure_reading',
  'sentence_drill',
  'writing_lab',
];

describe('registerCoreBlocks', () => {
  it('exposes the eight core plugins in a deterministic order with complete contracts', () => {
    expect(CORE_BLOCK_PLUGINS.map((plugin) => plugin.type)).toEqual(CORE_TYPES);
    for (const plugin of CORE_BLOCK_PLUGINS) {
      expect(plugin.displayName.trim().length).toBeGreaterThan(0);
      expect(typeof plugin.getStepTargets).toBe('function');
      expect(plugin.TeachView).toBeDefined();
      expect(plugin.QuickEditView).toBeDefined();
      expect(plugin.PrintView).toBeDefined();
    }
    expect(material.blocks.map((block) => block.type)).toEqual(V01_TYPES);
  });

  it('registers all eight plugins into an empty registry and returns the count', () => {
    const registry = createBlockRegistry();
    expect(registerCoreBlocks(registry)).toBe(8);
    expect(registry.list().map((plugin) => plugin.type)).toEqual(CORE_TYPES);
    for (const type of CORE_TYPES) {
      expect(registry.has(type)).toBe(true);
    }
    expect(registry.get('reading_mcq')).toBe(CORE_BLOCK_PLUGINS[0]);
  });

  it('is idempotent: a second call registers nothing', () => {
    const registry = createBlockRegistry();
    expect(registerCoreBlocks(registry)).toBe(8);
    expect(registerCoreBlocks(registry)).toBe(0);
    expect(registry.list()).toHaveLength(CORE_TYPES.length);
  });

  it('preserves a plugin pre-registered for a core type and skips it', () => {
    const registry = createBlockRegistry();
    const customGap: BlockPlugin<'gap_matching'> = {
      ...gapMatchingPlugin,
      displayName: '自定义七选五',
    };
    registry.register(customGap);

    expect(registerCoreBlocks(registry)).toBe(7);
    expect(registry.get('gap_matching')).toBe(customGap);
    expect(registry.list().map((plugin) => plugin.type)).toEqual([
      'gap_matching',
      'reading_mcq',
      'inline_choice',
      'inline_fill',
      'listening_sync',
      'pure_reading',
      'sentence_drill',
      'writing_lab',
    ]);
  });

  it('preserves a pre-registered v0.3 plugin and appends the remaining core plugins', () => {
    const registry = createBlockRegistry();
    const custom: BlockPlugin<'pure_reading'> = {
      type: 'pure_reading',
      displayName: '自定义纯阅读',
      getStepTargets: () => [],
      TeachView: () => null,
      QuickEditView: () => null,
      PrintView: () => null,
    };
    registry.register(custom);

    expect(registerCoreBlocks(registry)).toBe(7);
    expect(registry.get('pure_reading')).toBe(custom);
    expect(registry.list().map((plugin) => plugin.type)).toEqual([
      'pure_reading',
      'reading_mcq',
      'gap_matching',
      'inline_choice',
      'inline_fill',
      'listening_sync',
      'sentence_drill',
      'writing_lab',
    ]);
  });

  it('defaults to the shared blockRegistry singleton and stays idempotent', () => {
    try {
      expect(registerCoreBlocks()).toBe(8);
      expect(registerCoreBlocks()).toBe(0);
      for (const type of CORE_TYPES) {
        expect(blockRegistry.has(type)).toBe(true);
      }
    } finally {
      for (const type of CORE_TYPES) {
        blockRegistry.unregister(type);
      }
    }
  });
});
