/**
 * Word engine inside the teaching stage: the single provider, context
 * vocabulary lookup, real WORD_LOOKUP persistence via IStorageAdapter, and
 * remount isolation when the class or material changes.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useAppStore } from '../../app/useAppStore';
import { registerCoreBlocks } from '../../blocks';
import type { MemoryEvent } from '../../core/storage/adapter';
import {
  BLOCK_A1,
  CLASS_A,
  CLASS_B,
  MATERIAL_A,
  MATERIAL_B,
  disposeAdapters,
  renderStage,
  resetTeachState,
} from '../teach/__tests__/teach-fixtures';

type WordLookupEvent = Extract<MemoryEvent, { type: 'WORD_LOOKUP' }>;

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

function paragraphOf(paragraphId: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(
    `[data-spotlight-paragraph="${paragraphId}"]`,
  );
  if (found === null) {
    throw new Error(`missing spotlight paragraph ${paragraphId}`);
  }
  return found;
}

function wordToken(container: HTMLElement, word: string): HTMLElement {
  const found = within(container)
    .getAllByTestId('word-token')
    .find((node) => node.getAttribute('data-word') === word);
  if (found === undefined) {
    throw new Error(`missing word token "${word}"`);
  }
  return found;
}

function capsulePhase(): string | null {
  return screen.getByTestId('stepper-capsule').getAttribute('data-phase');
}

async function lookupsOf(
  adapter: Awaited<ReturnType<typeof renderStage>>,
  classId: string,
  materialId: string,
): Promise<WordLookupEvent[]> {
  const events = await adapter.queryMemoryEvents({
    classId,
    materialId,
    type: 'WORD_LOOKUP',
  });
  return events.filter((event): event is WordLookupEvent => event.type === 'WORD_LOOKUP');
}

describe('讲评台点词查义', () => {
  it('点语境词弹出唯一查词浮层，展示本文语境义，并真实写入 WORD_LOOKUP', async () => {
    const adapter = await renderStage();

    fireEvent.click(wordToken(paragraphOf('b-a1-p1'), 'confident'));

    const popover = screen.getByTestId('word-engine-popover');
    expect(within(popover).getByTestId('popover-word')).toHaveTextContent('confident');
    expect(within(popover).getByTestId('context-meaning')).toHaveTextContent('自信的');
    expect(screen.getAllByTestId('word-engine-popover')).toHaveLength(1);
    // Clicking a word token never moves the presenter spotlight.
    expect(capsulePhase()).toBe('idle');

    await waitFor(async () => {
      const events = await lookupsOf(adapter, CLASS_A.id, MATERIAL_A);
      expect(events).toHaveLength(1);
    });
    const [event] = await lookupsOf(adapter, CLASS_A.id, MATERIAL_A);
    expect(event).toMatchObject({
      type: 'WORD_LOOKUP',
      classId: CLASS_A.id,
      materialId: MATERIAL_A,
      blockId: BLOCK_A1,
      word: 'confident',
      lemma: 'confident',
      contextMeaning: '自信的',
    });
    expect(event?.sentence).toContain('Students feel confident when they practise every day.');

    fireEvent.click(screen.getByTestId('popover-close'));
    expect(screen.queryByTestId('word-engine-popover')).not.toBeInTheDocument();
  });

  it('切换资料后浮层关闭；听新材料无本文语境时不回退旧词，查词写入新材料', async () => {
    const adapter = await renderStage();

    fireEvent.click(wordToken(paragraphOf('b-a1-p1'), 'confident'));
    expect(screen.getByTestId('word-engine-popover')).toBeInTheDocument();
    await waitFor(async () => {
      expect(await lookupsOf(adapter, CLASS_A.id, MATERIAL_A)).toHaveLength(1);
    });

    act(() => {
      useAppStore.getState().openMaterial(MATERIAL_B);
    });
    await waitFor(() =>
      expect(screen.getByTestId('teach-page')).toHaveAttribute('data-material-id', MATERIAL_B),
    );
    expect(screen.queryByTestId('word-engine-popover')).not.toBeInTheDocument();

    fireEvent.click(wordToken(paragraphOf('b-b1-p1'), 'confident'));
    const popover = screen.getByTestId('word-engine-popover');
    expect(within(popover).getByTestId('popover-word')).toHaveTextContent('confident');
    expect(within(popover).queryByTestId('context-meaning')).not.toBeInTheDocument();

    await waitFor(async () => {
      const events = await lookupsOf(adapter, CLASS_A.id, MATERIAL_B);
      expect(events).toHaveLength(1);
    });
    const [event] = await lookupsOf(adapter, CLASS_A.id, MATERIAL_B);
    expect(event).toMatchObject({
      classId: CLASS_A.id,
      materialId: MATERIAL_B,
      blockId: 'b-b1',
      word: 'confident',
    });
    expect(event?.contextMeaning).toBeUndefined();
  });

  it('切换班级后重挂载 Provider：旧浮层关闭，查词按新班级落库；无班级时不弹层也不记事件', async () => {
    const adapter = await renderStage();

    fireEvent.click(wordToken(paragraphOf('b-a1-p1'), 'confident'));
    expect(screen.getByTestId('word-engine-popover')).toBeInTheDocument();
    await waitFor(async () => {
      expect(await lookupsOf(adapter, CLASS_A.id, MATERIAL_A)).toHaveLength(1);
    });

    fireEvent.change(screen.getByTestId('class-select'), {
      target: { value: CLASS_B.id },
    });
    await waitFor(() =>
      expect(screen.getByTestId('teach-page')).toHaveAttribute('data-class-id', CLASS_B.id),
    );
    expect(screen.queryByTestId('word-engine-popover')).not.toBeInTheDocument();

    fireEvent.click(wordToken(paragraphOf('b-a1-p1'), 'confident'));
    expect(screen.getByTestId('word-engine-popover')).toBeInTheDocument();
    expect(within(screen.getByTestId('word-engine-popover')).getByTestId('context-meaning'))
      .toHaveTextContent('自信的');
    await waitFor(async () => {
      const events = await lookupsOf(adapter, CLASS_B.id, MATERIAL_A);
      expect(events).toHaveLength(1);
    });
    // The earlier lookup belongs to class A; class B has its own event id.
    const eventsA = await lookupsOf(adapter, CLASS_A.id, MATERIAL_A);
    const eventsB = await lookupsOf(adapter, CLASS_B.id, MATERIAL_A);
    expect(eventsA).toHaveLength(1);
    expect(eventsB).toHaveLength(1);
    expect(eventsB[0]?.id).not.toBe(eventsA[0]?.id);
    expect(eventsB[0]?.classId).toBe(CLASS_B.id);

    act(() => {
      useAppStore.setState({ currentClassId: null });
    });
    await waitFor(() =>
      expect(screen.getByTestId('teach-page')).toHaveAttribute('data-class-id', ''),
    );
    expect(screen.queryByTestId('word-engine-popover')).not.toBeInTheDocument();

    fireEvent.click(wordToken(paragraphOf('b-a1-p1'), 'confident'));
    expect(screen.queryByTestId('word-engine-popover')).not.toBeInTheDocument();

    const all = (await adapter.queryMemoryEvents({ type: 'WORD_LOOKUP' })).filter(
      (event): event is WordLookupEvent => event.type === 'WORD_LOOKUP',
    );
    expect(all).toHaveLength(2);
  });

  it('点词不开聚光灯，但聚光灯聚焦原文后词仍然可点', async () => {
    const adapter = await renderStage();

    fireEvent.keyDown(window, { key: 'PageDown' });
    fireEvent.click(screen.getByTestId('stepper-locate'));
    expect(capsulePhase()).toBe('evidence');

    // The mark wraps the anchor words; "confident" sits inside the anchor quote.
    fireEvent.click(wordToken(paragraphOf('b-a1-p1'), 'confident'));

    expect(capsulePhase()).toBe('evidence');
    expect(screen.getByTestId('spotlight-anchor-mark')).toHaveTextContent(
      'Students feel confident',
    );
    expect(within(screen.getByTestId('word-engine-popover')).getByTestId('context-meaning'))
      .toHaveTextContent('自信的');
    await waitFor(async () => {
      const events = await lookupsOf(adapter, CLASS_A.id, MATERIAL_A);
      expect(events).toHaveLength(1);
    });
    const [event] = await lookupsOf(adapter, CLASS_A.id, MATERIAL_A);
    expect(event?.sentence).toContain('Students feel confident when they practise every day.');
  });

  it('Escape 同时关闭浮层；焦点在课堂态下不因查词被清空', async () => {
    await renderStage();

    fireEvent.keyDown(window, { key: 'PageDown' });
    expect(capsulePhase()).toBe('question');

    fireEvent.click(wordToken(paragraphOf('b-a1-p1'), 'confident'));
    expect(screen.getByTestId('word-engine-popover')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('word-engine-popover')).not.toBeInTheDocument();
    expect(capsulePhase()).toBe('idle');

    fireEvent.keyDown(window, { key: 'PageDown' });
    expect(capsulePhase()).toBe('question');
    fireEvent.click(wordToken(paragraphOf('b-a1-p1'), 'confident'));
    expect(screen.getByTestId('word-engine-popover')).toBeInTheDocument();
    expect(capsulePhase()).toBe('question');
  });
});
