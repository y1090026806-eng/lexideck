/**
 * Public barrel for the pure QuickEdit helpers. `QuickEditView`, its child
 * editors and the edit tests import from here; the immutable update plumbing
 * and defaults live in `edit-shared.ts`, segment edits in
 * `edit-segment-helpers.ts` and question edits in `edit-question-helpers.ts`
 * (kept apart so every module stays well under the 300-line limit).
 */
export {
  DEFAULT_ANSWER,
  DEFAULT_OPTION_LABELS,
  DEFAULT_QUESTION_TAG,
  KNOWLEDGE_TAG_OPTIONS,
  answerChoices,
  formatSecondsInput,
  parseOptionalSeconds,
} from './edit-shared';
export {
  addSegment,
  moveSegment,
  patchSegmentLabel,
  patchSegmentTimes,
  patchSegmentTranscriptEn,
  patchSegmentTranscriptZh,
  removeSegment,
} from './edit-segment-helpers';
export type { SegmentTimePatch } from './edit-segment-helpers';
export {
  addQuestion,
  patchAnswer,
  patchEvidenceQuote,
  patchOptionText,
  patchQuestionAnalysis,
  patchQuestionNumber,
  patchQuestionStem,
  patchQuestionTag,
  removeQuestion,
} from './edit-question-helpers';
