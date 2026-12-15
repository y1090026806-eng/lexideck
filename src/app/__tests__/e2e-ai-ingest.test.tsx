/**
 * E2E 场景 3：免费 AI 粘贴轨 —— 从资料库入口粘贴带说明文字、代码围栏与尾逗号的
 * AI 输出，真实走 repair → Zod 校验 → 1 分钟快校台改标题 → 落库 → 讲评台。
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { CURRENT_SCHEMA_VERSION } from '../../core/schema';
import { SEED_CLASS_ID, SEED_MATERIAL_ID } from '../../core/storage/seed';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import { useAppStore } from '../useAppStore';
import {
  createE2EAdapter,
  materialCards,
  renderE2EApp,
  resetE2EState,
  teardownE2E,
  waitForLibrary,
} from './e2e-harness';

const AI_TITLE = 'AI 精讲：校园志愿日';
const AI_TITLE_EDITED = 'AI 精讲：校园志愿日（已校对）';
const AI_MATERIAL_ID = 'mat-e2e-ai-001';
const AI_BLOCK_ID = 'e2e-ai-reading';
const AI_ANCHOR_ID = 'e2e-ai-anchor-1';
const AI_QUESTION_ID = 'e2e-ai-q1';
const AI_PASSAGE = 'Last Friday, the students held a volunteer day on the playground.';
const AI_STEM = 'What did the students do last Friday?';

/** Realistic chat-model output: prose, fenced JSON, trailing commas; no warnings expected. */
const AI_RAW = `好的，下面是整理好的 JSON：

\`\`\`json
{
  "id": "${AI_MATERIAL_ID}",
  "title": "${AI_TITLE}",
  "sourceType": "exam",
  "tags": ["志愿日", "阅读理解"],
  "contextVocab": [
    {
      "word": "volunteer",
      "lemma": "volunteer",
      "contextMeaning": "志愿者；志愿做",
      "isFamiliarWordNewMeaning": false,
    },
  ],
  "blocks": [
    {
      "id": "${AI_BLOCK_ID}",
      "type": "reading_mcq",
      "title": "阅读理解 · 校园志愿日",
      "paragraphs": [
        {
          "id": "p1",
          "en": "${AI_PASSAGE}",
          "anchors": [
            {
              "id": "${AI_ANCHOR_ID}",
              "quote": "the students held a volunteer day",
              "questionId": "${AI_QUESTION_ID}",
            },
          ],
        },
      ],
      "questions": [
        {
          "id": "${AI_QUESTION_ID}",
          "number": "1",
          "stem": "${AI_STEM}",
          "options": [
            { "label": "A", "text": "They held a volunteer day." },
            { "label": "B", "text": "They visited a museum." },
            { "label": "C", "text": "They cleaned the library." },
            { "label": "D", "text": "They watched a film." },
          ],
          "answer": "A",
          "evidenceAnchorId": "${AI_ANCHOR_ID}",
          "knowledgeTag": "reading_detail",
          "analysis": {
            "whyCorrect": "The passage says the students held a volunteer day on the playground.",
            "distractors": [],
          },
        },
      ],
    },
  ],
}
\`\`\`

请核对后使用。`;

let adapter: DexieStorageAdapter | null = null;

beforeEach(() => {
  resetE2EState('/#/library');
});

afterEach(async () => {
  const current = adapter;
  adapter = null;
  await teardownE2E(current);
});

