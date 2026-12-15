import { useState } from 'react';
import type { ReactNode } from 'react';
import { ClickableText } from '../../shared/word-engine';
import type { ReadingAnalysis } from './types';

type TabKey = 'whyCorrect' | 'distractors' | 'takeaway';

interface TabDef {
  key: TabKey;
  label: string;
  testId: string;
}

const TABS: readonly TabDef[] = [
  { key: 'whyCorrect', label: '正确理由', testId: 'analysis-tab-whyCorrect' },
  { key: 'distractors', label: '干扰项拆解', testId: 'analysis-tab-distractors' },
  { key: 'takeaway', label: '解题规律', testId: 'analysis-tab-takeaway' },
];

export interface AnalysisTabsProps {
  questionId: string;
  questionNumber: string;
  analysis: ReadingAnalysis;
  blockId: string;
}

function Placeholder({ children }: { children: ReactNode }): ReactNode {
  return <p className="text-xs text-slate-400">{children}</p>;
}

/**
 * Three analysis tabs inside one answer panel. Tab clicks stop propagation so
 * switching tabs during the answer beat never bubbles to the card's
 * `onSpotlightJump(questionId, 'question')` and never rewinds the clicker.
 * Every English string goes through `<ClickableText blockId={blockId} />`.
 */
export function AnalysisTabs({
  questionId,
  questionNumber,
  analysis,
  blockId,
}: AnalysisTabsProps): ReactNode {
  const [active, setActive] = useState<TabKey>('whyCorrect');
  const activeTab = TABS.find((tab) => tab.key === active) ?? TABS[0];
  const panelId = `reading-analysis-panel-${questionId}`;
  const whyCorrect = analysis.whyCorrect.trim();
  const takeaway = analysis.takeaway?.trim() ?? '';

  return (
    <div className="mt-2">
      <div
        role="tablist"
        aria-label={`第 ${questionNumber} 题解析维度`}
        className="flex flex-wrap gap-1 border-b border-slate-200"
      >
        {TABS.map((tab) => {
          const selected = tab.key === active;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              id={`reading-analysis-tab-${questionId}-${tab.key}`}
              data-testid={tab.testId}
              aria-selected={selected}
              aria-controls={panelId}
              tabIndex={selected ? 0 : -1}
              onClick={(event) => {
                event.stopPropagation();
                setActive(tab.key);
              }}
              className={`-mb-px rounded-t-md border-b-2 px-2 py-1 text-xs font-medium transition-colors ${
                selected
                  ? 'border-sky-500 text-sky-700'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={panelId}
        data-testid={`analysis-panel-${questionId}`}
        aria-labelledby={
          activeTab === undefined ? undefined : `reading-analysis-tab-${questionId}-${activeTab.key}`
        }
        className="pt-2 text-[length:var(--lexi-question-fs,18px)] leading-relaxed text-slate-700"
      >
        {active === 'whyCorrect' ? (
          whyCorrect === '' ? (
            <Placeholder>暂无正确理由解析。</Placeholder>
          ) : (
            <ClickableText text={analysis.whyCorrect} blockId={blockId} />
          )
        ) : null}

        {active === 'distractors' ? (
          analysis.distractors.length === 0 ? (
            <Placeholder>暂无干扰项拆解。</Placeholder>
          ) : (
            <ul data-testid={`distractors-${questionId}`} className="space-y-1">
              {analysis.distractors.map((item) => (
                <li key={item.label} className="flex gap-1.5">
                  <span className="mt-0.5 inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded bg-slate-100 px-1 text-[11px] font-semibold text-slate-600">
                    {item.label}
                  </span>
                  <ClickableText text={item.reason} blockId={blockId} />
                </li>
              ))}
            </ul>
          )
        ) : null}

        {active === 'takeaway' ? (
          takeaway === '' ? (
            <Placeholder>暂无解题规律。</Placeholder>
          ) : (
            <ClickableText text={analysis.takeaway ?? ''} blockId={blockId} />
          )
        ) : null}
      </div>
    </div>
  );
}
