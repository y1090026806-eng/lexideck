/**
 * E2E 场景 4：讲评台完整课堂闭环 —— 键盘三拍（PageDown/PageUp/Escape）→ 评级落库
 * → 仅看错题过滤 → 备课态批量得分率 → 新建第二个班验证隔离 → 切回验证保留
 * → 卸载重挂载验证持久化。全程真实 Dexie，无任何存储/网络/引擎 mock。
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { SEED_CLASS_ID, SEED_MATERIAL_ID } from '../../core/storage/seed';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import {
  createClassThroughLibrary,
  createE2EAdapter,
  paragraphOf,
  questionCard,
  questionResults,
  rater,
  renderE2EApp,
  resetE2EState,
  teardownE2E,
  waitForAccuracy,
  waitForLibrary,
  waitForRater,
  waitForTeach,
  wordLookups,
  wordToken,
} from './e2e-harness';

const SEED_BLOCK_ID = 'seed-block-1';
const Q1 = 'seed-q1';
const Q2 = 'seed-q2';
const SEED_TITLE = '晨读十分钟：一个小习惯带来的改变';
const SECOND_CLASS_NAME = '高二(2)班';

let adapter: DexieStorageAdapter | null = null;

/** Always resolve the live capsule (it is remounted across route changes). */
function capsule(): HTMLElement {
  return screen.getByTestId('stepper-capsule');
}

function progress(): HTMLElement {
  return screen.getByTestId('stepper-progress');
}
beforeEach(() => {
  resetE2EState('/#/library');
});
afterEach(async () => {
  const current = adapter;
  adapter = null;
  await teardownE2E(current);
});

