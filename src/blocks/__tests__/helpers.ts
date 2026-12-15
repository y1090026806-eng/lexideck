import { createBlockRegistry } from '../../core/registry';
import type { BlockPlugin } from '../../core/registry/block-plugin';
import type { BlockStepContext, QuestionResultsMap } from '../../core/registry/step-types';
import type { BlockType } from '../../core/schema';
import { registerCoreBlocks } from '../index';

/** Isolated registry shared by the filter-consistency tests of one file. */
export const registry = createBlockRegistry();
registerCoreBlocks(registry);

export function corePlugin<T extends BlockType>(type: T): BlockPlugin<T> {
  const plugin = registry.get(type);
  if (plugin === undefined) {
    throw new Error(`Core plugin "${type}" is not registered.`);
  }
  return plugin;
}

/** Read the id suffix of every element matching `selector` (e.g. card ids). */
export function idsWithin(container: HTMLElement, selector: string, prefix: string): string[] {
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).map((element) =>
    (element.getAttribute('data-testid') ?? '').slice(prefix.length),
  );
}

export function stepContext(
  onlyDifficult: boolean,
  questionResults: QuestionResultsMap,
): BlockStepContext {
  return { onlyDifficult, questionResults };
}
