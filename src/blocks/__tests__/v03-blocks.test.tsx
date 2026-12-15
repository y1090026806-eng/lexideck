import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PureReadingBlockSchema,
  SentenceDrillBlockSchema,
  WritingLabBlockSchema,
} from '../../core/schema';
import type { BlockOfType, BlockStepContext, SpotlightSnapshot } from '../../core/registry';
import { createBlockRegistry } from '../../core/registry';
import { CORE_BLOCK_PLUGINS, registerCoreBlocks } from '../index';
import {
  PureReadingPrintView,
  PureReadingQuickEditView,
  PureReadingTeachView,
} from '../pure-reading/PureReadingViews';
import { getPureReadingStepTargets } from '../pure-reading';
import { SentenceDrillTeachView } from '../sentence-drill/SentenceDrillTeachView';
import {
  SentenceDrillPrintView,
  SentenceDrillQuickEditView,
} from '../sentence-drill/SentenceDrillEditPrintView';
import { getSentenceDrillStepTargets } from '../sentence-drill';
import {
  WritingLabPrintView,
  WritingLabQuickEditView,
  WritingLabTeachView,
} from '../writing-lab/WritingLabViews';
import { getWritingLabStepTargets } from '../writing-lab';
import { ClassCorpusProvider } from '../../shared/class-corpus';
import {
  T0,
  createHarness,
  disposeHarnesses,
  savedSentenceEvent,
} from '../../core/storage/__tests__/helpers';
import type { Harness } from '../../core/storage/__tests__/helpers';

const IDLE: SpotlightSnapshot = {
  activeIndex: -1,
  activeQuestionId: null,
  activeAnchorId: null,
  activeParagraphId: null,
  phase: 'idle',
  totalTargets: 0,
};

function activeSnapshot(
  questionId: string,
  phase: SpotlightSnapshot['phase'],
): SpotlightSnapshot {
  return {
    activeIndex: 0,
    activeQuestionId: questionId,
    activeAnchorId: null,
    activeParagraphId: null,
    phase,
    totalTargets: 1,
  };
}

const PURE_BLOCK: BlockOfType<'pure_reading'> = PureReadingBlockSchema.parse({
  id: 'pr-1',
  type: 'pure_reading',
  title: '泛读精讲',
  paragraphs: [
    { id: 'p1', en: 'Protecting wetlands matters.', zh: '保护湿地很重要。' },
  ],
  complexSentences: [
    {
      id: 'cs-1',
      sentence: 'The report, which was released yesterday, warns that wetlands are disappearing.',
      coreClause: 'The report warns that wetlands are disappearing.',
      modifiers: [{ text: 'which was released yesterday', role: '定语从句' }],
      zh: '这份昨天发布的报告警告湿地正在消失。',
      note: 'which 引导非限制性定语从句',
    },
  ],
});

const DRILL_BLOCK: BlockOfType<'sentence_drill'> = SentenceDrillBlockSchema.parse({
  id: 'sd-1',
  type: 'sentence_drill',
  title: '单句精练',
  items: [
    {
      id: 'd1',
      number: '21',
      prompt: 'Translate: 他直到昨天才意识到问题。',
      typicalError: 'He realized the problem until yesterday.',
      answer: 'He did not realize the problem until yesterday.',
      knowledgeTag: 'other',
      analysis: 'not...until 结构表示直到才。',
    },
    {
      id: 'd2',
      number: '22',
      prompt: 'Correct: She go to school every day.',
      answer: 'She goes to school every day.',
      knowledgeTag: 'vocab_context',
      analysis: '一般现在时第三人称单数。',
    },
  ],
});

const WRITING_BLOCK: BlockOfType<'writing_lab'> = WritingLabBlockSchema.parse({
  id: 'wl-1',
  type: 'writing_lab',
  title: '写作讲评',
  genre: 'applied',
  promptText: 'Write a letter to your foreign friend about protecting the environment.',
  scaffoldingSteps: [
    { title: '审题', detail: '确定文体、人称与时态' },
    { title: '结构', detail: '开头背景 + 主体建议 + 结尾呼吁' },
  ],
  sampleBasic: 'I think we should protect the environment. It is important for us.',
  sampleAdvanced:
    'There is no denying that protecting the environment is a shared responsibility.',
  themeTags: ['environment'],
});

function makeHarness(): Harness {
  return createHarness('v03-blocks');
}

afterEach(async () => {
  cleanup();
  await disposeHarnesses();
});

