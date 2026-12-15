import type { ReactNode } from 'react';
import type { DifficultyLevel, KnowledgeTag } from '../../core/schema';
import type { RateQuestionHandler } from '../../core/registry/step-types';
import { DIFFICULTY_COLORS, DIFFICULTY_LEVELS } from './labels';

export interface DifficultyRaterProps {
  questionId: string;
  questionNumber: string;
  knowledgeTag: KnowledgeTag;
  /** Current rating from `questionResults[questionId]?.difficulty`; omitted when unrated. */
  value?: DifficultyLevel;
  /** Optional score rate (0–100) shown as a percentage badge. */
  accuracyRate?: number;
  onRateQuestion: RateQuestionHandler;
  className?: string;
}

function formatRate(rate: number): string {
  return String(Math.round(rate * 10) / 10);
}

/**
 * Compact three-tier wrong-question rater (🔴 重灾 / 🟡 易错 / 🟢 过关).
 *
 * Clicking any button reports the chosen level through `onRateQuestion`; clicking
 * again overwrites the previous rating. Clicks never bubble to a surrounding
 * question card, so rating does not accidentally trigger spotlight navigation.
 */
export function DifficultyRater({
  questionId,
  questionNumber,
  knowledgeTag,
  value,
  accuracyRate,
  onRateQuestion,
  className,
}: DifficultyRaterProps): ReactNode {
  const showRate = accuracyRate !== undefined && Number.isFinite(accuracyRate);
  const rootClass = ['flex flex-wrap items-center gap-1', className]
    .filter((part): part is string => part !== undefined && part !== '')
    .join(' ');

  return (
    <div
      data-testid="difficulty-rater"
      role="group"
      aria-label={`第 ${questionNumber} 题错题评级`}
      className={rootClass}
      onClick={(event) => {
        // The whole rater (buttons, badge, gaps between buttons) is an
        // interactive island inside a question card; never trigger the card's
        // spotlight navigation by clicking the rater chrome.
        event.stopPropagation();
      }}
    >
      {DIFFICULTY_LEVELS.map((level) => {
        const palette = DIFFICULTY_COLORS[level];
        const active = value === level;
        return (
          <button
            key={level}
            type="button"
            data-testid={`difficulty-${level}`}
            data-active={active ? 'true' : 'false'}
            aria-pressed={active}
            aria-label={`${palette.icon} ${palette.label}：${palette.description}`}
            title={palette.description}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium transition-colors ${
              active ? palette.active : palette.chip
            }`}
            onClick={(event) => {
              event.stopPropagation();
              onRateQuestion(questionId, questionNumber, knowledgeTag, level);
            }}
          >
            <span aria-hidden="true">{palette.icon}</span>
            <span>{palette.label}</span>
          </button>
        );
      })}
      {showRate ? (
        <span
          data-testid="accuracy-badge"
          className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
        >
          正确率 {formatRate(accuracyRate)}%
        </span>
      ) : null}
    </div>
  );
}
