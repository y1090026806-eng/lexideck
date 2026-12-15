import type { BlockType } from '../schema';
import type { BlockPlugin, RegisteredBlockPlugin } from './block-plugin';

export * from './step-types';
export * from './block-plugin';

/**
 * Runtime registry of block plugins keyed by `BlockType`.
 *
 * Blocks are rendered exclusively through plugins registered here, so the
 * presenter never hard-codes a `switch` over block types. Each factory call
 * returns an isolated registry backed by its own `Map`; the module also
 * exports one shared `blockRegistry` singleton for the app.
 */
export interface BlockRegistry {
  /**
   * Register `plugin` under its `type`.
   *
   * Throws an `Error` when `plugin` is malformed or when `plugin.type` is
   * already registered. A failed call never mutates the registry: the
   * previously registered plugin (if any) stays in place and no partial entry
   * is written.
   */
  register<T extends BlockType>(plugin: BlockPlugin<T>): void;

  /**
   * Look up the plugin for `type`, narrowed to the matching `BlockPlugin<T>`
   * so callers get typed `getStepTargets`/renderers without casts.
   */
  get<T extends BlockType>(type: T): BlockPlugin<T> | undefined;

  /** True when a plugin for `type` is currently registered. */
  has(type: string): boolean;

  /**
   * Registered plugins in insertion order. Always returns a fresh array, so
   * mutating the result cannot affect the registry.
   */
  list(): RegisteredBlockPlugin[];

  /** Remove the plugin for `type`; returns whether one was registered. */
  unregister(type: string): boolean;
}

const RENDERER_KEYS = ['TeachView', 'QuickEditView', 'PrintView'] as const;

/** React components are functions (function/class components) or exotic component objects (e.g. memo). */
function isRenderableComponent(value: unknown): boolean {
  return typeof value === 'function' || (typeof value === 'object' && value !== null);
}

/**
 * Validate the value is an object carrying a non-empty `type` and return that
 * type. Runs before the duplicate check so invalid input fails fast with a
 * precise message instead of a confusing "already registered".
 */
function readPluginType(plugin: unknown): string {
  if (typeof plugin !== 'object' || plugin === null) {
    const received = plugin === null ? 'null' : typeof plugin;
    throw new Error(`Invalid block plugin: expected an object, received ${received}.`);
  }
  const candidate = plugin as Record<string, unknown>;
  if (typeof candidate.type !== 'string' || candidate.type.trim() === '') {
    throw new Error('Invalid block plugin: "type" must be a non-empty string.');
  }
  return candidate.type;
}

/** Validate the remaining runtime contract of a plugin before it is stored. */
function assertPluginShape(type: string, plugin: unknown): void {
  const candidate = plugin as Record<string, unknown>;
  if (typeof candidate.displayName !== 'string' || candidate.displayName.trim() === '') {
    throw new Error(`Invalid block plugin "${type}": "displayName" must be a non-empty string.`);
  }
  if (candidate.description !== undefined && typeof candidate.description !== 'string') {
    throw new Error(`Invalid block plugin "${type}": "description" must be a string when provided.`);
  }
  if (typeof candidate.getStepTargets !== 'function') {
    throw new Error(`Invalid block plugin "${type}": "getStepTargets" must be a function.`);
  }
  for (const key of RENDERER_KEYS) {
    if (!isRenderableComponent(candidate[key])) {
      throw new Error(`Invalid block plugin "${type}": "${key}" must be a React component.`);
    }
  }
}

class MapBlockRegistry implements BlockRegistry {
  private readonly plugins = new Map<string, RegisteredBlockPlugin>();

  register<T extends BlockType>(plugin: BlockPlugin<T>): void {
    const type = readPluginType(plugin);
    if (this.plugins.has(type)) {
      throw new Error(
        `Block plugin type "${type}" is already registered; unregister it before registering a replacement.`,
      );
    }
    assertPluginShape(type, plugin);
    // `BlockPlugin<T>` is invariant in `T` (its renderers consume `BlockOfType<T>`),
    // so the registered union cannot be produced by a direct assignment. The
    // runtime shape was validated above and `get<T>` narrows the value back.
    this.plugins.set(type, plugin as unknown as RegisteredBlockPlugin);
  }

  get<T extends BlockType>(type: T): BlockPlugin<T> | undefined {
    const plugin = this.plugins.get(type);
    return plugin as BlockPlugin<T> | undefined;
  }

  has(type: string): boolean {
    return this.plugins.has(type);
  }

  list(): RegisteredBlockPlugin[] {
    return [...this.plugins.values()];
  }

  unregister(type: string): boolean {
    return this.plugins.delete(type);
  }
}

/** Create an isolated registry instance (one `Map` per returned registry). */
export function createBlockRegistry(): BlockRegistry {
  return new MapBlockRegistry();
}

/** Shared application-wide registry. Tests must clean up anything they register. */
export const blockRegistry: BlockRegistry = createBlockRegistry();

export default blockRegistry;