describe('pure_reading block', () => {
  it('strips a complex sentence to its core clause and restores the full sentence', () => {
    render(
      <PureReadingTeachView
        block={PURE_BLOCK}
        mode="teach"
        showTranslation={false}
        onlyDifficult={false}
        questionResults={{}}
        onRateQuestion={vi.fn()}
        spotlight={IDLE}
        onSpotlightJump={vi.fn()}
      />,
    );

    expect(screen.getByTestId('spotlight-paragraph').textContent).toContain(
      'Protecting wetlands matters.',
    );
    expect(screen.getByTestId('sentence-full-cs-1').textContent).toContain(
      'warns that wetlands are disappearing',
    );
    expect(screen.queryByTestId('sentence-shell-cs-1')).toBeNull();

    const toggle = screen.getByTestId('sentence-strip-toggle-cs-1');
    expect(toggle.textContent).toBe('一键剥壳（只看主干）');
    fireEvent.click(toggle);

    expect(toggle.textContent).toBe('还原全句');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByTestId('sentence-full-cs-1')).toBeNull();
    expect(screen.getByTestId('sentence-shell-cs-1')).toBeTruthy();
    expect(screen.getByTestId('sentence-core').textContent).toContain(
      'The report warns that wetlands are disappearing.',
    );
    const modifier = screen.getByTestId('sentence-modifier');
    expect(modifier.getAttribute('data-role')).toBe('定语从句');
    expect(modifier.textContent).toContain('[定语从句]');
    expect(modifier.textContent).toContain('which was released yesterday');

    fireEvent.click(toggle);
    expect(screen.getByTestId('sentence-full-cs-1')).toBeTruthy();
    expect(screen.queryByTestId('sentence-modifier')).toBeNull();

    expect(getPureReadingStepTargets(PURE_BLOCK)).toEqual([
      { questionId: 'cs-1', questionNumber: '1' },
    ]);
  });

  it('renders QuickEdit changes and a print view with optional answers', () => {
    const onChange = vi.fn();
    render(<PureReadingQuickEditView block={PURE_BLOCK} onChange={onChange} />);

    fireEvent.change(screen.getByTestId('pure-reading-title-input'), {
      target: { value: '新标题' },
    });
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ title: '新标题' }),
    );

    fireEvent.change(screen.getByTestId('pure-reading-core-0'), {
      target: { value: '新主干' },
    });
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        complexSentences: [expect.objectContaining({ coreClause: '新主干' })],
      }),
    );

    cleanup();
    render(
      <PureReadingPrintView
        block={PURE_BLOCK}
        onlyDifficult={false}
        questionResults={{}}
        includeAnswers={false}
      />,
    );
    const hidden = screen.getByTestId('pure-reading-print');
    expect(hidden.textContent).toContain('which was released yesterday');
    expect(hidden.textContent).not.toContain('主干：');
    expect(hidden.textContent).not.toContain('保护湿地很重要。');

    cleanup();
    render(
      <PureReadingPrintView
        block={PURE_BLOCK}
        onlyDifficult={false}
        questionResults={{}}
        includeAnswers
      />,
    );
    const shown = screen.getByTestId('pure-reading-print');
    expect(shown.textContent).toContain('主干：');
    expect(shown.textContent).toContain('语法注释：');
    expect(shown.textContent).toContain('保护湿地很重要。');
  });
});

