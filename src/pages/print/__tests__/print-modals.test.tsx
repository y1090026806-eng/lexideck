import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StorageProvider } from '../../../app/storage-context';
import { useAppStore } from '../../../app/useAppStore';
import type { Block } from '../../../core/schema';
import { blockRegistry } from '../../../core/registry';
import type { BlockPlugin, BlockPrintProps } from '../../../core/registry';
import { getKnowledgeTagLabel } from '../../../blocks/shared/labels';
import type {
  KnowledgeStat,
  SavedSentenceItem,
  VocabPainPoint,
} from '../../../core/services/analytics/memory-engine';
import {
  classProfileFixture,
  createHarness,
  disposeHarnesses,
  materialFixture,
  questionResultEvent,
  savedSentenceEvent,
  wordLookupEvent,
} from '../../../core/storage/__tests__/helpers';
import { ReviewHandoutModal } from '../ReviewHandoutModal';
import { MicroQuizModal } from '../MicroQuizModal';

function FakePrintView({
  block,
  onlyDifficult,
  includeAnswers,
  questionResults,
}: BlockPrintProps<'reading_mcq'>) {
  return (
    <div data-testid="fake-print-view">
      {block.id}|{block.title}|onlyDifficult={String(onlyDifficult)}|includeAnswers=
      {String(includeAnswers)}|q1={questionResults.q1?.difficulty ?? 'none'}
    </div>
  );
}

const fakePlugin: BlockPlugin<'reading_mcq'> = {
  type: 'reading_mcq',
  displayName: 'Fake Reading',
  getStepTargets: () => [],
  TeachView: () => null,
  QuickEditView: () => null,
  PrintView: FakePrintView,
};

function makeBlock(): Block {
  return {
    id: 'b1',
    type: 'reading_mcq',
    title: '阅读理解',
    structureNodes: [],
    keyExpressions: [],
    paragraphs: [
      {
        id: 'p1',
        en: 'She felt nervous before the speech.',
        zh: '演讲前她感到紧张。',
        anchors: [],
      },
    ],
    questions: [
      {
        id: 'q1',
        number: '21',
        stem: 'How did she feel?',
        options: [
          { label: 'A', text: 'Nervous.' },
          { label: 'B', text: 'Calm.' },
        ],
        answer: 'A',
        knowledgeTag: 'reading_detail',
        analysis: { whyCorrect: '原文明确提到 nervous。', distractors: [] },
      },
    ],
  };
}

function makeMaterial() {
  return materialFixture('m1', {
    title: 'Unit 1 Reading',
    contextVocab: [
      {
        word: 'felt',
        lemma: 'feel',
        contextMeaning: '感到；觉得',
        isFamiliarWordNewMeaning: false,
      },
    ],
    blocks: [makeBlock()],
  });
}

const feelPoint: VocabPainPoint = {
  lemma: 'feel',
  word: 'felt',
  totalClicks: 4,
  flaggedAsTricky: true,
  latestContextMeaning: '感到；觉得',
  history: [
    {
      materialId: 'm1',
      materialTitle: 'Reading 1',
      sentence: 'She felt nervous before the speech.',
      createdAt: 2000,
      contextMeaning: '感到；觉得',
    },
  ],
};

const achievePoint: VocabPainPoint = {
  lemma: 'achieve',
  word: 'achieve',
  totalClicks: 2,
  flaggedAsTricky: false,
  latestContextMeaning: '实现；达到',
  history: [
    {
      materialId: 'm1',
      materialTitle: 'Reading 1',
      sentence: 'Hard work helps you achieve your goals.',
      createdAt: 1500,
      contextMeaning: '实现；达到',
    },
  ],
};

const savedSentence: SavedSentenceItem = {
  id: 's1',
  classId: 'c1',
  materialId: 'm1',
  materialTitle: 'Reading 1',
  sentence: 'Not until the speech ended did he relax.',
  zh: '直到演讲结束他才放松下来。',
  grammarNote: 'not until 倒装',
  themeTags: ['倒装'],
  createdAt: 2000,
};

const clauses: KnowledgeStat = {
  knowledgeTag: 'grammar_clause',
  total: 6,
  critical: 2,
  warning: 2,
  mastered: 2,
  riskScore: 3.1,
};

