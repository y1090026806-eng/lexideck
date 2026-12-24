/**
 * Stage-level navigation and typography callbacks, extracted from
 * `TeachStagePage` so the page shell stays well under the 300-line redline
 * while Task 07 providers are added.
 */
import { useCallback } from 'react';
import { useAppStore } from '../../app/useAppStore';
import {
  BIG_SCREEN_FONT_PRESET,
  DESKTOP_FONT_PRESET,
  PASSAGE_FONT_SIZE_STEP,
  QUESTION_FONT_SIZE_STEP,
  isBigScreenFontPreset,
} from '../../app/font-settings';
import type { StepPhase } from '../../core/registry/step-types';

export interface StageHandlerDeps {
  clearFocus: () => void;
  jumpTo: (questionId: string, phase?: StepPhase) => void;
}

export interface StageHandlers {
  handleSelectBlock: (blockId: string) => void;
  handleSpotlightJump: (questionId: string, phase?: StepPhase) => void;
  handleBack: () => void;
  handleToggleStageMode: () => void;
  handlePassageFontDecrease: () => void;
  handlePassageFontIncrease: () => void;
  handleQuestionFontDecrease: () => void;
  handleQuestionFontIncrease: () => void;
  handleToggleBigScreenFont: () => void;
}

export function useStageHandlers({ clearFocus, jumpTo }: StageHandlerDeps): StageHandlers {
  const setActiveBlockId = useAppStore((state) => state.setActiveBlockId);
  const adjustPassageFontSize = useAppStore((state) => state.adjustPassageFontSize);
  const adjustQuestionFontSize = useAppStore((state) => state.adjustQuestionFontSize);
  const setPassageFontSize = useAppStore((state) => state.setPassageFontSize);
  const setQuestionFontSize = useAppStore((state) => state.setQuestionFontSize);
  const openLibrary = useAppStore((state) => state.openLibrary);
  const toggleStageMode = useAppStore((state) => state.toggleStageMode);

  const handleSelectBlock = useCallback(
    (blockId: string): void => {
      clearFocus();
      setActiveBlockId(blockId);
    },
    [clearFocus, setActiveBlockId],
  );
  const handleSpotlightJump = useCallback(
    (questionId: string, phase?: StepPhase): void => {
      jumpTo(questionId, phase);
    },
    [jumpTo],
  );
  const handleBack = useCallback((): void => {
    openLibrary();
  }, [openLibrary]);
  const handleToggleStageMode = useCallback((): void => {
    toggleStageMode();
  }, [toggleStageMode]);
  const handlePassageFontDecrease = useCallback((): void => {
    adjustPassageFontSize(-PASSAGE_FONT_SIZE_STEP);
  }, [adjustPassageFontSize]);
  const handlePassageFontIncrease = useCallback((): void => {
    adjustPassageFontSize(PASSAGE_FONT_SIZE_STEP);
  }, [adjustPassageFontSize]);
  const handleQuestionFontDecrease = useCallback((): void => {
    adjustQuestionFontSize(-QUESTION_FONT_SIZE_STEP);
  }, [adjustQuestionFontSize]);
  const handleQuestionFontIncrease = useCallback((): void => {
    adjustQuestionFontSize(QUESTION_FONT_SIZE_STEP);
  }, [adjustQuestionFontSize]);
  const handleToggleBigScreenFont = useCallback((): void => {
    const { passageFontSize, questionFontSize } = useAppStore.getState();
    const target = isBigScreenFontPreset(passageFontSize, questionFontSize)
      ? DESKTOP_FONT_PRESET
      : BIG_SCREEN_FONT_PRESET;
    setPassageFontSize(target.passageFontSize);
    setQuestionFontSize(target.questionFontSize);
  }, [setPassageFontSize, setQuestionFontSize]);

  return {
    handleSelectBlock,
    handleSpotlightJump,
    handleBack,
    handleToggleStageMode,
    handlePassageFontDecrease,
    handlePassageFontIncrease,
    handleQuestionFontDecrease,
    handleQuestionFontIncrease,
    handleToggleBigScreenFont,
  };
}