describe('E2E 场景 3：AI 粘贴 → 快校 → 落库 → 讲评台', () => {
  it('粘贴带围栏/尾逗号的 AI JSON，解析为可编辑草稿，改标题后保存并进入讲评台', async () => {
    const db = createE2EAdapter();
    adapter = db;
    renderE2EApp(db);
    await waitForLibrary();

    // 1) 从资料库入口进入免费 AI 页签。
    fireEvent.click(screen.getByTestId('open-ai-ingest'));
    await screen.findByTestId('ingest-page', undefined, { timeout: 3000 });
    expect(screen.getByTestId('ingest-tab-ai')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('ingest-panel-ai')).toBeInTheDocument();
    expect(window.location.hash).toBe('#/ingest');

    // 2) 空输入时解析按钮禁用；粘贴真实 AI 输出后可用。
    const parseButton = screen.getByTestId('parse-ai-material');
    expect(parseButton).toBeDisabled();
    fireEvent.change(screen.getByTestId('ai-raw-input'), { target: { value: AI_RAW } });
    expect(parseButton).toBeEnabled();

    // 3) 解析成功进入 1 分钟快校台：无告警、标题与 AI 输出一致、尚未写库。
    fireEvent.click(parseButton);
    await screen.findByTestId('quick-edit', undefined, { timeout: 3000 });
    expect(screen.getByTestId('quick-origin')).toHaveTextContent('AI 解析草稿');
    expect(screen.getByTestId('warnings-empty')).toHaveTextContent('未发现需要额外核对的问题');
    expect(screen.getByTestId('material-title-input')).toHaveValue(AI_TITLE);
    expect(screen.queryByTestId('parse-error')).not.toBeInTheDocument();
    expect(useAppStore.getState().route).toBe('ingest');
    await expect(db.listMaterials()).resolves.toHaveLength(1);

    // 4) 在快校台改标题并“保存并开始讲评”：真实落库后进入讲评台。
    fireEvent.change(screen.getByTestId('material-title-input'), {
      target: { value: AI_TITLE_EDITED },
    });
    fireEvent.click(screen.getByTestId('save-and-teach'));

    const teachPage = await screen.findByTestId('teach-page', undefined, { timeout: 3000 });
    expect(teachPage).toHaveAttribute('data-material-id', AI_MATERIAL_ID);
    expect(teachPage).toHaveAttribute('data-class-id', SEED_CLASS_ID);
    await waitFor(() => expect(window.location.hash).toBe(`#/teach/${AI_MATERIAL_ID}`));
    expect(screen.getByTestId('material-title')).toHaveTextContent(AI_TITLE_EDITED);
    expect(screen.getByTestId('reading-passage')).toHaveTextContent(AI_PASSAGE);
    expect(screen.getByTestId(`reading-question-${AI_QUESTION_ID}`)).toBeInTheDocument();

    // 5) 真实数据库：第二份资料字段、题块、题目、解析与 AI 输出一致（含修复后的合法 JSON）。
    const stored = await db.getMaterial(AI_MATERIAL_ID);
    expect(stored).toMatchObject({
      id: AI_MATERIAL_ID,
      title: AI_TITLE_EDITED,
      sourceType: 'exam',
      tags: ['志愿日', '阅读理解'],
      schemaVersion: CURRENT_SCHEMA_VERSION,
    });
    expect(stored?.blocks).toHaveLength(1);
    const block = stored?.blocks[0];
    expect(block).toMatchObject({
      id: AI_BLOCK_ID,
      type: 'reading_mcq',
      title: '阅读理解 · 校园志愿日',
    });
    if (block?.type === 'reading_mcq') {
      expect(block.paragraphs).toHaveLength(1);
      expect(block.paragraphs[0]).toMatchObject({ id: 'p1', en: AI_PASSAGE });
      expect(block.paragraphs[0]?.anchors).toHaveLength(1);
      expect(block.questions).toHaveLength(1);
      const question = block.questions[0];
      expect(question).toMatchObject({
        id: AI_QUESTION_ID,
        number: '1',
        stem: AI_STEM,
        answer: 'A',
        evidenceAnchorId: AI_ANCHOR_ID,
        knowledgeTag: 'reading_detail',
      });
      expect(question?.options).toHaveLength(4);
      expect(question?.options[0]).toMatchObject({ label: 'A', text: 'They held a volunteer day.' });
      expect(question?.analysis.whyCorrect).toContain('held a volunteer day');
    }
    const materials = await db.listMaterials();
    expect(materials).toHaveLength(2);
    expect(materials.map((material) => material.id).sort()).toEqual(
      [AI_MATERIAL_ID, SEED_MATERIAL_ID].sort(),
    );

    // 6) 返回资料库：新资料以校对后的标题出现在列表，种子资料仍在。
    fireEvent.click(screen.getByTestId('teach-back'));
    await waitForLibrary();
    expect(materialCards()).toHaveLength(2);
    const card = screen.getByTestId(`material-card-${AI_MATERIAL_ID}`);
    expect(card).toHaveTextContent(AI_TITLE_EDITED);
    expect(screen.getByTestId(`material-card-${SEED_MATERIAL_ID}`)).toBeInTheDocument();
    expect(screen.getByTestId('library-count')).toHaveTextContent('共 2 份资料');
  });
});
