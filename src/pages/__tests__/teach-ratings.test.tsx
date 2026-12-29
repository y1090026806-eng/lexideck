/**
 * Rating + question-result tests: real Dexie event writes, class isolation,
 * material switch reload and the "only difficult" filter / empty state.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useAppStore } from '../../app/useAppStore';
import { registerCoreBlocks } from '../../blocks';
import { CURRENT_SCHEMA_VERSION } from '../../core/schema';
import type { QuestionResultEvent } from '../../core/storage/adapter';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import {
  BLOCK_A1,
  CLASS_A,
  CLASS_B,
  MATERIAL_A,
  MATERIAL_B,
  Q1,
  Q2,
  Q_B1,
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

async function queryResults(
  adapter: DexieStorageAdapter,
  classId: string,
): Promise<QuestionResultEvent[]> {
  const events = await adapter.queryMemoryEvents({
    classId,
    materialId: MATERIAL_A,
    type: 'QUESTION_RESULT',
  });
  return events.filter((event): event is QuestionResultEvent => event.type === 'QUESTION_RESULT');
}

function card(questionId: string): HTMLElement {
  return screen.getByTestId(`reading-question-${questionId}`);
}

function rater(questionId: string, level: 'critical' | 'warning' | 'mastered'): HTMLElement {
  return within(card(questionId)).getByTestId(`difficulty-${level}`);
}

async function waitActive(
  questionId: string,
  level: 'critical' | 'warning' | 'mastered',
  active = true,
): Promise<void> {
  await waitFor(() =>
    expect(rater(questionId, level)).toHaveAttribute('data-active', active ? 'true' : 'false'),
  );
}

describe('课堂评级与题目结果', () => {
  it('点击评级真实写入 QUESTION_RESULT 事件，重复点击覆盖同一事件，不触发聚焦', async () => {
    const adapter = await renderStage();

    fireEvent.click(rater(Q1, 'critical'));
    await waitActive(Q1, 'critical');
    expect(rater(Q1, 'warning')).toHaveAttribute('data-active', 'false');
    expect(within(card(Q1)).queryByTestId('accuracy-badge')).not.toBeInTheDocument();
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-phase', 'idle');

    const events = await queryResults(adapter, CLASS_A.id);
    expect(events).toHaveLength(1);
    const first = events[0];
    expect(first).toMatchObject({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      type: 'QUESTION_RESULT',
      classId: CLASS_A.id,
      materialId: MATERIAL_A,
      blockId: BLOCK_A1,
      questionId: Q1,
      questionNumber: '21',
      knowledgeTag: 'reading_detail',
      difficulty: 'critical',
    });
    expect(first?.accuracyRate).toBeUndefined();

    fireEvent.click(rater(Q1, 'warning'));
    await waitActive(Q1, 'warning');
    expect(rater(Q1, 'critical')).toHaveAttribute('data-active', 'false');

    const afterOverwrite = await queryResults(adapter, CLASS_A.id);
    expect(afterOverwrite).toHaveLength(1);
    expect(afterOverwrite[0]?.id).toBe(first?.id);
    expect(afterOverwrite[0]).toMatchObject({ difficulty: 'warning', questionNumber: '21' });
  });

  it('切换班级后评级结果隔离重载：A 班与 B 班互不影响', async () => {
    const adapter = await renderStage();
    fireEvent.click(rater(Q1, 'critical'));
    await waitActive(Q1, 'critical');

    fireEvent.change(screen.getByTestId('class-select'), { target: { value: CLASS_B.id } });
    expect(screen.getByTestId('teach-page')).toHaveAttribute('data-class-id', CLASS_B.id);
    await waitActive(Q1, 'critical', false);
    expect(rater(Q1, 'warning')).toHaveAttribute('data-active', 'false');

    fireEvent.click(rater(Q1, 'mastered'));
    await waitActive(Q1, 'mastered');
    expect(rater(Q1, 'critical')).toHaveAttribute('data-active', 'false');

    fireEvent.change(screen.getByTestId('class-select'), { target: { value: CLASS_A.id } });
    expect(screen.getByTestId('teach-page')).toHaveAttribute('data-class-id', CLASS_A.id);
    await waitActive(Q1, 'critical');
    expect(rater(Q1, 'warning')).toHaveAttribute('data-active', 'false');
    expect(rater(Q1, 'mastered')).toHaveAttribute('data-active', 'false');

    const eventsA = await queryResults(adapter, CLASS_A.id);
    const eventsB = await queryResults(adapter, CLASS_B.id);
    expect(eventsA).toHaveLength(1);
    expect(eventsA[0]).toMatchObject({ classId: CLASS_A.id, questionId: Q1, difficulty: 'critical' });
    expect(eventsB).toHaveLength(1);
    expect(eventsB[0]).toMatchObject({ classId: CLASS_B.id, questionId: Q1, difficulty: 'mastered' });
  });

  it('切到另一份资料会清空旧结果并重载当前资料的评级；焦点同时清空', async () => {
    const adapter = await renderStage();
    fireEvent.keyDown(window, { key: 'PageDown' });
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-phase', 'question');
    fireEvent.click(rater(Q1, 'critical'));
    await waitActive(Q1, 'critical');

    act(() => {
      useAppStore.getState().openMaterial(MATERIAL_B);
    });
    await waitFor(() =>
      expect(screen.getByTestId('teach-page')).toHaveAttribute('data-material-id', MATERIAL_B),
    );
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-phase', 'idle');
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-step-count', '2');
    expect(screen.getByTestId(`reading-question-${Q_B1}`)).toBeInTheDocument();
    expect(rater(Q_B1, 'critical')).toHaveAttribute('data-active', 'false');
    expect(within(card(Q_B1)).queryByTestId('accuracy-badge')).not.toBeInTheDocument();

    act(() => {
      useAppStore.getState().openMaterial(MATERIAL_A);
    });
    await waitFor(() =>
      expect(screen.getByTestId('teach-page')).toHaveAttribute('data-material-id', MATERIAL_A),
    );
    await waitActive(Q1, 'critical');
    expect(rater(Q2, 'critical')).toHaveAttribute('data-active', 'false');
    expect(await queryResults(adapter, CLASS_A.id)).toHaveLength(1);
  });

  it('仅看错题过滤题卡与翻页笔目标，空态诚实显示；关闭后恢复全部', async () => {
    await renderStage();
    fireEvent.click(screen.getByTestId('dock-tab-tools'));
    const toggle = screen.getByTestId('only-difficult-toggle');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('reading-empty')).toBeInTheDocument();
    expect(screen.queryByTestId(`reading-question-${Q1}`)).not.toBeInTheDocument();
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-step-count', '0');
    expect(screen.getByTestId('stepper-next')).toBeDisabled();
    fireEvent.click(toggle);

    fireEvent.click(rater(Q1, 'warning'));
    await waitActive(Q1, 'warning');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId(`reading-question-${Q1}`)).toBeInTheDocument();
    expect(screen.queryByTestId(`reading-question-${Q2}`)).not.toBeInTheDocument();
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-step-count', '1');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId(`reading-question-${Q1}`)).toBeInTheDocument();
    expect(screen.getByTestId(`reading-question-${Q2}`)).toBeInTheDocument();
    expect(screen.getByTestId('stepper-capsule')).toHaveAttribute('data-step-count', '2');
  });

  it('未选班级时评级给出诚实提示且不写库，关闭提示后消失', async () => {
    const adapter = await renderStage();
    act(() => {
      useAppStore.setState({ currentClassId: null });
    });
    await waitFor(() =>
      expect(screen.getByTestId('teach-page')).toHaveAttribute('data-class-id', ''),
    );

    fireEvent.click(rater(Q1, 'critical'));
    const notice = await screen.findByTestId('teach-notice');
    expect(notice).toHaveTextContent('请先选择班级与资料，再为题目评级');
    expect(rater(Q1, 'critical')).toHaveAttribute('data-active', 'false');
    expect(await adapter.queryMemoryEvents({ type: 'QUESTION_RESULT' })).toHaveLength(0);

    fireEvent.click(screen.getByTestId('teach-notice-dismiss'));
    expect(screen.queryByTestId('teach-notice')).not.toBeInTheDocument();
  });
});
