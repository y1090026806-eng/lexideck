/**
 * Core block plugin wiring for Task 05.
 *
 * `CORE_BLOCK_PLUGINS` lists the v0.1 block types in blueprint order
 * (reading_mcq, gap_matching, inline_choice, inline_fill) followed by the
 * v0.2 listening_sync plugin. `registerCoreBlocks`
 * installs them into a registry idempotently — a type that is already
 * registered (for example a custom plugin registered before calling us) is
 * left untouched, so the app shell can safely call this on every boot.
 */
import type { BlockType } from '../core/schema';
import type { BlockPlugin, BlockRegistry, RegisteredBlockPlugin } from '../core/registry';
import { blockRegistry } from '../core/registry';
import { withDefaultBlockFactory } from './default-blocks';
import { gapMatchingPlugin } from './gap-matching';
import { inlineChoicePlugin } from './inline-choice';
import { inlineFillPlugin } from './inline-fill';
import { listeningSyncPlugin } from './listening-sync';
import { pureReadingPlugin } from './pure-reading';
import { readingMcqPlugin } from './reading-mcq';
import { sentenceDrillPlugin } from './sentence-drill';
import { writingLabPlugin } from './writing-lab';

export const CORE_BLOCK_PLUGINS: readonly RegisteredBlockPlugin[] = [
  withDefaultBlockFactory(readingMcqPlugin),
  withDefaultBlockFactory(gapMatchingPlugin),
  withDefaultBlockFactory(inlineChoicePlugin),
  withDefaultBlockFactory(inlineFillPlugin),
  withDefaultBlockFactory(listeningSyncPlugin),
  withDefaultBlockFactory(pureReadingPlugin),
  withDefaultBlockFactory(sentenceDrillPlugin),
  withDefaultBlockFactory(writingLabPlugin),
];

export type CoreBlockPlugin = (typeof CORE_BLOCK_PLUGINS)[number];

function registerIfAbsent<T extends BlockType>(registry: BlockRegistry, plugin: BlockPlugin<T>): number {
  if (registry.has(plugin.type)) return 0;
  registry.register(withDefaultBlockFactory(plugin));
  return 1;
}

/**
 * Register all core block plugins into `registry` (defaults to the shared app
 * registry) and return how many were newly registered.
 *
 * Idempotent: re-running is a no-op for types already present, and plugins
 * registered before this call (e.g. a custom override for one type) are
 * preserved rather than overwritten.
 */
export function registerCoreBlocks(registry: BlockRegistry = blockRegistry): number {
  let registered = 0;
  // `BlockPlugin<T>` is invariant in `T`, so a union-typed loop variable cannot
  // be passed to `registry.register`; the explicit calls keep each plugin's
  // concrete type checked instead of casting.
  for (const plugin of CORE_BLOCK_PLUGINS) {
    if (registry.has(plugin.type)) continue;
    // All entries come from typed plugin literals wrapped with `withDefaultBlockFactory`.
    registered += registerIfAbsent(registry, plugin as BlockPlugin<BlockType>);
  }
  return registered;
}
