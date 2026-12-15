import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import type { SpotlightSnapshot } from '../../../core/registry/step-types';
import { annotationEvent } from '../../../core/storage/__tests__/helpers';
import type { Paragraph } from '../../spotlight/SpotlightParagraph';
import { SpotlightParagraph } from '../../spotlight/SpotlightParagraph';
import { WordEngineProvider } from '../../word-engine';
import { createWordEngineHarness, disposeWordEngineHarnesses, waitForEvents } from '../../word-engine/__tests__/harness';
import { AnnotationProvider, splitAnnotatedSegments, useAnnotations } from '..';

const CLASS_ID = 'class-1';
const MATERIAL_ID = 'material-1';
const BLOCK_ID = 'block-reading';
const A_EN = 'The teacher will address the problem in class.';

const PARAGRAPH: Paragraph = {
  id: 'p-a',
  en: A_EN,
  zh: '老师将在课堂上讲解这个问题。',
  anchors: [],
};

const IDLE: SpotlightSnapshot = {
  activeIndex: -1,
  activeQuestionId: null,
  activeAnchorId: null,
  activeParagraphId: null,
  phase: 'idle',
  totalTargets: 0,
};

afterEach(async () => {
  cleanup();
  window.getSelection()?.removeAllRanges();
  await disposeWordEngineHarnesses();
});

function AnnotationToolbar(): ReactNode {
  const ctx = useAnnotations();
  if (ctx === null) return null;
  return (
    <div data-annotation-ignore="true">
      <button type="button" onClick={() => ctx.setTool('highlight')}>
        tool-highlight
      </button>
      <button type="button" onClick={() => ctx.setColor('red')}>
        color-red
      </button>
    </div>
  );
}

interface ScenarioProps {
  adapter: Parameters<typeof AnnotationProvider>[0]['storage'];
  classId: string | null;
  children?: ReactNode;
}

function Scenario({ adapter, classId, children }: ScenarioProps): ReactNode {
  return (
    <AnnotationProvider storage={adapter} classId={classId} materialId={MATERIAL_ID}>
      <WordEngineProvider
        storage={adapter}
        classId={classId ?? ''}
        materialId={MATERIAL_ID}
        blockId={BLOCK_ID}
      >
        <AnnotationToolbar />
        {children}
      </WordEngineProvider>
    </AnnotationProvider>
  );
}

function paragraphText() {
  return (
    <SpotlightParagraph
      paragraph={PARAGRAPH}
      spotlight={IDLE}
      showTranslation={false}
      blockId={BLOCK_ID}
    />
  );
}

function selectWord(word: string): void {
  const paragraph = screen.getByTestId('spotlight-paragraph');
  const token = within(paragraph).getByRole('button', { name: word });
  const node = token.firstChild;
  if (!(node instanceof Text)) {
    throw new Error(`expected a text node inside the ${word} token`);
  }
  const selection = window.getSelection();
  if (selection === null) throw new Error('window selection unavailable');
  const range = document.createRange();
  range.setStart(node, 0);
  range.setEnd(node, node.length);
  selection.removeAllRanges();
  selection.addRange(range);
  fireEvent.mouseUp(paragraph);
}

describe('splitAnnotatedSegments', () => {
  it('splits at spotlight and annotation boundaries without overlap', () => {
    const text = '0123456789';
    const segments = splitAnnotatedSegments(
      text,
      { start: 2, end: 6 },
      [
        { id: 'a1', startOffset: 4, endOffset: 8, style: 'highlight', color: 'red' },
        { id: 'a2', startOffset: 7, endOffset: 20, style: 'underline', color: 'blue' },
      ],
    );
    expect(segments.map((segment) => [segment.start, segment.end, segment.text])).toEqual([
      [0, 2, '01'],
      [2, 4, '23'],
      [4, 6, '45'],
      [6, 7, '6'],
      [7, 8, '7'],
      [8, 10, '89'],
    ]);
    expect(segments.map((segment) => segment.inSpotlight)).toEqual([
      false,
      true,
      true,
      false,
      false,
      false,
    ]);
    expect(segments.map((segment) => segment.annotations.map((item) => item.id))).toEqual([
      [],
      [],
      ['a1'],
      ['a1'],
      ['a1', 'a2'],
      ['a2'],
    ]);
    expect(segments.map((segment) => segment.text).join('')).toBe(text);
  });

  it('clamps ranges, ignores reversed ranges and returns no segments for empty text', () => {
    const segments = splitAnnotatedSegments(
      'abcde',
      { start: -3, end: 2 },
      [
        { id: 'reversed', startOffset: 4, endOffset: 1, style: 'wavy' },
        { id: 'negative', startOffset: -2, endOffset: 1, style: 'highlight' },
      ],
    );
    expect(segments.map((segment) => [segment.start, segment.end, segment.text])).toEqual([
      [0, 1, 'a'],
      [1, 2, 'b'],
      [2, 5, 'cde'],
    ]);
    expect(segments[0]?.inSpotlight).toBe(true);
    expect(segments[0]?.annotations.map((item) => item.id)).toEqual(['negative']);
    expect(segments[1]?.annotations).toEqual([]);
    expect(splitAnnotatedSegments('', null, [])).toEqual([]);
  });
});

