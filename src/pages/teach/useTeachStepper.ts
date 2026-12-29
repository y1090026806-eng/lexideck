/**
 * Thin bridge between the active block plugin and the shared presenter
 * stepper: the plugin owns the beat targets, the shared hook owns the state
 * machine and the keyboard listener (PageDown / PageUp / Escape).
 */
import { useMemo } from 'react';
import type { Block } from '../../core/schema';
import type { BlockPlugin, BlockType } from '../../core/registry/block-plugin';
import type { QuestionResultsMap, StepTarget } from '../../core/registry/step-types';
import { usePresenterStepper } from '../../shared/spotlight';
import type { PresenterStepperApi } from '../../shared/spotlight';

/** Stable empty target list so an empty block keeps the stepper state stable. */
const EMPTY_TARGETS: StepTarget[] = [];

export interface TeachStepperOptions {
  plugin: BlockPlugin<BlockType> | undefined;
  block: Block | undefined;
  onlyDifficult: boolean;
  questionResults: QuestionResultsMap;
  /** Teaching state only: in prep mode the clicker must not step. */
  enabled: boolean;
}

export function useTeachStepper({
  plugin,
  block,
  onlyDifficult,
  questionResults,
  enabled,
}: TeachStepperOptions): PresenterStepperApi {
  const targets = useMemo<StepTarget[]>(() => {
    if (plugin === undefined || block === undefined) return EMPTY_TARGETS;
    return plugin.getStepTargets(block, { onlyDifficult, questionResults });
  }, [plugin, block, onlyDifficult, questionResults]);

  return usePresenterStepper({ targets, enabled, navigationMode: 'question' });
}
