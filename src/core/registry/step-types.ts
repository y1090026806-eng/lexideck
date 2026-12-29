import type { DifficultyLevel, KnowledgeTag } from '../schema';

export type { BlockType } from '../schema';

/** Stage-level column view shared by split-pane block types. */
export type StageColumnView = 'both' | 'passage' | 'questions';

/**
 * Four phases of the presenter clicker / spotlight state machine.
 * `idle` means no question is active; `question` shows the question card only,
 * `evidence` highlights the evidence paragraph + anchor quote, and `answer`
 * reveals the answer while keeping the same evidence target highlighted.
 */
export type StepPhase = 'idle' | 'question' | 'evidence' | 'answer';

/** One step target produced by a block plugin for the generic stepper. */
export interface StepTarget {
  questionId: string;
  questionNumber?: string;
  evidenceAnchorId?: string;
  paragraphId?: string;
}

/** Immutable projection consumed by presentation components. */
export interface SpotlightSnapshot {
  /** -1 when idle; otherwise the index in the target list. */
  activeIndex: number;
  activeQuestionId: string | null;
  activeAnchorId: string | null;
  activeParagraphId: string | null;
  phase: StepPhase;
  totalTargets: number;
}

/** Lightweight per-question result summary used by teach/print views. */
export interface QuestionResultSummary {
  difficulty: DifficultyLevel;
  accuracyRate?: number;
}

export type QuestionResultsMap = Record<string, QuestionResultSummary | undefined>;

/** Context passed to `BlockPlugin.getStepTargets`. */
export interface BlockStepContext {
  onlyDifficult: boolean;
  questionResults: QuestionResultsMap;
}

/**
 * Called by a question card when the teacher rates a question.
 * The question metadata is passed along so pages can append a `QUESTION_RESULT`
 * memory event without looking the question up again.
 */
export type RateQuestionHandler = (
  questionId: string,
  questionNumber: string,
  knowledgeTag: KnowledgeTag,
  difficulty: DifficultyLevel,
) => void;

export type { KnowledgeTag, DifficultyLevel };