describe('AnnotationProvider + SpotlightParagraph — real Dexie', () => {
  it('creates and deletes a paragraph-anchored ANNOTATION from a drag selection', async () => {
    const harness = createWordEngineHarness('annotation');
    render(
      <Scenario adapter={harness.adapter} classId={CLASS_ID}>
        {paragraphText()}
      </Scenario>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'tool-highlight' }));
    fireEvent.click(screen.getByRole('button', { name: 'color-red' }));
    selectWord('address');

    expect(screen.getByTestId('annotation-confirm').textContent).toContain('address');
    fireEvent.change(screen.getByTestId('annotation-note-input'), {
      target: { value: '重点词' },
    });
    fireEvent.click(screen.getByTestId('annotation-confirm-save'));

    const events = await waitForEvents(
      harness.adapter,
      { classId: CLASS_ID, materialId: MATERIAL_ID, type: 'ANNOTATION' },
      1,
    );
    const event = events[0];
    expect(event).toMatchObject({
      type: 'ANNOTATION',
      classId: CLASS_ID,
      materialId: MATERIAL_ID,
      blockId: BLOCK_ID,
      paragraphId: 'p-a',
      startOffset: A_EN.indexOf('address'),
      endOffset: A_EN.indexOf('address') + 'address'.length,
      style: 'highlight',
      color: 'red',
      note: '重点词',
    });

    await waitFor(() => {
      expect(screen.getByTestId('annotation-mark').getAttribute('data-annotation-start')).toBe(
        String(A_EN.indexOf('address')),
      );
    });
    fireEvent.click(screen.getByTestId('annotation-mark'));
    expect(screen.getByTestId('annotation-note').textContent).toBe('重点词');

    fireEvent.click(screen.getByTestId('annotation-delete'));
    await waitForEvents(
      harness.adapter,
      { classId: CLASS_ID, materialId: MATERIAL_ID, type: 'ANNOTATION' },
      0,
    );
    await waitFor(() => {
      expect(screen.queryByTestId('annotation-mark')).toBeNull();
    });
  });

  it('isolates annotations by class and reloads them when switching back', async () => {
    const harness = createWordEngineHarness('annotation-class');
    const range = {
      blockId: BLOCK_ID,
      paragraphId: 'p-a',
      startOffset: A_EN.indexOf('address'),
      endOffset: A_EN.indexOf('address') + 'address'.length,
    };
    await harness.adapter.appendMemoryEvent(
      annotationEvent('ann-c1', 'class-1', MATERIAL_ID, 1000, { ...range, note: '一班批注' }),
    );
    await harness.adapter.appendMemoryEvent(
      annotationEvent('ann-c2', 'class-2', MATERIAL_ID, 2000, { ...range, note: '二班批注' }),
    );

    const { rerender } = render(
      <Scenario adapter={harness.adapter} classId="class-1">
        {paragraphText()}
      </Scenario>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('annotation-mark')).toBeTruthy();
    });
    fireEvent.click(screen.getByTestId('annotation-mark'));
    expect(screen.getByTestId('annotation-note').textContent).toBe('一班批注');

    rerender(
      <Scenario adapter={harness.adapter} classId="class-2">
        {paragraphText()}
      </Scenario>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('annotation-mark').getAttribute('data-annotation-id')).toBe('ann-c2');
    });
    fireEvent.click(screen.getByTestId('annotation-mark'));
    expect(screen.getByTestId('annotation-note').textContent).toBe('二班批注');

    rerender(
      <Scenario adapter={harness.adapter} classId="class-1">
        {paragraphText()}
      </Scenario>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('annotation-mark').getAttribute('data-annotation-id')).toBe('ann-c1');
    });
    fireEvent.click(screen.getByTestId('annotation-mark'));
    expect(screen.getByTestId('annotation-note').textContent).toBe('一班批注');
  });

  it('keeps ClickableText word lookup working inside an annotation with the full paragraph', async () => {
    const harness = createWordEngineHarness('annotation-lookup');
    await harness.adapter.appendMemoryEvent(
      annotationEvent('ann-lookup', CLASS_ID, MATERIAL_ID, 1000, {
        blockId: BLOCK_ID,
        paragraphId: 'p-a',
        startOffset: A_EN.indexOf('address'),
        endOffset: A_EN.indexOf('address') + 'address'.length,
      }),
    );
    render(
      <Scenario adapter={harness.adapter} classId={CLASS_ID}>
        {paragraphText()}
      </Scenario>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('annotation-mark')).toBeTruthy();
    });

    const mark = screen.getByTestId('annotation-mark');
    fireEvent.click(within(mark).getByRole('button', { name: 'address' }));

    const events = await waitForEvents(
      harness.adapter,
      { classId: CLASS_ID, materialId: MATERIAL_ID, type: 'WORD_LOOKUP' },
      1,
    );
    expect(events[0]).toMatchObject({
      type: 'WORD_LOOKUP',
      word: 'address',
      sentence: A_EN,
      blockId: BLOCK_ID,
    });
  });
});
