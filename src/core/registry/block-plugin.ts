import type { ComponentType } from 'react';
import type { Block, BlockType } from '../schema';
import type {
  BlockStepContext,
  QuestionResultsMap,
  RateQuestionHandler,
  SpotlightSnapshot,
  StageColumnView,
  StepPhase,
  StepTarget,
} from './step-types';

export type { BlockType } from '../schema';

/** Narrow a `Block` union member by its `type` discriminator. */
export type BlockOfType<T extends BlockType> = Extract<Block, { type: T }>;

export interface BlockTeachProps<T extends BlockType> {
  block: BlockOfType<T>;
  mode: 'teach' | 'prep';
  showTranslation: boolean;
  onlyDifficult: boolean;
  questionResults: QuestionResultsMap;
  onRateQuestion: RateQuestionHandler;
  spotlight: SpotlightSnapshot;
  onSpotlightJump: (questionId: string, phase?: StepPhase) => void;
  /**
   * Optional Task 07 extension: persist an in-place block update (e.g. binding
   * an audio asset or saving calibrated segment times). Existing four blocks
   * ignore it; `TeachStagePage` wires it to `saveBlockEdit`.
   */
  onUpdateBlock?: (next: BlockOfType<T>) => void | Promise<void>;
  /**
   * Optional controlled column view (`both` / `passage` / `questions`) owned by
   * the teaching stage bottom dock for split-pane block types.
   */
  columnView?: StageColumnView;
  onColumnViewChange?: (next: StageColumnView) => void;
}

export interface BlockEditProps<T extends BlockType> {
  block: BlockOfType<T>;
  onChange: (next: BlockOfType<T>) => void;
}

export interface BlockPrintProps<T extends BlockType> {
  block: BlockOfType<T>;
  onlyDifficult: boolean;
  questionResults: QuestionResultsMap;
  includeAnswers: boolean;
}

/** A block plugin's renderers plus the metadata needed by the registry. */
export interface BlockPlugin<T extends BlockType> {
  type: T;
  displayName: string;
  description?: string;
  /** Optional factory to create a blank schema-valid block of this type. */
  createDefaultBlock?: (id: string) => BlockOfType<T>;
  /** Generic step targets for the presenter/spotlight engine. */
  getStepTargets: (block: BlockOfType<T>, ctx: BlockStepContext) => StepTarget[];
  /** Optional capability: true when the block supports split/passage/questions switching. */
  supportsColumnView?: (block: BlockOfType<T>) => boolean;
  TeachView: ComponentType<BlockTeachProps<T>>;
  QuickEditView: ComponentType<BlockEditProps<T>>;
  PrintView: ComponentType<BlockPrintProps<T>>;
}

/**
 * Union of every concrete plugin type. Stored in the registry's `Map` so the
 * lookup wrapper can narrow `get(type)` back to `BlockPlugin<T>`.
 */
export type RegisteredBlockPlugin = { [T in BlockType]: BlockPlugin<T> }[BlockType];

export type {
  BlockStepContext,
  QuestionResultsMap,
  RateQuestionHandler,
  SpotlightSnapshot,
  StageColumnView,
  StepPhase,
  StepTarget,
};