describe('sentence_drill block', () => {
  it('keeps answers hidden, reveals on click, rates and filters items', () => {
    const onRateQuestion = vi.fn();
    const { rerender } = render(
      <SentenceDrillTeachView
        block={DRILL_BLOCK}
        mode="teach"
        showTranslation={false}
        onlyDifficult={false}
        questionResults={{}}
        onRateQuestion={onRateQuestion}
        spotlight={IDLE}
        onSpotlightJump={vi.fn()}
      />,
    );

    const root = screen.getByTestId('sentence-drill-teach');
    expect(root.textContent).not.toContain('He did not realize the problem until yesterday.');
    expect(root.textContent).not.toContain('not...until 结构表示直到才。');
    expect(root.textContent).not.toContain('参考答案');
    expect(screen.queryByTestId('sentence-drill-answer-d1')).toBeNull();
    expect(screen.getByTestId('sentence-drill-typical-error').textContent).toContain(
      'He realized the problem until yesterday.',
    );
    expect(screen.getByTestId('sentence-drill-item-d1').getAttribute('data-answer-visible')).toBe(
      'false',
    );

    fireEvent.click(screen.getByTestId('sentence-drill-reveal-d1'));
    expect(screen.getByTestId('sentence-drill-answer-d1').textContent).toContain(
      'He did not realize the problem until yesterday.',
    );
    expect(screen.getByTestId('sentence-drill-answer-d1').textContent).toContain(
      'not...until 结构表示直到才。',
    );
    expect(screen.getByTestId('sentence-drill-reveal-d1').textContent).toBe('收起答案');

    fireEvent.click(
      within(screen.getByTestId('sentence-drill-item-d1')).getByTestId('difficulty-critical'),
    );
    expect(onRateQuestion).toHaveBeenCalledWith('d1', '21', 'other', 'critical');

    const filtered: BlockStepContext['questionResults'] = {
      d1: { difficulty: 'critical' },
      d2: { difficulty: 'mastered' },
    };
    const hiddenCtx: BlockStepContext = {
      onlyDifficult: true,
      questionResults: filtered,
    };
    expect(getSentenceDrillStepTargets(DRILL_BLOCK, hiddenCtx)).toEqual([
      { questionId: 'd1', questionNumber: '21' },
    ]);
    expect(
      getSentenceDrillStepTargets(DRILL_BLOCK, {
        onlyDifficult: false,
        questionResults: filtered,
      }),
    ).toEqual([
      { questionId: 'd1', questionNumber: '21' },
      { questionId: 'd2', questionNumber: '22' },
    ]);

    rerender(
      <SentenceDrillTeachView
        block={DRILL_BLOCK}
        mode="teach"
        showTranslation={false}
        onlyDifficult
        questionResults={filtered}
        onRateQuestion={onRateQuestion}
        spotlight={IDLE}
        onSpotlightJump={vi.fn()}
      />,
    );
    expect(screen.getByTestId('sentence-drill-item-d1')).toBeTruthy();
    expect(screen.queryByTestId('sentence-drill-item-d2')).toBeNull();

    rerender(
      <SentenceDrillTeachView
        block={DRILL_BLOCK}
        mode="teach"
        showTranslation={false}
        onlyDifficult
        questionResults={{}}
        onRateQuestion={onRateQuestion}
        spotlight={IDLE}
        onSpotlightJump={vi.fn()}
      />,
    );
    expect(screen.getByTestId('sentence-drill-empty')).toBeTruthy();
  });

  it('reveals the answer on the stepper answer beat and supports edit/print', () => {
    render(
      <SentenceDrillTeachView
        block={DRILL_BLOCK}
        mode="teach"
        showTranslation={false}
        onlyDifficult={false}
        questionResults={{}}
        onRateQuestion={vi.fn()}
        spotlight={activeSnapshot('d2', 'answer')}
        onSpotlightJump={vi.fn()}
      />,
    );
    expect(screen.getByTestId('sentence-drill-answer-d2').textContent).toContain(
      'She goes to school every day.',
    );
    expect(screen.queryByTestId('sentence-drill-answer-d1')).toBeNull();
    cleanup();

    const onChange = vi.fn();
    render(<SentenceDrillQuickEditView block={DRILL_BLOCK} onChange={onChange} />);
    fireEvent.change(screen.getByTestId('sentence-drill-title-input'), {
      target: { value: '新标题' },
    });
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ title: '新标题' }),
    );
    fireEvent.change(screen.getByLabelText('第 1 题题干'), {
      target: { value: '新题干' },
    });
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        items: expect.arrayContaining([
          expect.objectContaining({ id: 'd1', prompt: '新题干' }),
        ]),
      }),
    );
    cleanup();

    render(
      <SentenceDrillPrintView
        block={DRILL_BLOCK}
        onlyDifficult
        questionResults={{ d1: { difficulty: 'warning' }, d2: { difficulty: 'mastered' } }}
        includeAnswers={false}
      />,
    );
    const hidden = screen.getByTestId('sentence-drill-print');
    expect(hidden.textContent).toContain('Translate: 他直到昨天才意识到问题。');
    expect(hidden.textContent).not.toContain('She go to school every day.');
    expect(hidden.textContent).not.toContain('He did not realize the problem until yesterday.');
    cleanup();

    render(
      <SentenceDrillPrintView
        block={DRILL_BLOCK}
        onlyDifficult={false}
        questionResults={{}}
        includeAnswers
      />,
    );
    const shown = screen.getByTestId('sentence-drill-print');
    expect(shown.textContent).toContain('答案：');
    expect(shown.textContent).toContain('She goes to school every day.');
    expect(shown.textContent).toContain('not...until 结构表示直到才。');
  });
});

