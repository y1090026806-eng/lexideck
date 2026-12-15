import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { MemoryEvent, MemoryQueryFilter } from '../../../core/storage/adapter';
import { WordEngineProvider } from '../../../shared/word-engine';
import {
  createWordEngineHarness,
  disposeWordEngineHarnesses,
  waitForEvents,
} from '../../../shared/word-engine/__tests__/harness';
import type { WordEngineHarness } from '../../../shared/word-engine/__tests__/harness';
import { BlockExtrasBar } from '../BlockExtrasBar';
import type { KeyExpressionView, StructureNodeView } from '../BlockExtrasBar';

afterEach(cleanup);
afterEach(async () => {
  await disposeWordEngineHarnesses();
});

const LOOKUP_FILTER: MemoryQueryFilter = {
  classId: 'class-1',
  materialId: 'material-1',
  type: 'WORD_LOOKUP',
};

const QUOTE = 'The teacher will address the problem.';

const STRUCTURE_NODES: readonly StructureNodeView[] = [
  { label: '提出问题', summary: '首段引出课堂问题', quote: QUOTE },
  { label: '分析问题', summary: '第二段说明原因与影响' },
];

const KEY_EXPRESSIONS: readonly KeyExpressionView[] = [
  { en: 'cover the topic', zh: '涵盖主题', usage: 'cover + 名词' },
  { en: 'in the end', zh: '最后' },
];

function renderBar(
  overrides: Partial<{
    structureNodes: readonly StructureNodeView[];
    keyExpressions: readonly KeyExpressionView[];
    blockId: string;
  }> = {},
): void {
  const { structureNodes = STRUCTURE_NODES, keyExpressions = KEY_EXPRESSIONS, blockId = 'block-1' } =
    overrides;
  render(
    <BlockExtrasBar
      structureNodes={structureNodes}
      keyExpressions={keyExpressions}
      blockId={blockId}
    />,
  );
}

function lookupByWord(events: readonly MemoryEvent[], word: string) {
  const match = events.find((event) => event.type === 'WORD_LOOKUP' && event.word === word);
  if (match === undefined || match.type !== 'WORD_LOOKUP') {
    throw new Error(`no WORD_LOOKUP event for ${word}`);
  }
  return match;
}

describe('BlockExtrasBar visibility', () => {
  it('renders nothing when both lists are empty or omitted', () => {
    const empty = render(<BlockExtrasBar />);
    expect(empty.container.firstChild).toBeNull();
    cleanup();

    const bothEmpty = render(
      <BlockExtrasBar structureNodes={[]} keyExpressions={[]} blockId="block-empty" />,
    );
    expect(bothEmpty.container.firstChild).toBeNull();
    expect(screen.queryByTestId('block-extras')).toBeNull();
  });

  it('renders only the structure toggle when key expressions are empty', () => {
    renderBar({ keyExpressions: [] });
    expect(screen.queryByTestId('extras-toggle-structure')).not.toBeNull();
    expect(screen.queryByTestId('extras-toggle-expressions')).toBeNull();
    expect(screen.getByTestId('extras-toggle-structure').textContent).toBe('语篇结构（2）');
  });

  it('renders only the expressions toggle when structure nodes are empty', () => {
    renderBar({ structureNodes: [] });
    expect(screen.queryByTestId('extras-toggle-structure')).toBeNull();
    expect(screen.queryByTestId('extras-toggle-expressions')).not.toBeNull();
    expect(screen.getByTestId('extras-toggle-expressions').textContent).toBe('重难点表达（2）');
  });

  it('starts both toggles collapsed with no content rendered', () => {
    renderBar();
    expect(screen.getByTestId('extras-toggle-structure').getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByTestId('extras-toggle-expressions').getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('structure-nodes')).toBeNull();
    expect(screen.queryByTestId('key-expressions')).toBeNull();
    expect(screen.queryByTestId('clickable-text')).toBeNull();
  });
});

