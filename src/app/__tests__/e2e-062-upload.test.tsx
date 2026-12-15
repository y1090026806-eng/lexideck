/**
 * E2E 06.2-C：导入台 AI 标签的 JSON 文件上传。
 *
 * 真实 App + 真实 Dexie：选择带围栏与尾逗号、题号为数字的 `.json` 文件后自动
 * 回填并解析进 `quick-edit`；改标题保存进讲评台并落库。非法 `.csv` 给出中文
 * 错误提示、不解析、不崩溃；拖拽 `.json` 同样进入快校台。
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import type { DexieStorageAdapter } from '../../core/storage/dexie-adapter';
import {
  createE2EAdapter,
  paragraphOf,
  renderE2EApp,
  resetE2EState,
  teardownE2E,
  waitForLibrary,
  waitForTeach,
} from './e2e-harness';
import {
  DESTINATION_MEANING,
  DESTINATION_QUOTE,
  UPLOAD_JSON,
  UPLOAD_MATERIAL_ID,
  chooseFile,
  dropFile,
  jsonFile,
} from './e2e-062-harness';

const FIND_OPTS = { timeout: 3000 } as const;
const RAW_TITLE = 'AI 精讲：春游目的地';
const NEW_TITLE = 'AI 精讲：春游目的地（已核对）';
const VALID_FILE_NAME = 'spring-trip.json';

let adapter: DexieStorageAdapter | null = null;

async function openAiIngest(): Promise<DexieStorageAdapter> {
  const db = createE2EAdapter();
  adapter = db;
  resetE2EState('/#/library');
  renderE2EApp(db);
  await waitForLibrary();
  fireEvent.click(screen.getByTestId('open-ai-ingest'));
  await screen.findByTestId('ingest-page', undefined, FIND_OPTS);
  return db;
}

beforeEach(() => {
  resetE2EState('/#/library');
});

afterEach(async () => {
  await teardownE2E(adapter);
  adapter = null;
});

describe('E2E 06.2-C JSON 文件上传', () => {
  it('选择合法 .json：自动回填解析进 quick-edit，改标题保存进讲评台并正确落库', async () => {
    const db = await openAiIngest();
    expect(window.location.hash).toBe('#/ingest');
    expect(screen.getByTestId('ingest-tab-ai')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('ingest-panel-ai')).toBeInTheDocument();

    await chooseFile(jsonFile(VALID_FILE_NAME, UPLOAD_JSON));

    // 解析成功后自动进入 1 分钟快校台，快校台顶部持续展示上传文件元信息。
    const quickEdit = await screen.findByTestId('quick-edit', undefined, FIND_OPTS);
    expect(quickEdit).toBeInTheDocument();
    expect(await screen.findByTestId('json-file-meta', undefined, FIND_OPTS)).toHaveTextContent(
      VALID_FILE_NAME,
    );
    expect(screen.getByTestId('quick-origin')).toHaveTextContent('AI 解析草稿');
    expect(screen.getByTestId('material-title-input')).toHaveValue(RAW_TITLE);
    expect(screen.queryByTestId('parse-error')).toBeNull();
    expect(screen.queryByTestId('save-error')).toBeNull();
    expect(screen.getByTestId('warnings-empty')).toBeInTheDocument();

    // 改标题后保存并进入讲评台。
    fireEvent.change(screen.getByTestId('material-title-input'), {
      target: { value: NEW_TITLE },
    });
    fireEvent.click(screen.getByTestId('save-and-teach'));
    await waitForTeach(UPLOAD_MATERIAL_ID);

    expect(window.location.hash).toBe(`#/teach/${UPLOAD_MATERIAL_ID}`);
    expect(screen.getByTestId('teach-page')).toHaveAttribute('data-material-id', UPLOAD_MATERIAL_ID);
    expect(screen.getByTestId('material-title')).toHaveTextContent(NEW_TITLE);
    expect(screen.getByTestId('reading-passage')).toHaveTextContent(DESTINATION_QUOTE);
    expect(paragraphOf('up-1')).toHaveTextContent(DESTINATION_QUOTE);
    expect(screen.getByTestId('reading-question-1')).toBeInTheDocument();
    expect(screen.getByTestId('stem-1')).toHaveTextContent('Where does the spring trip go?');

    // Dexie 校验：标题、题型块、段落、数字题号归一化后的题目与词表。
    const saved = await db.getMaterial(UPLOAD_MATERIAL_ID);
    expect(saved).toBeDefined();
    if (saved === undefined) {
      throw new Error('uploaded material missing from Dexie');
    }
    expect(saved.title).toBe(NEW_TITLE);
    expect(saved.schemaVersion).toBeGreaterThanOrEqual(1);
    expect(saved.contextVocab).toHaveLength(1);
    expect(saved.contextVocab[0]).toMatchObject({
      word: 'destination',
      lemma: 'destination',
      contextMeaning: DESTINATION_MEANING,
    });
    expect(saved.blocks).toHaveLength(1);
    const block = saved.blocks[0];
    if (block === undefined) {
      throw new Error('uploaded block missing');
    }
    expect(block.id).toBe('upload-reading');
    expect(block.type).toBe('reading_mcq');
    if (block.type !== 'reading_mcq') {
      throw new Error('uploaded block should be reading_mcq');
    }
    expect(block.paragraphs[0]).toMatchObject({ id: 'up-1', en: DESTINATION_QUOTE });
    expect(block.questions).toHaveLength(1);
    expect(block.questions[0]).toMatchObject({ id: '1', number: '1', answer: 'A' });

    // 回资料库能看到新资料卡片。
    fireEvent.click(screen.getByTestId('teach-back'));
    await waitForLibrary();
    expect(screen.getByTestId(`material-card-${UPLOAD_MATERIAL_ID}`)).toBeInTheDocument();
  });

  it('非法 .csv：中文错误提示、不解析、不崩溃、不污染输入与数据库', async () => {
    const db = await openAiIngest();
    const before = screen.queryByTestId('ai-raw-input');
    expect(before).not.toBeNull();

    await chooseFile(jsonFile('notes.csv', 'word,meaning\ndestination,目的地\n', 'text/csv'));

    const error = await screen.findByTestId('json-file-error', undefined, FIND_OPTS);
    expect(error).toHaveAttribute('role', 'alert');
    expect(error).toHaveTextContent('仅支持 .json 或 .txt 文件（当前：notes.csv）。');

    // 未进入解析：无快校台、无解析错误、首屏与输入框保持原样。
    expect(screen.queryByTestId('quick-edit')).toBeNull();
    expect(screen.queryByTestId('parse-error')).toBeNull();
    expect(screen.queryByTestId('json-file-meta')).toBeNull();
    expect(screen.getByTestId('ingest-panel-ai')).toBeInTheDocument();
    expect(screen.getByTestId('ai-raw-input')).toHaveValue('');
    expect(screen.queryByTestId('json-file-parsing')).toBeNull();

    // 未落库、App 仍可继续操作：重新选择合法 JSON 仍能解析。
    expect(await db.getMaterial(UPLOAD_MATERIAL_ID)).toBeUndefined();
    await chooseFile(jsonFile(VALID_FILE_NAME, UPLOAD_JSON));
    expect(await screen.findByTestId('quick-edit', undefined, FIND_OPTS)).toBeInTheDocument();
    expect(screen.queryByTestId('json-file-error')).toBeNull();
  });

  it('拖拽合法 .json 同样自动回填进 quick-edit，取消返回资料库且不落库', async () => {
    const db = await openAiIngest();

    await dropFile(jsonFile('dropped.json', UPLOAD_JSON));

    expect(await screen.findByTestId('quick-edit', undefined, FIND_OPTS)).toBeInTheDocument();
    expect(screen.getByTestId('material-title-input')).toHaveValue(RAW_TITLE);
    expect(screen.queryByTestId('parse-error')).toBeNull();

    fireEvent.click(screen.getByTestId('quick-cancel'));
    await waitForLibrary();
    expect(screen.queryByTestId('quick-edit')).toBeNull();
    expect(screen.queryByTestId(`material-card-${UPLOAD_MATERIAL_ID}`)).toBeNull();
    expect(await db.getMaterial(UPLOAD_MATERIAL_ID)).toBeUndefined();
    expect(screen.queryByTestId('save-error')).toBeNull();
  });
});