beforeEach(() => {
  blockRegistry.unregister('reading_mcq');
  blockRegistry.register(fakePlugin);
  useAppStore.setState({
    classes: [],
    materials: [],
    currentClassId: null,
    activeMaterialId: null,
    activeBlockId: null,
  });
});

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window.navigator, 'clipboard');
  blockRegistry.unregister('reading_mcq');
  useAppStore.setState({
    classes: [],
    materials: [],
    currentClassId: null,
    activeMaterialId: null,
    activeBlockId: null,
  });
  await disposeHarnesses();
});

describe('ReviewHandoutModal', () => {
  it('动态调用 blockRegistry 的 PrintView，切换错题/答案/词汇/收藏句开关并触发打印', async () => {
    const harness = await createHarness('handout');
    const material = makeMaterial();
    useAppStore
      .getState()
      .hydrate([classProfileFixture('c1', { name: '高一(3)班' })], [material]);

    await harness.adapter.appendMemoryEvent(
      questionResultEvent('e1', 'c1', 'm1', 1_700_000_000_000, {
        difficulty: 'critical',
        questionId: 'q1',
      }),
    );
    await harness.adapter.appendMemoryEvent(
      wordLookupEvent('e2', 'c1', 'm1', 1_700_000_000_001, {
        word: 'gained',
        lemma: 'gain',
        contextMeaning: '获得',
      }),
    );
    await harness.adapter.appendMemoryEvent(
      savedSentenceEvent('e3', 'c1', 'm1', 1_700_000_000_002, {
        sentence: 'Only then did he realize the truth.',
        zh: '直到那时他才意识到真相。',
      }),
    );

    const printSpy = vi.fn();
    vi.stubGlobal('print', printSpy);

    render(
      <StorageProvider storage={harness.adapter}>
        <ReviewHandoutModal material={material} classId="c1" onClose={vi.fn()} />
      </StorageProvider>,
    );

    const onlyMistakes = screen.getByTestId('review-only-mistakes');
    // 本班本篇有标红题 → 加载后默认开启“仅含错题”。
    await waitFor(() => expect(onlyMistakes).toBeChecked());
    await waitFor(() =>
      expect(screen.getByTestId('fake-print-view')).toHaveTextContent(
        'onlyDifficult=true',
      ),
    );
    expect(screen.getByTestId('fake-print-view')).toHaveTextContent('q1=critical');
    expect(screen.getByTestId('fake-print-view')).toHaveTextContent(
      'includeAnswers=true',
    );
    expect(screen.getByTestId('fake-print-view')).toHaveTextContent('b1|阅读理解');

    // 合并 contextVocab 与课堂查词 WORD_LOOKUP，并展示收藏句。
    expect(screen.getByTestId('handout-vocab')).toHaveTextContent('felt');
    await waitFor(() =>
      expect(screen.getByTestId('handout-vocab')).toHaveTextContent('gained'),
    );
    expect(screen.getByTestId('handout-vocab')).toHaveTextContent('课堂查词');
    expect(screen.getByTestId('handout-sentences')).toHaveTextContent(
      'Only then did he realize the truth.',
    );

    fireEvent.click(screen.getByTestId('review-include-answers'));
    expect(screen.getByTestId('fake-print-view')).toHaveTextContent(
      'includeAnswers=false',
    );

    fireEvent.click(onlyMistakes);
    expect(screen.getByTestId('fake-print-view')).toHaveTextContent(
      'onlyDifficult=false',
    );

    fireEvent.click(screen.getByTestId('review-include-vocab'));
    expect(screen.queryByTestId('handout-vocab')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('review-include-sentences'));
    expect(screen.queryByTestId('handout-sentences')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('review-handout-print'));
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it('本班本篇没有红/黄错题时默认关闭“仅含错题”并给出提示', async () => {
    const harness = await createHarness('handout-no-mistakes');
    const material = makeMaterial();
    useAppStore
      .getState()
      .hydrate([classProfileFixture('c1', { name: '高一(3)班' })], [material]);

    await harness.adapter.appendMemoryEvent(
      questionResultEvent('e1', 'c1', 'm1', 1_700_000_000_000, {
        difficulty: 'mastered',
      }),
    );

    render(
      <StorageProvider storage={harness.adapter}>
        <ReviewHandoutModal material={material} classId="c1" onClose={vi.fn()} />
      </StorageProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('review-mistakes-hint')).toHaveTextContent(
        '暂无标红/标黄题',
      ),
    );
    expect(screen.getByTestId('review-only-mistakes')).not.toBeChecked();
    expect(screen.getByTestId('fake-print-view')).toHaveTextContent(
      'onlyDifficult=false',
    );
  });
});

describe('MicroQuizModal', () => {
  it('按卡壳词实时生成预览，并可切换答案/长难句/手动勾选', () => {
    render(
      <MicroQuizModal
        className="高一(3)班"
        vocabPainPoints={[feelPoint, achievePoint]}
        savedSentences={[savedSentence]}
        knowledgeStats={[clauses]}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByTestId('micro-quiz-selected-count')).toHaveTextContent('已选 2 个');

    const context = screen.getByTestId('micro-quiz-section-context');
    expect(context).toHaveTextContent('She felt nervous before the speech.');
    expect(within(context).getByText('felt').tagName).toBe('STRONG');

    expect(screen.getByTestId('micro-quiz-section-spelling')).toHaveTextContent('f_____');
    expect(screen.getByTestId('micro-quiz-section-sentences')).toHaveTextContent(
      savedSentence.sentence,
    );
    expect(screen.getByTestId('micro-quiz-answer-context')).toHaveTextContent('感到；觉得');
    expect(screen.getByTestId('micro-quiz-answer-spelling')).toHaveTextContent('felt');
    expect(screen.getByTestId('micro-quiz-answer-sentences')).toHaveTextContent(
      savedSentence.zh ?? '',
    );

    // 切换参考答案区显示。
    fireEvent.click(screen.getByTestId('micro-quiz-include-answers'));
    expect(screen.queryByTestId('micro-quiz-answers')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('micro-quiz-include-answers'));
    expect(screen.getByTestId('micro-quiz-answers')).toBeInTheDocument();

    // 切换收藏长难句（第三部分及对应答案一起消失）。
    fireEvent.click(screen.getByTestId('micro-quiz-include-sentences'));
    expect(screen.queryByTestId('micro-quiz-section-sentences')).not.toBeInTheDocument();
    expect(screen.queryByTestId('micro-quiz-answer-sentences')).not.toBeInTheDocument();

    // 手动取消一个卡壳词 → 预览实时更新。
    fireEvent.click(screen.getByTestId('micro-vocab-feel'));
    expect(screen.getByTestId('micro-quiz-selected-count')).toHaveTextContent('已选 1 个');
    expect(screen.getByTestId('micro-quiz-section-context')).toHaveTextContent(
      'Hard work helps you achieve your goals.',
    );
    expect(screen.getByTestId('micro-quiz-section-context')).not.toHaveTextContent(
      'She felt nervous',
    );
    expect(screen.getByTestId('micro-quiz-section-spelling')).toHaveTextContent('a______');
  });

  it('复制 AI 变式题提示词：包含卡壳词与薄弱考点并给出成功反馈', async () => {
    const writeText = vi
      .fn<(text: string) => Promise<void>>()
      .mockResolvedValue(undefined);
    Object.defineProperty(window.navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(
      <MicroQuizModal
        className="高一(3)班"
        vocabPainPoints={[feelPoint]}
        knowledgeStats={[clauses]}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId('micro-quiz-copy-prompt'));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));

    const copied = writeText.mock.calls[0]?.[0];
    if (copied === undefined) {
      throw new Error('剪贴板未收到提示词');
    }
    expect(copied).toContain('felt');
    expect(copied).toContain(getKnowledgeTagLabel('grammar_clause'));
    expect(copied).toContain('grammar_clause');
    expect(copied).toContain('inline_fill');

    await waitFor(() =>
      expect(screen.getByTestId('micro-quiz-feedback')).toHaveTextContent(
        '已复制 AI 变式题提示词',
      ),
    );
  });
});
