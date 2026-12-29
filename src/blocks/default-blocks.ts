import type { BlockType } from '../core/schema';
import type { BlockOfType, BlockPlugin } from '../core/registry/block-plugin';

type DefaultBlockFactoryMap = {
  [T in BlockType]: (id: string) => BlockOfType<T>;
};

export const DEFAULT_BLOCK_FACTORIES: DefaultBlockFactoryMap = {
  listening_sync: (id) => ({
    id,
    type: 'listening_sync',
    title: '听力分段精讲',
    structureNodes: [],
    keyExpressions: [],
    segments: [],
  }),
  reading_mcq: (id) => ({
    id,
    type: 'reading_mcq',
    title: '阅读理解',
    structureNodes: [],
    keyExpressions: [],
    paragraphs: [],
    questions: [],
  }),
  gap_matching: (id) => ({
    id,
    type: 'gap_matching',
    title: '七选五',
    structureNodes: [],
    keyExpressions: [],
    paragraphs: [],
    options: [],
    gaps: [],
  }),
  inline_choice: (id) => ({
    id,
    type: 'inline_choice',
    title: '完形填空',
    structureNodes: [],
    keyExpressions: [],
    paragraphs: [],
    blanks: [],
  }),
  inline_fill: (id) => ({
    id,
    type: 'inline_fill',
    title: '语法填空',
    structureNodes: [],
    keyExpressions: [],
    paragraphs: [],
    blanks: [],
  }),
  pure_reading: (id) => ({
    id,
    type: 'pure_reading',
    title: '泛读精讲',
    structureNodes: [],
    keyExpressions: [],
    paragraphs: [],
    complexSentences: [],
  }),
  sentence_drill: (id) => ({
    id,
    type: 'sentence_drill',
    title: '单句精练',
    structureNodes: [],
    keyExpressions: [],
    items: [],
  }),
  writing_lab: (id) => ({
    id,
    type: 'writing_lab',
    title: '写作讲评',
    structureNodes: [],
    keyExpressions: [],
    genre: 'applied',
    promptText: '',
    scaffoldingSteps: [],
    themeTags: [],
  }),
};

/** Attach a schema-valid default block factory when a plugin does not supply one. */
export function withDefaultBlockFactory<T extends BlockType>(
  plugin: BlockPlugin<T>,
): BlockPlugin<T> {
  if (plugin.createDefaultBlock !== undefined) return plugin;
  const factory = DEFAULT_BLOCK_FACTORIES[plugin.type];
  return {
    ...plugin,
    createDefaultBlock: factory,
  };
}