describe('writing_lab block', () => {
  it('renders genre, prompt, scaffolding and compares the two sample tiers', () => {
    const { rerender } = render(
      <WritingLabTeachView
        block={WRITING_BLOCK}
        mode="teach"
        showTranslation={false}
        onlyDifficult={false}
        questionResults={{}}
        onRateQuestion={vi.fn()}
        spotlight={IDLE}
        onSpotlightJump={vi.fn()}
      />,
    );

    expect(screen.getByTestId('writing-genre').textContent).toBe('应用文');
    expect(screen.getByTestId('writing-prompt').textContent).toContain(
      'Write a letter to your foreign friend about protecting the environment.',
    );
    expect(screen.getByTestId('writing-step-0').textContent).toContain(
      '确定文体、人称与时态',
    );
    expect(screen.getByTestId('writing-sample-basic').textContent).toContain(
      'I think we should protect the environment.',
    );
    expect(screen.getByTestId('writing-sample-advanced').textContent).toContain(
      'There is no denying that protecting the environment is a shared responsibility.',
    );

    fireEvent.click(screen.getByTestId('writing-sample-mode-basic'));
    expect(screen.getByTestId('writing-sample-basic')).toBeTruthy();
    expect(screen.queryByTestId('writing-sample-advanced')).toBeNull();

    fireEvent.click(screen.getByTestId('writing-sample-mode-advanced'));
    expect(screen.getByTestId('writing-sample-advanced')).toBeTruthy();
    expect(screen.queryByTestId('writing-sample-basic')).toBeNull();

    fireEvent.click(screen.getByTestId('writing-sample-mode-compare'));
    expect(screen.getByTestId('writing-sample-basic')).toBeTruthy();
    expect(screen.getByTestId('writing-sample-advanced')).toBeTruthy();

    fireEvent.click(screen.getByTestId('writing-corpus-toggle'));
    expect(screen.getByTestId('writing-corpus-empty').textContent).toBe(
      '当前页面未接入班级语料。',
    );

    rerender(
      <WritingLabTeachView
        block={WRITING_BLOCK}
        mode="teach"
        showTranslation={false}
        onlyDifficult={false}
        questionResults={{}}
        onRateQuestion={vi.fn()}
        spotlight={activeSnapshot('wl-1-step-1', 'question')}
        onSpotlightJump={vi.fn()}
      />,
    );
    expect(screen.getByTestId('writing-step-1').getAttribute('data-active')).toBe('true');

    expect(getWritingLabStepTargets(WRITING_BLOCK)).toEqual([
      { questionId: 'wl-1-step-0', questionNumber: '1' },
      { questionId: 'wl-1-step-1', questionNumber: '2' },
    ]);

    const noScaffold = WritingLabBlockSchema.parse({
      ...WRITING_BLOCK,
      scaffoldingSteps: [],
    });
    expect(getWritingLabStepTargets(noScaffold)).toEqual([
      { questionId: 'wl-1-basic', questionNumber: '基础' },
      { questionId: 'wl-1-advanced', questionNumber: '升格' },
    ]);
    const bare = WritingLabBlockSchema.parse({
      ...WRITING_BLOCK,
      scaffoldingSteps: [],
      sampleBasic: '',
      sampleAdvanced: '',
    });
    expect(getWritingLabStepTargets(bare)).toEqual([
      { questionId: 'wl-1', questionNumber: '1' },
    ]);
  });

  it('recalls current-class saved sentences with theme priority, filters and isolation', async () => {
    const harness = makeHarness();
    await harness.adapter.appendMemoryEvent(
      savedSentenceEvent('s-env', 'class-1', 'm1', T0, {
        sentence: 'Protecting the environment is everyone duty.',
        zh: '保护环境是每个人的责任',
        themeTags: ['environment'],
      }),
    );
    await harness.adapter.appendMemoryEvent(
      savedSentenceEvent('s-school', 'class-1', 'm1', T0 + 1000, {
        sentence: 'Volunteering teaches me responsibility.',
        themeTags: ['volunteer'],
      }),
    );
    await harness.adapter.appendMemoryEvent(
      savedSentenceEvent('s-other', 'class-2', 'm1', T0 + 2000, {
        sentence: 'Other class sentence only.',
        themeTags: ['environment'],
      }),
    );

    render(
      <ClassCorpusProvider storage={harness.adapter} classId="class-1">
        <WritingLabTeachView
          block={WRITING_BLOCK}
          mode="teach"
          showTranslation={false}
          onlyDifficult={false}
          questionResults={{}}
          onRateQuestion={vi.fn()}
          spotlight={IDLE}
          onSpotlightJump={vi.fn()}
        />
      </ClassCorpusProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('writing-corpus-toggle').textContent).toContain('（2）');
    });
    fireEvent.click(screen.getByTestId('writing-corpus-toggle'));
    const list = screen.getByTestId('writing-corpus-list');
    expect(list.textContent).not.toContain('Other class sentence only.');
    const items = screen.getAllByTestId('writing-corpus-item');
    expect(items).toHaveLength(2);
    expect(items[0]?.textContent).toContain('Protecting the environment');
    expect(items[0]?.getAttribute('data-theme-score')).toBe('1');
    expect(items[1]?.textContent).toContain('Volunteering teaches me responsibility.');
    expect(items[1]?.getAttribute('data-theme-score')).toBe('0');

    fireEvent.click(screen.getByTestId('writing-corpus-tag-environment'));
    expect(screen.getAllByTestId('writing-corpus-item')).toHaveLength(1);
    expect(screen.getByTestId('writing-corpus-list').textContent).toContain(
      'Protecting the environment',
    );
    fireEvent.click(screen.getByTestId('writing-corpus-tag-environment'));

    fireEvent.change(screen.getByTestId('writing-corpus-search'), {
      target: { value: 'volunteer' },
    });
    expect(screen.getAllByTestId('writing-corpus-item')).toHaveLength(1);
    expect(screen.getByTestId('writing-corpus-list').textContent).toContain(
      'Volunteering teaches me responsibility.',
    );

    fireEvent.change(screen.getByTestId('writing-corpus-search'), {
      target: { value: '不存在的关键词' },
    });
    expect(screen.getByTestId('writing-corpus-empty').textContent).toBe(
      '暂无匹配的本班好句。',
    );
  });

  it('supports QuickEdit and a print view with optional sample answers', () => {
    const onChange = vi.fn();
    render(<WritingLabQuickEditView block={WRITING_BLOCK} onChange={onChange} />);

    fireEvent.change(screen.getByTestId('writing-title-input'), {
      target: { value: '新标题' },
    });
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ title: '新标题' }),
    );

    fireEvent.change(screen.getByTestId('writing-genre-select'), {
      target: { value: 'continuation' },
    });
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ genre: 'continuation' }),
    );

    fireEvent.change(screen.getByTestId('writing-theme-tags-input'), {
      target: { value: 'environment, volunteer' },
    });
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ themeTags: ['environment', 'volunteer'] }),
    );

    fireEvent.change(screen.getByTestId('writing-sample-basic-input'), {
      target: { value: '新的基础范文' },
    });
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ sampleBasic: '新的基础范文' }),
    );
    cleanup();

    render(
      <WritingLabPrintView
        block={WRITING_BLOCK}
        onlyDifficult={false}
        questionResults={{}}
        includeAnswers={false}
      />,
    );
    const hidden = screen.getByTestId('writing-lab-print');
    expect(hidden.textContent).toContain(
      'Write a letter to your foreign friend about protecting the environment.',
    );
    expect(hidden.textContent).toContain('确定文体、人称与时态');
    expect(hidden.textContent).not.toContain('There is no denying that');
    cleanup();

    render(
      <WritingLabPrintView
        block={WRITING_BLOCK}
        onlyDifficult={false}
        questionResults={{}}
        includeAnswers
      />,
    );
    const shown = screen.getByTestId('writing-lab-print');
    expect(shown.textContent).toContain('There is no denying that');
    expect(shown.textContent).toContain('I think we should protect the environment.');
  });
});

describe('core block registration', () => {
  it('registers all eight block types through CORE_BLOCK_PLUGINS', () => {
    const expected = [
      'reading_mcq',
      'gap_matching',
      'inline_choice',
      'inline_fill',
      'listening_sync',
      'pure_reading',
      'sentence_drill',
      'writing_lab',
    ];
    expect(CORE_BLOCK_PLUGINS.map((plugin) => plugin.type)).toEqual(expected);

    const registry = createBlockRegistry();
    expect(registerCoreBlocks(registry)).toBe(8);
    expect(registerCoreBlocks(registry)).toBe(0);
    for (const type of expected) {
      expect(registry.has(type)).toBe(true);
    }
    for (const type of ['pure_reading', 'sentence_drill', 'writing_lab'] as const) {
      const plugin = registry.get(type);
      expect(plugin?.displayName.trim()).not.toBe('');
      expect(typeof plugin?.TeachView).toBe('function');
      expect(typeof plugin?.QuickEditView).toBe('function');
      expect(typeof plugin?.PrintView).toBe('function');
    }
  });
});