describe('E2E 场景 4：讲评台课堂闭环（真实 Dexie 持久化）', () => {
  it('键盘三拍 → 评级 → 仅看错题 → 批量得分率 → 切班隔离 → 重挂载持久化', async () => {
    const db = createE2EAdapter();
    adapter = db;
    renderE2EApp(db);
    await waitForLibrary();

    // 0) 从资料库真实入口进入种子资料讲评台（当前班级为种子班）。
    fireEvent.click(screen.getByTestId(`start-teach-${SEED_MATERIAL_ID}`));
    const firstPage = await waitForTeach(SEED_MATERIAL_ID);
    expect(firstPage).toHaveAttribute('data-class-id', SEED_CLASS_ID);
    expect(firstPage).toHaveAttribute('data-stage-mode', 'teach');
    await waitFor(() => expect(window.location.hash).toBe(`#/teach/${SEED_MATERIAL_ID}`));
    expect(screen.getByTestId('material-title')).toHaveTextContent(SEED_TITLE);
    expect(capsule()).toHaveAttribute('data-step-count', '2');
    expect(capsule()).toHaveAttribute('data-phase', 'idle');
    expect(capsule()).toHaveAttribute('data-active-question-id', '');
    expect(progress()).toHaveTextContent('待命（共 2 题）');
    expect(screen.getByTestId('stepper-prev')).toBeDisabled();
    expect(screen.getByTestId('stepper-clear')).toBeDisabled();

    // 1) 键盘三拍：PageDown ×3 走完 q1 的 题目 → 原文依据 → 答案；PageUp 回退；Escape 清除。
    fireEvent.keyDown(window, { key: 'PageDown' });
    expect(capsule()).toHaveAttribute('data-phase', 'question');
    expect(capsule()).toHaveAttribute('data-step-index', '0');
    expect(capsule()).toHaveAttribute('data-step-phase', 'question');
    expect(capsule()).toHaveAttribute('data-active-question-id', Q1);
    expect(capsule()).toHaveAttribute('data-started', 'true');
    expect(progress()).toHaveTextContent('第 1/2 题 · 题目');
    expect(questionCard(Q1)).toHaveAttribute('data-active', 'true');
    expect(questionCard(Q2)).toHaveAttribute('data-active', 'false');

    fireEvent.keyDown(window, { key: 'PageDown' });
    expect(capsule()).toHaveAttribute('data-phase', 'evidence');
    expect(progress()).toHaveTextContent('第 1/2 题 · 原文依据');
    expect(paragraphOf('seed-p1')).toHaveAttribute('data-spotlight-state', 'active');
    expect(paragraphOf('seed-p2')).toHaveAttribute('data-spotlight-state', 'dim');
    const anchorMark = screen.getByTestId('spotlight-anchor-mark');
    expect(anchorMark).toHaveAttribute('data-spotlight-anchor', 'seed-anchor-1');
    expect(anchorMark).toHaveTextContent('She says the habit has made her more confident');

    fireEvent.keyDown(window, { key: 'PageDown' });
    expect(capsule()).toHaveAttribute('data-phase', 'answer');
    expect(progress()).toHaveTextContent('第 1/2 题 · 答案');
    expect(screen.getByTestId(`answer-${Q1}`)).toBeInTheDocument();
    expect(screen.getByTestId(`answer-label-${Q1}`)).toHaveTextContent('B');

    // PageUp 回退到原文依据、PageDown 回答案；再下一拍进入第 2 题题目，PageUp 回到第 1 题答案。
    fireEvent.keyDown(window, { key: 'PageUp' });
    expect(capsule()).toHaveAttribute('data-phase', 'evidence');
    expect(progress()).toHaveTextContent('第 1/2 题 · 原文依据');
    fireEvent.keyDown(window, { key: 'PageDown' });
    expect(capsule()).toHaveAttribute('data-phase', 'answer');
    fireEvent.keyDown(window, { key: 'PageDown' });
    expect(capsule()).toHaveAttribute('data-phase', 'question');
    expect(capsule()).toHaveAttribute('data-step-index', '1');
    expect(capsule()).toHaveAttribute('data-active-question-id', Q2);
    expect(progress()).toHaveTextContent('第 2/2 题 · 题目');
    expect(questionCard(Q2)).toHaveAttribute('data-active', 'true');
    fireEvent.keyDown(window, { key: 'PageUp' });
    expect(capsule()).toHaveAttribute('data-phase', 'answer');
    expect(capsule()).toHaveAttribute('data-active-question-id', Q1);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(capsule()).toHaveAttribute('data-phase', 'idle');
    expect(capsule()).toHaveAttribute('data-active-question-id', '');
    expect(capsule()).toHaveAttribute('data-started', 'false');
    expect(progress()).toHaveTextContent('待命（共 2 题）');
    expect(screen.queryByTestId('spotlight-anchor-mark')).not.toBeInTheDocument();
    expect(paragraphOf('seed-p1')).toHaveAttribute('data-spotlight-state', 'normal');
    expect(paragraphOf('seed-p2')).toHaveAttribute('data-spotlight-state', 'normal');

    // 2) 评级 q1 为 critical：真实落库 QUESTION_RESULT，不移动聚焦，也不虚构正确率徽标。
    fireEvent.click(rater(Q1, 'critical'));
    await waitForRater(Q1, 'critical');
    expect(rater(Q1, 'critical')).toHaveAttribute('aria-pressed', 'true');
    expect(rater(Q1, 'warning')).toHaveAttribute('data-active', 'false');
    expect(capsule()).toHaveAttribute('data-phase', 'idle');
    expect(within(questionCard(Q1)).queryByTestId('accuracy-badge')).not.toBeInTheDocument();

    await waitFor(async () => {
      expect(await questionResults(db, SEED_CLASS_ID, SEED_MATERIAL_ID)).toHaveLength(1);
    });
    const [rated] = await questionResults(db, SEED_CLASS_ID, SEED_MATERIAL_ID);
    expect(rated).toMatchObject({
      id: `qr-${SEED_CLASS_ID}-${SEED_MATERIAL_ID}-${SEED_BLOCK_ID}-${Q1}`,
      type: 'QUESTION_RESULT',
      classId: SEED_CLASS_ID,
      materialId: SEED_MATERIAL_ID,
      blockId: SEED_BLOCK_ID,
      questionId: Q1,
      questionNumber: '1',
      knowledgeTag: 'reading_detail',
      difficulty: 'critical',
    });
    expect(rated?.accuracyRate).toBeUndefined();

    // 3) 仅看错题：只保留已评级的 q1，翻页笔目标缩为 1 题；关闭过滤恢复 2 题。
    fireEvent.click(screen.getByTestId('dock-tab-tools'));
    const onlyDifficult = screen.getByTestId('only-difficult-toggle');
    fireEvent.click(onlyDifficult);
    expect(onlyDifficult).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId(`reading-question-${Q1}`)).toBeInTheDocument();
    expect(screen.queryByTestId(`reading-question-${Q2}`)).not.toBeInTheDocument();
    expect(capsule()).toHaveAttribute('data-step-count', '1');
    expect(progress()).toHaveTextContent('待命（共 1 题）');
    expect(capsule()).toHaveAttribute('data-phase', 'idle');

    fireEvent.keyDown(window, { key: 'PageDown' });
    expect(capsule()).toHaveAttribute('data-phase', 'question');
    expect(capsule()).toHaveAttribute('data-step-index', '0');
    expect(capsule()).toHaveAttribute('data-active-question-id', Q1);
    expect(progress()).toHaveTextContent('第 1/1 题 · 题目');
    fireEvent.keyDown(window, { key: 'Escape' });

    fireEvent.click(onlyDifficult);
    expect(onlyDifficult).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId(`reading-question-${Q1}`)).toBeInTheDocument();
    expect(screen.getByTestId(`reading-question-${Q2}`)).toBeInTheDocument();
    expect(capsule()).toHaveAttribute('data-step-count', '2');
    expect(progress()).toHaveTextContent('待命（共 2 题）');

    // 4) 备课态：批量粘贴 1 45% / 2 80%，真实写回两条结果并派生 45%/80% 徽标与评级。
    fireEvent.click(screen.getByTestId('stage-mode-toggle'));
    expect(screen.getByTestId('teach-page')).toHaveAttribute('data-stage-mode', 'prep');
    expect(screen.queryByTestId('stepper-capsule')).not.toBeInTheDocument();
    expect(screen.getByTestId('prep-toolbar')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('prep-tab-accuracy'));
    fireEvent.change(screen.getByTestId('accuracy-input'), { target: { value: '1 45%\n2 80%' } });
    fireEvent.click(screen.getByTestId('apply-accuracy'));
    const feedback = await screen.findByTestId('accuracy-feedback', undefined, { timeout: 3000 });
    expect(feedback).toHaveTextContent('匹配 2 题 / 共解析 2 条');

    await waitFor(async () => {
      expect(await questionResults(db, SEED_CLASS_ID, SEED_MATERIAL_ID)).toHaveLength(2);
    });
    const afterBatch = await questionResults(db, SEED_CLASS_ID, SEED_MATERIAL_ID);
    const byQuestion = new Map(afterBatch.map((event) => [event.questionId, event]));
    expect(byQuestion.get(Q1)).toMatchObject({
      blockId: SEED_BLOCK_ID,
      questionNumber: '1',
      difficulty: 'critical',
      accuracyRate: 45,
    });
    expect(byQuestion.get(Q2)).toMatchObject({
      blockId: SEED_BLOCK_ID,
      questionNumber: '2',
      difficulty: 'mastered',
      accuracyRate: 80,
    });
    await waitForAccuracy(Q1, '正确率 45%');
    await waitForAccuracy(Q2, '正确率 80%');
    await waitForRater(Q1, 'critical');
    await waitForRater(Q2, 'mastered');

    // 5) 返回资料库新建第二个班，再进入同一份资料的讲评台：不继承种子班任何评级/得分率。
    fireEvent.click(screen.getByTestId('teach-back'));
    await waitForLibrary();
    const secondClassId = await createClassThroughLibrary(db, SECOND_CLASS_NAME, '高二');
    expect(secondClassId).not.toBe(SEED_CLASS_ID);

    fireEvent.click(screen.getByTestId(`start-teach-${SEED_MATERIAL_ID}`));
    const secondPage = await waitForTeach(SEED_MATERIAL_ID);
    expect(secondPage).toHaveAttribute('data-class-id', secondClassId);
    expect(screen.getByTestId('class-select')).toHaveValue(secondClassId);

    expect(screen.queryByTestId('accuracy-badge')).not.toBeInTheDocument();
    expect(rater(Q1, 'critical')).toHaveAttribute('data-active', 'false');
    expect(rater(Q2, 'mastered')).toHaveAttribute('data-active', 'false');
    expect(capsule()).toHaveAttribute('data-step-count', '2');
    expect(progress()).toHaveTextContent('待命（共 2 题）');
    await waitFor(async () => {
      expect(await questionResults(db, secondClassId, SEED_MATERIAL_ID)).toHaveLength(0);
    });

    // 5b) 切班后 WordEngineProvider 随班级重建：新班点词归属新班，不写进种子班。
    expect(await wordLookups(db, SEED_CLASS_ID, SEED_MATERIAL_ID)).toHaveLength(0);
    fireEvent.click(wordToken('seed-p1', 'confident'));
    await screen.findByTestId('word-engine-popover', undefined, { timeout: 3000 });
    await waitFor(async () => {
      expect(await wordLookups(db, secondClassId, SEED_MATERIAL_ID)).toHaveLength(1);
    });
    const [secondLookup] = await wordLookups(db, secondClassId, SEED_MATERIAL_ID);
    expect(secondLookup).toMatchObject({
      type: 'WORD_LOOKUP',
      classId: secondClassId,
      materialId: SEED_MATERIAL_ID,
      blockId: SEED_BLOCK_ID,
      word: 'confident',
      lemma: 'confident',
    });
    expect(await wordLookups(db, SEED_CLASS_ID, SEED_MATERIAL_ID)).toHaveLength(0);
    fireEvent.click(screen.getByTestId('popover-close'));
    expect(screen.queryByTestId('word-engine-popover')).not.toBeInTheDocument();

    // 6) 切回种子班：旧评级与得分率原样恢复，两个班数据互不串扰。
    fireEvent.change(screen.getByTestId('class-select'), { target: { value: SEED_CLASS_ID } });
    await waitFor(() =>
      expect(screen.getByTestId('teach-page')).toHaveAttribute('data-class-id', SEED_CLASS_ID),
    );
    await waitForRater(Q1, 'critical');
    await waitForRater(Q2, 'mastered');
    await waitForAccuracy(Q1, '正确率 45%');
    await waitForAccuracy(Q2, '正确率 80%');
    expect(rater(Q1, 'warning')).toHaveAttribute('data-active', 'false');
    expect(await questionResults(db, SEED_CLASS_ID, SEED_MATERIAL_ID)).toHaveLength(2);
    expect(await questionResults(db, secondClassId, SEED_MATERIAL_ID)).toHaveLength(0);

    // 6b) 切回种子班后再点同一个词：只写入种子班，两个班的查词记录互不串扰。
    fireEvent.click(wordToken('seed-p1', 'confident'));
    await screen.findByTestId('word-engine-popover', undefined, { timeout: 3000 });
    await waitFor(async () => {
      expect(await wordLookups(db, SEED_CLASS_ID, SEED_MATERIAL_ID)).toHaveLength(1);
    });
    const [seedLookup] = await wordLookups(db, SEED_CLASS_ID, SEED_MATERIAL_ID);
    expect(seedLookup).toMatchObject({
      type: 'WORD_LOOKUP',
      classId: SEED_CLASS_ID,
      materialId: SEED_MATERIAL_ID,
      blockId: SEED_BLOCK_ID,
      word: 'confident',
      lemma: 'confident',
    });
    expect(await wordLookups(db, secondClassId, SEED_MATERIAL_ID)).toHaveLength(1);
    fireEvent.click(screen.getByTestId('popover-close'));
    expect(screen.queryByTestId('word-engine-popover')).not.toBeInTheDocument();

    // 7) 卸载后按同一 teach hash 重挂载：仍从真实 DB 恢复种子班的评级与得分率。
    cleanup();
    expect(window.location.hash).toBe(`#/teach/${SEED_MATERIAL_ID}`);
    renderE2EApp(db);
    const remounted = await screen.findByTestId('teach-page', undefined, { timeout: 3000 });
    expect(remounted).toHaveAttribute('data-material-id', SEED_MATERIAL_ID);
    expect(remounted).toHaveAttribute('data-class-id', SEED_CLASS_ID);
    expect(remounted).toHaveAttribute('data-stage-mode', 'teach');
    expect(capsule()).toHaveAttribute('data-step-count', '2');
    await waitForRater(Q1, 'critical');
    await waitForRater(Q2, 'mastered');
    await waitForAccuracy(Q1, '正确率 45%');
    await waitForAccuracy(Q2, '正确率 80%');
    expect(await questionResults(db, SEED_CLASS_ID, SEED_MATERIAL_ID)).toHaveLength(2);
    expect(await questionResults(db, secondClassId, SEED_MATERIAL_ID)).toHaveLength(0);
    // 查词记录同样持久化且按班级隔离。
    expect(await wordLookups(db, SEED_CLASS_ID, SEED_MATERIAL_ID)).toHaveLength(1);
    expect(await wordLookups(db, secondClassId, SEED_MATERIAL_ID)).toHaveLength(1);
  });
});
