import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StorageProvider } from '../../app/storage-context';
import { useAppStore } from '../../app/useAppStore';
import { registerCoreBlocks } from '../../blocks';
import { getKnowledgeTagLabel } from '../../blocks/shared/labels';
import { BlockSchema } from '../../core/schema';
import type { Material } from '../../core/schema';
import {
  classProfileFixture,
  createHarness,
  disposeHarnesses,
  materialFixture,
  questionResultEvent,
  savedSentenceEvent,
  wordLookupEvent,
} from '../../core/storage/__tests__/helpers';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import { AnalyticsPage } from '../AnalyticsPage';
import { TeachStagePage } from '../TeachStagePage';

const DAY = 86_400_000;

function resetAppState(): void {
  window.history.replaceState(null, '', '/');
  useAppStore.setState({
    route: 'library',
    classes: [],
    currentClassId: null,
    materials: [],
    activeMaterialId: null,
    activeBlockId: null,
    stageMode: 'teach',
    ingestTab: 'ai',
    passageFontSize: 20,
    questionFontSize: 18,
    showContextVocabMarks: true,
    showTranslation: false,
    onlyDifficult: false,
    hydrated: false,
  });
}

async function seedAnalytics(adapter: DexieStorageAdapter): Promise<void> {
  const now = Date.now();
  await adapter.saveClass(classProfileFixture('class-a', { name: '高一(1)班' }));
  await adapter.saveClass(
    classProfileFixture('class-b', { name: '高一(2)班', createdAt: 1_700_000_000_001 }),
  );
  await adapter.saveMaterial(
    materialFixture('mat-a', { title: '阅读卷一', createdAt: 1_700_000_000_000 }),
  );
  await adapter.saveMaterial(
    materialFixture('mat-b', { title: '听力卷二', createdAt: 1_700_000_000_001 }),
  );

  await adapter.appendMemoryEvent(
    wordLookupEvent('w-observe', 'class-a', 'mat-a', now - DAY, {
      word: 'observe',
      lemma: 'observe',
      contextMeaning: '观察',
      sentence: 'We observe birds every spring.',
      flaggedAsTricky: true,
    }),
  );
  await adapter.appendMemoryEvent(
    wordLookupEvent('w-protect', 'class-a', 'mat-a', now - DAY, {
      word: 'protect',
      lemma: 'protect',
      sentence: 'We should protect the forest.',
    }),
  );
  await adapter.appendMemoryEvent(
    wordLookupEvent('w-ancient', 'class-a', 'mat-b', now - 10 * DAY, {
      word: 'ancient',
      lemma: 'ancient',
      sentence: 'They studied ancient trees.',
    }),
  );
  await adapter.upsertQuestionResult(
    questionResultEvent('q-a', 'class-a', 'mat-a', now - DAY, {
      knowledgeTag: 'reading_detail',
      difficulty: 'critical',
      accuracyRate: 40,
    }),
  );
  await adapter.appendMemoryEvent(
    savedSentenceEvent('s-a', 'class-a', 'mat-a', now - DAY, {
      sentence: 'Only in this way can we learn.',
      zh: '只有这样我们才能学习。',
    }),
  );

  await adapter.appendMemoryEvent(
    wordLookupEvent('w-brisk', 'class-b', 'mat-b', now - DAY, {
      word: 'brisk',
      lemma: 'brisk',
      sentence: 'We took a brisk walk before class.',
      flaggedAsTricky: false,
    }),
  );
  await adapter.upsertQuestionResult(
    questionResultEvent('q-b', 'class-b', 'mat-b', now - DAY, {
      knowledgeTag: 'listening_detail',
      difficulty: 'warning',
      accuracyRate: 60,
    }),
  );
  await adapter.appendMemoryEvent(
    savedSentenceEvent('s-b', 'class-b', 'mat-b', now - DAY, {
      sentence: 'The early bird catches the worm.',
      zh: '早起的鸟儿有虫吃。',
    }),
  );
}

async function renderAnalytics(adapter: DexieStorageAdapter): Promise<void> {
  const classes = await adapter.listClasses();
  const materials = await adapter.listMaterials();
  useAppStore.getState().hydrate(classes, materials);
  render(
    <StorageProvider storage={adapter}>
      <AnalyticsPage />
    </StorageProvider>,
  );
}

function currentMaterial(): Material {
  return materialFixture('mat-current', {
    title: '新卷：观鸟',
    blocks: [
      BlockSchema.parse({
        id: 'b-current',
        title: '阅读理解',
        type: 'reading_mcq',
        paragraphs: [{ id: 'b-current-p1', en: 'We observed the birds every morning.' }],
        questions: [
          {
            id: 'b-current-q1',
            number: '1',
            stem: 'What did they observe?',
            options: [
              { label: 'A', text: 'The birds.' },
              { label: 'B', text: 'The river.' },
            ],
            answer: 'A',
            knowledgeTag: 'reading_detail',
            analysis: { whyCorrect: 'The paragraph mentions the birds.' },
          },
        ],
      }),
    ],
  });
}