describe('BlockExtrasBar toggling', () => {
  it('expands and collapses the structure list', () => {
    renderBar();
    const toggle = screen.getByTestId('extras-toggle-structure');

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('structure-nodes')).toBeInTheDocument();
    expect(screen.getByText('提出问题')).toBeInTheDocument();
    expect(screen.getByText('首段引出课堂问题')).toBeInTheDocument();
    expect(screen.getByText('分析问题')).toBeInTheDocument();
    // Only the node with a quote renders a ClickableText; the quote stays verbatim.
    const quoteTexts = screen.getAllByTestId('clickable-text');
    expect(quoteTexts).toHaveLength(1);
    expect(quoteTexts[0]?.textContent).toBe(QUOTE);
    expect(screen.getByTestId('structure-nodes').textContent).toContain('首段引出课堂问题');

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('structure-nodes')).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('structure-nodes')).toBeInTheDocument();
  });

  it('expands and collapses the key expressions list', () => {
    renderBar();
    const toggle = screen.getByTestId('extras-toggle-expressions');
    // Structure toggle stays untouched and its content stays hidden.
    const structureToggle = screen.getByTestId('extras-toggle-structure');
    expect(structureToggle.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('key-expressions')).toBeInTheDocument();
    expect(structureToggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('structure-nodes')).toBeNull();

    const enTexts = screen.getAllByTestId('clickable-text').map((node) => node.textContent);
    expect(enTexts).toEqual(['cover the topic', 'in the end']);
    expect(screen.getByText('涵盖主题')).toBeInTheDocument();
    expect(screen.getByText('cover + 名词')).toBeInTheDocument();
    expect(screen.getByText('最后')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('key-expressions')).toBeNull();
    expect(screen.queryByTestId('clickable-text')).toBeNull();
  });
});

describe('BlockExtrasBar word-engine integration', () => {
  function renderInProvider(blockId?: string): WordEngineHarness {
    const harness = createWordEngineHarness('block-extras');
    render(
      <WordEngineProvider
        storage={harness.adapter}
        classId="class-1"
        materialId="material-1"
        blockId="provider-default-block"
      >
        <BlockExtrasBar
          structureNodes={STRUCTURE_NODES}
          keyExpressions={KEY_EXPRESSIONS}
          blockId={blockId}
        />
      </WordEngineProvider>,
    );
    return harness;
  }

  it('routes quote and key-expression English through ClickableText and records lookups', async () => {
    const harness = renderInProvider('block-extras-1');
    fireEvent.click(screen.getByTestId('extras-toggle-structure'));
    fireEvent.click(screen.getByTestId('extras-toggle-expressions'));

    // Word tokens are real buttons inside the rendered ClickableText runs.
    const tokens = screen.getAllByTestId('word-token');
    expect(tokens.length).toBeGreaterThan(0);
    expect(tokens.some((token) => token.textContent === 'teacher')).toBe(true);
    expect(tokens.some((token) => token.textContent === 'cover')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'teacher' }));
    fireEvent.click(screen.getByRole('button', { name: 'cover' }));

    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 2);
    const teacher = lookupByWord(events, 'teacher');
    expect(teacher.lemma).toBe('teacher');
    expect(teacher.sentence).toBe(QUOTE);
    expect(teacher.blockId).toBe('block-extras-1');

    const cover = lookupByWord(events, 'cover');
    expect(cover.lemma).toBe('cover');
    expect(cover.sentence).toBe('cover the topic');
    expect(cover.blockId).toBe('block-extras-1');

    // The shared popover opened for the most recent lookup.
    expect(screen.getByTestId('word-engine-popover')).toBeInTheDocument();
    expect(screen.getByTestId('popover-word').textContent).toBe('cover');
  });

  it('falls back to the provider blockId when the bar has no blockId', async () => {
    const harness = renderInProvider(undefined);
    fireEvent.click(screen.getByTestId('extras-toggle-expressions'));
    fireEvent.click(screen.getByRole('button', { name: 'topic' }));
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 1);
    const topic = lookupByWord(events, 'topic');
    expect(topic.sentence).toBe('cover the topic');
    expect(topic.blockId).toBe('provider-default-block');
  });
});
