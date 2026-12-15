/**
 * E2E 06.2-B2：备课态「短语与结构」新增 keyExpression / structureNode，
 * 保存进 Dexie，并在讲评台 `BlockExtrasBar` 回显（备课态与上课态）。
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import type { Material } from '../../core/schema';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import { resetE2EState, teardownE2E } from './e2e-harness';
import {
  DESTINATION_MATERIAL_ID,
  expandExtras,
  openDestinationPrep,
  openPrepTab,
} from './e2e-062-harness';

const FIND_OPTS = { timeout: 3000 } as const;
const EXPR_EN = 'become a popular destination';
const EXPR_ZH = '成为热门目的地';
const EXPR_USAGE = 'become a popular destination for visitors';
const NODE_LABEL = '引出话题';
const NODE_SUMMARY = '介绍春游目的地';
const NODE_QUOTE = 'popular destination';

let adapter: DexieStorageAdapter | null = null;

async function loadMaterial(db: DexieStorageAdapter): Promise<Material> {
  const saved = await db.getMaterial(DESTINATION_MATERIAL_ID);
  expect(saved).toBeDefined();
  if (saved === undefined) {
    throw new Error('destination material missing from Dexie');
  }
  return saved;
}

beforeEach(() => {
  resetE2EState('/#/library');
});

afterEach(async () => {
  await teardownE2E(adapter);
  adapter = null;
});

describe('E2E 06.2-B2 短语与结构编辑保存回显', () => {
  it('新增 keyExpression 与 structureNode，落库并在 BlockExtrasBar 显示', async () => {
    const db = await openDestinationPrep();
    adapter = db;

    // 初始无附加数据：讲评台不渲染 extras 栏。
    expect(screen.queryByTestId('block-extras')).toBeNull();

    const panel = openPrepTab('expressions');
    const editor = within(panel).getByTestId('block-extras-editor');
    expect(within(editor).getByTestId('key-expressions-empty')).toBeInTheDocument();
    expect(within(editor).getByTestId('structure-nodes-empty')).toBeInTheDocument();

    // 新增一条重难点表达并填全三列。
    fireEvent.click(within(editor).getByTestId('add-key-expression'));
    fireEvent.change(within(editor).getByTestId('key-expression-en-0'), {
      target: { value: EXPR_EN },
    });
    fireEvent.change(within(editor).getByTestId('key-expression-zh-0'), {
      target: { value: EXPR_ZH },
    });
    fireEvent.change(within(editor).getByTestId('key-expression-usage-0'), {
      target: { value: EXPR_USAGE },
    });

    // 新增一条语篇结构节点并填全三列。
    fireEvent.click(within(editor).getByTestId('add-structure-node'));
    fireEvent.change(within(editor).getByTestId('structure-node-label-0'), {
      target: { value: NODE_LABEL },
    });
    fireEvent.change(within(editor).getByTestId('structure-node-summary-0'), {
      target: { value: NODE_SUMMARY },
    });
    fireEvent.change(within(editor).getByTestId('structure-node-quote-0'), {
      target: { value: NODE_QUOTE },
    });

    // 保存：走真实 saveBlockEdit → MaterialSchema 校验 → Dexie。
    fireEvent.click(within(editor).getByTestId('save-block-extras'));
    const feedback = await screen.findByTestId(
      'block-extras-save-feedback',
      undefined,
      FIND_OPTS,
    );
    expect(feedback).toHaveTextContent('已保存修改');
    expect(screen.queryByTestId('block-extras-save-error')).toBeNull();

    const saved = await loadMaterial(db);
    const block = saved.blocks[0];
    if (block === undefined) {
      throw new Error('destination block missing after save');
    }
    expect(block.keyExpressions).toEqual([{ en: EXPR_EN, zh: EXPR_ZH, usage: EXPR_USAGE }]);
    expect(block.structureNodes).toEqual([
      { label: NODE_LABEL, summary: NODE_SUMMARY, quote: NODE_QUOTE },
    ]);

    // 备课态讲评台：extras 栏出现，计数与展开内容正确。
    expandExtras();
    const bar = screen.getByTestId('block-extras');
    expect(within(bar).getByTestId('extras-toggle-structure')).toHaveTextContent('语篇结构（1）');
    expect(within(bar).getByTestId('extras-toggle-expressions')).toHaveTextContent(
      '重难点表达（1）',
    );
    const structure = within(bar).getByTestId('structure-nodes');
    expect(structure).toHaveTextContent(NODE_LABEL);
    expect(structure).toHaveTextContent(NODE_SUMMARY);
    expect(structure).toHaveTextContent(NODE_QUOTE);
    const expressions = within(bar).getByTestId('key-expressions');
    expect(expressions).toHaveTextContent(EXPR_EN);
    expect(expressions).toHaveTextContent(EXPR_ZH);
    expect(expressions).toHaveTextContent(EXPR_USAGE);

    // 回到上课态：同一份资料仍带出刚保存的短语与结构。
    fireEvent.click(screen.getByTestId('stage-mode-toggle'));
    expect(screen.getByTestId('teach-page')).toHaveAttribute('data-stage-mode', 'teach');
    expandExtras();
    const teachBar = screen.getByTestId('block-extras');
    expect(within(teachBar).getByTestId('extras-toggle-expressions')).toHaveTextContent(
      '重难点表达（1）',
    );
    expect(within(teachBar).getByTestId('key-expressions')).toHaveTextContent(EXPR_EN);
    expect(within(teachBar).getByTestId('structure-nodes')).toHaveTextContent(NODE_QUOTE);
  });
});
