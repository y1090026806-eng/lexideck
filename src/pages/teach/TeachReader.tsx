/**
 * The reading area. Block rendering is resolved through the registry and the
 * plugin's own TeachView is mounted dynamically — the page never switches on
 * `block.type`. The two font axes are exposed as CSS variables consumed by
 * block TeachViews: `--lexi-passage-fs` for passages/translations and
 * `--lexi-question-fs` for stems/options/blanks/analysis. Every other text in
 * the reader (labels, badges, hints, toolbars) scales through `--lexi-scale`
 * and the `.lexi-scaled` CSS contract, so the whole stage enlarges together.
 */
import type { ComponentType, CSSProperties, ReactNode } from 'react';
import { readerScale } from '../../app/font-settings';
import type { Block } from '../../core/schema';
import type { BlockPlugin, BlockTeachProps, BlockType, StageColumnView } from '../../core/registry/block-plugin';
import type {
  QuestionResultsMap,
  RateQuestionHandler,
  SpotlightSnapshot,
  StepPhase,
} from '../../core/registry/step-types';

export interface TeachReaderProps {
  block: Block | undefined;
  plugin: BlockPlugin<BlockType> | undefined;
  passageFontSize: number;
  questionFontSize: number;
  stageMode: 'teach' | 'prep';
  showTranslation: boolean;
  onlyDifficult: boolean;
  questionResults: QuestionResultsMap;
  onRateQuestion: RateQuestionHandler;
  spotlight: SpotlightSnapshot;
  onSpotlightJump: (questionId: string, phase?: StepPhase) => void;
  onUpdateBlock?: (next: Block) => void | Promise<void>;
  columnView?: StageColumnView;
  onColumnViewChange?: (next: StageColumnView) => void;
}

const READER_CLASS = 'teach-reader lexi-scaled w-full max-w-none text-slate-900';

export function TeachReader({
  block,
  plugin,
  passageFontSize,
  questionFontSize,
  stageMode,
  showTranslation,
  onlyDifficult,
  questionResults,
  onRateQuestion,
  spotlight,
  onSpotlightJump,
  onUpdateBlock,
  columnView,
  onColumnViewChange,
}: TeachReaderProps): ReactNode {
  const readerStyle = {
    '--lexi-passage-fs': `${passageFontSize}px`,
    '--lexi-question-fs': `${questionFontSize}px`,
    '--reader-font': `${questionFontSize}px`,
    // Labels, badges, hints and toolbars scale with the question axis
    // (see `.lexi-scaled` in index.css), so nothing stays tiny on a projector.
    '--lexi-scale': String(readerScale(questionFontSize)),
  } as CSSProperties;
  const TeachView =
    plugin === undefined
      ? undefined
      : (plugin.TeachView as unknown as ComponentType<BlockTeachProps<BlockType>>);

  return (
    <section
      data-testid="teach-reader"
      data-font-size={questionFontSize}
      data-passage-font-size={passageFontSize}
      data-question-font-size={questionFontSize}
      data-show-translation={showTranslation ? 'true' : 'false'}
      data-stage-mode={stageMode}
      style={readerStyle}
      className={READER_CLASS}
    >
      {block === undefined ? (
        <div
          data-testid="teach-no-block"
          className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center text-slate-500"
        >
          <p className="text-base font-medium text-slate-700">本资料暂无题块</p>
          <p className="mt-1 text-sm">请先在资料库或导入台为这份资料添加题块。</p>
        </div>
      ) : TeachView === undefined ? (
        <div
          data-testid={`unregistered-block-${block.type}`}
          data-block-type={block.type}
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 px-6 py-8 text-center text-amber-800"
        >
          <p className="text-base font-medium">当前题型尚未注册渲染插件</p>
          <p className="mt-1 text-sm">
            题型：{block.type}
            {block.title.trim() === '' ? '' : `（${block.title}）`}
          </p>
          <p className="mt-1 text-sm">请确认对应题型插件已加载后重试。</p>
        </div>
      ) : (
        <TeachView
          block={block}
          mode={stageMode}
          showTranslation={showTranslation}
          onlyDifficult={onlyDifficult}
          questionResults={questionResults}
          onRateQuestion={onRateQuestion}
          spotlight={spotlight}
          onSpotlightJump={onSpotlightJump}
          onUpdateBlock={onUpdateBlock}
          columnView={columnView}
          onColumnViewChange={onColumnViewChange}
        />
      )}
    </section>
  );
}