describe('AnalyticsPage and TeachStagePage memory callback', () => {
  beforeAll(() => {
    registerCoreBlocks();
  });

  beforeEach(() => {
    resetAppState();
  });

  afterEach(async () => {
    cleanup();
    await disposeHarnesses();
  });

  it('renders real Dexie analytics with class switch, time filter, three tabs and collection deletion', async () => {
    const harness = createHarness('analytics-page');
    const adapter = harness.adapter;
    await seedAnalytics(adapter);
    await renderAnalytics(adapter);

    expect(useAppStore.getState().currentClassId).toBe('class-a');
    expect(await screen.findByTestId('vocab-item-observe')).toBeInTheDocument();
    expect(screen.getByTestId('vocab-item-protect')).toBeInTheDocument();
    expect(await screen.findByTestId('vocab-item-ancient')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('only-starred-toggle'));
    expect(screen.getByTestId('vocab-item-observe')).toBeInTheDocument();
    expect(screen.queryByTestId('vocab-item-protect')).toBeNull();
    expect(screen.queryByTestId('vocab-item-ancient')).toBeNull();
    fireEvent.click(screen.getByTestId('only-starred-toggle'));

    fireEvent.click(screen.getByTestId('range-7d'));
    await waitFor(() => expect(screen.queryByTestId('vocab-item-ancient')).toBeNull());
    expect(screen.getByTestId('vocab-item-observe')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('range-30d'));
    expect(await screen.findByTestId('vocab-item-ancient')).toBeInTheDocument();

    fireEvent.change(screen.getByTestId('analytics-class-select'), {
      target: { value: 'class-b' },
    });
    expect(await screen.findByTestId('vocab-item-brisk')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId('vocab-item-observe')).toBeNull());

    fireEvent.click(screen.getByTestId('analytics-tab-knowledge'));
    const row = await screen.findByTestId('knowledge-row-listening_detail');
    expect(row).toHaveTextContent(getKnowledgeTagLabel('listening_detail'));
    expect(row).toHaveTextContent('共 1 题');
    expect(row).toHaveTextContent('红色 0');
    expect(row).toHaveTextContent('黄色 1');
    expect(row).toHaveTextContent('平均得分率 60%');

    fireEvent.click(screen.getByTestId('analytics-tab-sentences'));
    expect(await screen.findByTestId('sentence-item-s-b')).toHaveTextContent(
      'The early bird catches the worm.',
    );
    fireEvent.change(screen.getByTestId('sentence-search'), { target: { value: 'no-match' } });
    await waitFor(() => expect(screen.queryByTestId('sentence-item-s-b')).toBeNull());
    fireEvent.change(screen.getByTestId('sentence-search'), { target: { value: '' } });
    expect(await screen.findByTestId('sentence-item-s-b')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('sentence-delete-s-b'));
    await waitFor(() => expect(screen.queryByTestId('sentence-item-s-b')).toBeNull());
    const events = await adapter.queryMemoryEvents({ classId: 'class-b' });
    expect(events.some((event) => event.id === 's-b')).toBe(false);
    expect(screen.getByRole('heading', { name: '教学库备份' })).toBeInTheDocument();
  });

  it('shows the old-word callback badge and panel on TeachStagePage without self events', async () => {
    const harness = createHarness('teach-memory-callback');
    const adapter = harness.adapter;
    const now = Date.now();
    const current = currentMaterial();
    const history = materialFixture('mat-history', {
      title: '历史卷：城市观鸟',
      blocks: [],
    });
    await adapter.saveClass(classProfileFixture('class-a', { name: '高一(1)班' }));
    await adapter.saveMaterial(current);
    await adapter.saveMaterial(history);
    await adapter.appendMemoryEvent(
      wordLookupEvent('h1', 'class-a', 'mat-history', now - 2 * DAY, {
        word: 'observe',
        lemma: 'observe',
        contextMeaning: '观察',
        sentence: 'Scientists observe the flyway.',
        flaggedAsTricky: false,
      }),
    );
    await adapter.appendMemoryEvent(
      wordLookupEvent('h2', 'class-a', 'mat-history', now - DAY, {
        word: 'observes',
        lemma: 'observe',
        contextMeaning: '观察',
        sentence: 'They observe the flock.',
        flaggedAsTricky: false,
      }),
    );
    await adapter.upsertQuestionResult(
      questionResultEvent('q-history', 'class-a', 'mat-history', now - DAY, {
        knowledgeTag: 'reading_detail',
        difficulty: 'critical',
        accuracyRate: 35,
      }),
    );
    const classes = await adapter.listClasses();
    const materials = await adapter.listMaterials();
    const store = useAppStore.getState();
    store.hydrate(classes, materials);
    store.openMaterial('mat-current');
    render(
      <StorageProvider storage={adapter}>
        <TeachStagePage />
      </StorageProvider>,
    );

    expect(screen.queryByTestId('memory-callback-panel')).toBeNull();
    const badge = await screen.findByTestId('memory-callback-toggle');
    expect(badge).toHaveTextContent('旧词复现 (2)');
    fireEvent.click(badge);
    const panel = screen.getByTestId('memory-callback-panel');
    expect(panel).toHaveTextContent('历史卷：城市观鸟');
    expect(screen.getByTestId('memory-callback-item-observe')).toHaveTextContent(
      '历史点击 2 次',
    );
    expect(screen.getByTestId('memory-callback-weak-reading_detail')).toHaveTextContent(
      getKnowledgeTagLabel('reading_detail'),
    );
    fireEvent.click(screen.getByTestId('memory-callback-close'));
    expect(screen.queryByTestId('memory-callback-panel')).toBeNull();
  });
});
