/**
 * Bulk accuracy paste tests: real `parseAccuracyText` + real Dexie
 * `upsertQuestionResult`, question-number matching, overwrite, block scoping
 * and honest errors for noise / unmatched numbers.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { registerCoreBlocks } from '../../blocks';
import type { QuestionResultEvent } from '../../core/storage/adapter';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import {
  BLOCK_A1,
  BLOCK_A2,
  CLASS_A,
  MATERIAL_A,
  Q1,
  Q2,
  disposeAdapters,
  renderStage,
  resetTeachState,
} from '../teach/__tests__/teach-fixtures';

beforeAll(() => {
  registerCoreBlocks();
});

beforeEach(() => {
  resetTeachState();
});

afterEach(async () => {
  cleanup();
  await disposeAdapters();
});

function openPrep(): void {
  fireEvent.click(screen.getByTestId('stage-mode-toggle'));
}

async function queryResults(adapter: DexieStorageAdapter): Promise<QuestionResultEvent[]> {
  const events = await adapter.queryMemoryEvents({
    classId: CLASS_A.id,
    materialId: MATERIAL_A,
    type: 'QUESTION_RESULT',
  });
  return events.filter((event): event is QuestionResultEvent => event.type === 'QUESTION_RESULT');
}

function byQuestion(events: QuestionResultEvent[], questionId: string): QuestionResultEvent {
  const found = events.find((event) => event.questionId === questionId);
  if (found === undefined) {
    throw new Error(`missing question result for ${questionId}`);
  }
  return found;
}

function card(questionId: string): HTMLElement {
  return screen.getByTestId(`reading-question-${questionId}`);
}

async function applyText(text: string): Promise<void> {
  fireEvent.click(screen.getByTestId('prep-tab-accuracy'));
  fireEvent.change(screen.getByTestId('accuracy-input'), { target: { value: text } });
  fireEvent.click(screen.getByTestId('apply-accuracy'));
}

describe('备课态批量得分率', () => {
  it('粘贴得分率后按题号匹配落库，并实时显示徽章与评级', async () => {
    const adapter = await renderStage();
    openPrep();

    await applyText('21 82%\n22 49.9%\n23 60%');
    const feedback = await screen.findByTestId('accuracy-feedback');
    expect(feedback).toHaveTextContent('匹配 2 题 / 共解析 3 条');
    expect(feedback).toHaveTextContent('未匹配题号：23');

    const events = await queryResults(adapter);
    expect(events).toHaveLength(2);
    const first = byQuestion(events, Q1);
    expect(first).toMatchObject({
      classId: CLASS_A.id,
      materialId: MATERIAL_A,
      blockId: BLOCK_A1,
      questionNumber: '21',
      knowledgeTag: 'reading_detail',
      difficulty: 'mastered',
      accuracyRate: 82,
    });
    const second = byQuestion(events, Q2);
    expect(second).toMatchObject({
      questionNumber: '22',
      knowledgeTag: 'reading_main_idea',
      difficulty: 'critical',
      accuracyRate: 49.9,
    });
    expect(first.updatedAt).toBeGreaterThan(0);
    expect(second.updatedAt).toBeGreaterThanOrEqual(first.updatedAt);

    await waitFor(() =>
      expect(within(card(Q1)).getByTestId('accuracy-badge')).toHaveTextContent('正确率 82%'),
    );
    expect(within(card(Q2)).getByTestId('accuracy-badge')).toHaveTextContent('正确率 49.9%');
    expect(within(card(Q1)).getByTestId('difficulty-mastered')).toHaveAttribute(
      'data-active',
      'true',
    );
    expect(within(card(Q1)).getByTestId('difficulty-critical')).toHaveAttribute(
      'data-active',
      'false',
    );
    expect(within(card(Q2)).getByTestId('difficulty-critical')).toHaveAttribute(
      'data-active',
      'true',
    );
  });

  it('再次粘贴会覆盖同一题的结果并保留事件 id；50 与 75 落在边界提醒档', async () => {
    const adapter = await renderStage();
    openPrep();

    await applyText('21 82%\n22 49.9%');
    await screen.findByTestId('accuracy-feedback');
    await waitFor(() =>
      expect(within(card(Q1)).getByTestId('accuracy-badge')).toHaveTextContent('正确率 82%'),
    );
    const before = await queryResults(adapter);
    const idsBefore = before.map((event) => event.id).sort();

    await applyText('021 75%\n22 75.1%');
    await waitFor(() =>
      expect(screen.getByTestId('accuracy-feedback')).toHaveTextContent(
        '匹配 2 题 / 共解析 2 条',
      ),
    );
    const afterFirst = await queryResults(adapter);
    expect(afterFirst).toHaveLength(2);
    expect(afterFirst.map((event) => event.id).sort()).toEqual(idsBefore);
    expect(byQuestion(afterFirst, Q1)).toMatchObject({
      questionNumber: '21',
      difficulty: 'warning',
      accuracyRate: 75,
    });
    expect(byQuestion(afterFirst, Q2)).toMatchObject({
      questionNumber: '22',
      difficulty: 'mastered',
      accuracyRate: 75.1,
    });
    await waitFor(() =>
      expect(within(card(Q1)).getByTestId('accuracy-badge')).toHaveTextContent('正确率 75%'),
    );
    expect(within(card(Q2)).getByTestId('accuracy-badge')).toHaveTextContent('正确率 75.1%');

    await applyText('21 50%\n22 49.9%');
    await waitFor(() =>
      expect(screen.getByTestId('accuracy-feedback')).toHaveTextContent(
        '匹配 2 题 / 共解析 2 条',
      ),
    );
    const afterSecond = await queryResults(adapter);
    expect(afterSecond).toHaveLength(2);
    expect(byQuestion(afterSecond, Q1)).toMatchObject({ difficulty: 'warning', accuracyRate: 50 });
    expect(byQuestion(afterSecond, Q2)).toMatchObject({ difficulty: 'critical', accuracyRate: 49.9 });
  });

  it('噪音文本与全部未匹配题号给出诚实错误且不写库', async () => {
    const adapter = await renderStage();
    openPrep();

    await applyText('这不是得分率');
    const noiseError = await screen.findByTestId('accuracy-error');
    expect(noiseError).toHaveTextContent('未识别到得分率');
    expect(noiseError).toHaveTextContent('匹配 0 题 / 共解析 0 条');
    expect(await queryResults(adapter)).toHaveLength(0);
    expect(screen.queryByTestId('accuracy-feedback')).not.toBeInTheDocument();

    await applyText('99 40%');
    await waitFor(() =>
      expect(screen.getByTestId('accuracy-error')).toHaveTextContent('匹配 0 题 / 共解析 1 条'),
    );
    expect(screen.getByTestId('accuracy-error')).toHaveTextContent(
      '没有与当前题块匹配的题号：99',
    );
    expect(await queryResults(adapter)).toHaveLength(0);
  });

  it('只写入当前题块：切换到第二块后按该块题号匹配，不污染第一块', async () => {
    const adapter = await renderStage();
    openPrep();
    await applyText('21 82%');
    await screen.findByTestId('accuracy-feedback');
    await waitFor(() =>
      expect(within(card(Q1)).getByTestId('accuracy-badge')).toHaveTextContent('正确率 82%'),
    );

    fireEvent.click(screen.getByTestId(`block-tab-${BLOCK_A2}`));
    expect(screen.getByTestId('prep-toolbar')).toHaveAttribute('data-block-id', BLOCK_A2);
    await applyText('21 45%');
    await waitFor(() =>
      expect(screen.getByTestId('accuracy-feedback')).toHaveTextContent(
        '匹配 1 题 / 共解析 1 条',
      ),
    );

    const events = await queryResults(adapter);
    expect(events).toHaveLength(2);
    const firstBlock = events.find((event) => event.blockId === BLOCK_A1);
    const secondBlock = events.find((event) => event.blockId === BLOCK_A2);
    expect(firstBlock).toMatchObject({ questionId: Q1, accuracyRate: 82, difficulty: 'mastered' });
    expect(secondBlock).toMatchObject({
      questionId: 'b-a2-q1',
      questionNumber: '21',
      accuracyRate: 45,
      difficulty: 'critical',
    });
    expect(events.filter((event) => event.questionId === Q1)).toHaveLength(1);
  });
});
