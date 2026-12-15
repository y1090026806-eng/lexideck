import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Material } from '../../../core/schema';
import { AiImportPanel } from '../AiImportPanel';
import { MAX_JSON_FILE_BYTES, formatFileMeta, formatFileSize, validateJsonFile } from '../JsonFileDropzone';
import { disposeAdapters, renderWorkbench, resetStore } from './harness';

type ParsedSpy = ReturnType<typeof vi.fn<(material: Material, warnings: string[]) => void>>;

function buildExamJson(): string {
  const questions = [1, 2, 3, 4, 5, 6, 7].map((number) => ({
    number,
    stem: `Question ${number}?`,
    options: [{ label: 'A', text: 'Option A' }, { label: 'B', text: 'Option B' }],
    answer: 'A',
    analysis: { whyCorrect: 'Because A.', distractors: [] },
  }));
  return JSON.stringify({
    title: '七题阅读小测',
    sourceType: 'exam',
    blocks: [
      {
        id: 'blk-reading',
        type: 'reading_mcq',
        title: '阅读理解',
        paragraphs: [{ id: 'p1', en: 'A small habit can change a day.', anchors: [] }],
        questions,
      },
    ],
  });
}

const EXAM_JSON = buildExamJson();
const FENCED_JSON = `以下是整理好的 JSON：\n\n\`\`\`json\n${EXAM_JSON}\n\`\`\`\n\n请核对后使用。`;
const TXT_JSON = '```json\n{"title":"文本素材","blocks":[{"id":"b","type":"pure_reading","title":"纯阅读","paragraphs":[{"id":"p1","en":"A small habit can change a day.","anchors":[]}]}]}\n```';

function jsonFile(name: string, content: string, type = 'application/json'): File {
  return new File([content], name, { type });
}

function withText(file: File, text: (() => Promise<string>) | undefined): File {
  Object.defineProperty(file, 'text', { configurable: true, value: text });
  return file;
}

function withSize(file: File, size: number): File {
  Object.defineProperty(file, 'size', { configurable: true, value: size });
  return file;
}

function renderPanel(): ParsedSpy {
  const onParsed = vi.fn<(material: Material, warnings: string[]) => void>();
  render(<AiImportPanel onParsed={onParsed} />);
  return onParsed;
}

function parsedCall(spy: ParsedSpy): [Material, string[]] {
  const call = spy.mock.calls[0];
  if (call === undefined) throw new Error('onParsed 未被调用');
  return call;
}

async function waitForParsed(spy: ParsedSpy): Promise<[Material, string[]]> {
  await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
  return parsedCall(spy);
}

async function chooseFile(file: File): Promise<void> {
  await act(async () => {
    fireEvent.change(screen.getByTestId('json-file-input'), { target: { files: [file] } });
  });
}

async function dropFiles(files: File[] | null): Promise<void> {
  const zone = screen.getByTestId('json-dropzone');
  await act(async () => {
    if (files === null) fireEvent.drop(zone);
    else fireEvent.drop(zone, { dataTransfer: { files } });
  });
}

const rawInput = (): HTMLTextAreaElement => screen.getByTestId('ai-raw-input') as HTMLTextAreaElement;
const dropzone = (): HTMLElement => screen.getByTestId('json-dropzone');

afterEach(async () => {
  cleanup();
  resetStore('ai');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await disposeAdapters();
});

describe('AI 导入：本地 .json/.txt 文件选择与拖拽', () => {
  it('合法 .json（markdown 围栏 + 数字题号）：回填文本、展示文件信息并自动解析', async () => {
    const onParsed = renderPanel();
    await chooseFile(jsonFile('七题小测.json', FENCED_JSON));

    const [material, warnings] = await waitForParsed(onParsed);
    expect(material.title).toBe('七题阅读小测');
    const block = material.blocks[0];
    expect(block?.type).toBe('reading_mcq');
    if (block?.type === 'reading_mcq') {
      expect(block.questions.map((q) => q.number)).toEqual(['1', '2', '3', '4', '5', '6', '7']);
      expect(block.questions.map((q) => q.id)).toEqual(['1', '2', '3', '4', '5', '6', '7']);
    }
    expect(warnings).toEqual([]);
    expect(screen.queryByTestId('parse-error')).toBeNull();
    const meta = screen.getByTestId('json-file-meta');
    expect(meta.textContent).toContain('七题小测.json');
    expect(meta.textContent).toMatch(/\d+(\.\d+)? (B|KB|MB)/);
    expect(rawInput().value).toBe(FENCED_JSON);
    expect(dropzone().getAttribute('data-parsing')).toBe('false');
    expect(screen.queryByTestId('json-file-parsing')).toBeNull();
  });

  it('合法 .txt（大写扩展名、text/plain）：走同一解析管道并进入快校台', async () => {
    const onParsed = renderPanel();
    await chooseFile(jsonFile('材料.TXT', TXT_JSON, 'text/plain'));

    const [material] = await waitForParsed(onParsed);
    expect(material.title).toBe('文本素材');
    expect(screen.getByTestId('json-file-meta').textContent).toContain('材料.TXT');
    expect(screen.queryByTestId('json-file-error')).toBeNull();
    expect(screen.queryByTestId('parse-error')).toBeNull();
  });

  it('文件级校验：非法扩展名与超过 5 MB 均不读取不解析；恰好 5 MB 放行', async () => {
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(2458)).toBe('2.4 KB');
    expect(formatFileMeta({ name: '材料.json', size: 2458 })).toBe('材料.json · 2.4 KB');
    expect(validateJsonFile({ name: 'a.bin', size: 10, type: 'application/json; charset=utf-8' })).toBeNull();
    const onParsed = renderPanel();
    const csvSpy = vi.fn(() => Promise.resolve('should not read'));
    await chooseFile(withText(jsonFile('成绩表.csv', 'title,score\nfoo,1', 'text/csv'), csvSpy));

    let error = screen.getByTestId('json-file-error');
    expect(error.textContent).toContain('仅支持 .json 或 .txt 文件');
    expect(error.textContent).toContain('成绩表.csv');
    expect(error.getAttribute('role')).toBe('alert');
    expect(csvSpy).not.toHaveBeenCalled();
    expect(onParsed).not.toHaveBeenCalled();
    expect(screen.queryByTestId('json-file-meta')).toBeNull();
    expect(rawInput().value).toBe('');

    const textSpy = vi.fn(() => Promise.resolve('{}'));
    const big = withSize(withText(jsonFile('超大材料.json', '{}'), textSpy), MAX_JSON_FILE_BYTES + 1);
    await chooseFile(big);
    error = screen.getByTestId('json-file-error');
    expect(error.textContent).toContain('文件过大');
    expect(error.textContent).toContain('5 MB');
    expect(textSpy).not.toHaveBeenCalled();
    expect(onParsed).not.toHaveBeenCalled();
    expect(screen.queryByTestId('json-file-meta')).toBeNull();

    const boundary = withSize(withText(jsonFile('边界文件.json', EXAM_JSON), undefined), MAX_JSON_FILE_BYTES);
    await chooseFile(boundary);
    await waitForParsed(onParsed);
    expect(screen.queryByTestId('json-file-error')).toBeNull();
    const meta = screen.getByTestId('json-file-meta');
    expect(meta.textContent).toContain('边界文件.json');
    expect(meta.textContent).toContain('5.0 MB');
  });

  it('拖拽：高亮 data-dragging，drop 取首个合法文件；非法/空拖拽给出错误', async () => {
    const onParsed = renderPanel();
    const zone = dropzone();

    fireEvent.dragOver(zone);
    expect(zone.getAttribute('data-dragging')).toBe('true');
    fireEvent.dragLeave(zone);
    expect(zone.getAttribute('data-dragging')).toBe('false');

    await dropFiles([jsonFile('笔记.csv', 'a,b', 'text/csv')]);
    expect(screen.getByTestId('json-file-error').textContent).toContain('仅支持 .json 或 .txt 文件');
    await dropFiles([]);
    expect(screen.getByTestId('json-file-error').textContent).toContain('未检测到文件');
    await dropFiles(null);
    expect(screen.getByTestId('json-file-error').textContent).toContain('未检测到文件');
    expect(onParsed).not.toHaveBeenCalled();

    const csv = jsonFile('名单.csv', 'a,b', 'text/csv');
    fireEvent.dragOver(zone);
    expect(zone.getAttribute('data-dragging')).toBe('true');
    await dropFiles([csv, jsonFile('拖入.json', EXAM_JSON)]);
    expect(zone.getAttribute('data-dragging')).toBe('false');
    expect((await waitForParsed(onParsed))[0].title).toBe('七题阅读小测');
    expect(screen.getByTestId('json-file-meta').textContent).toContain('拖入.json');
  });

  it('解析失败：复用 parse-error 并保留全文，可修正后手动重试且错误不重复', async () => {
    const onParsed = renderPanel();
    const broken = '{ "title": "损坏材料", "blocks": [ }';
    await chooseFile(jsonFile('损坏材料.json', broken));

    await waitFor(() => expect(screen.getByTestId('parse-error')).toBeTruthy());
    expect(screen.getByTestId('parse-error').textContent).toContain('JSON 语法错误');
    expect(screen.queryByTestId('json-file-error')).toBeNull();
    expect(screen.getByTestId('json-file-meta').textContent).toContain('损坏材料.json');
    expect(rawInput().value).toBe(broken);
    expect(dropzone().getAttribute('data-parsing')).toBe('false');

    fireEvent.click(screen.getByTestId('parse-ai-material'));
    expect(screen.getAllByTestId('parse-error')).toHaveLength(1);
    expect(onParsed).not.toHaveBeenCalled();

    fireEvent.change(rawInput(), { target: { value: EXAM_JSON } });
    expect(screen.queryByTestId('parse-error')).toBeNull();
    fireEvent.click(screen.getByTestId('parse-ai-material'));
    expect(onParsed).toHaveBeenCalledTimes(1);
    expect(parsedCall(onParsed)[0].title).toBe('七题阅读小测');
    expect(screen.queryByTestId('parse-error')).toBeNull();
  });

  it('读取失败展示文件级错误；File.text 缺失时回退 arrayBuffer 解码并正常解析', async () => {
    const onParsed = renderPanel();
    await chooseFile(withText(jsonFile('损坏读取.json', '{}'), () => Promise.reject(new Error('disk error'))));

    await waitFor(() => expect(screen.getByTestId('json-file-error')).toBeTruthy());
    expect(screen.getByTestId('json-file-error').textContent).toBe('读取文件失败，请确认文件未损坏后重试。');
    expect(onParsed).not.toHaveBeenCalled();
    expect(screen.queryByTestId('json-file-meta')).toBeNull();
    expect(screen.queryByTestId('parse-error')).toBeNull();
    expect(dropzone().getAttribute('data-parsing')).toBe('false');

    await chooseFile(withText(jsonFile('回退读取.json', EXAM_JSON), undefined));
    expect((await waitForParsed(onParsed))[0].title).toBe('七题阅读小测');
    expect(screen.queryByTestId('json-file-error')).toBeNull();
    expect(screen.getByTestId('json-file-meta').textContent).toContain('回退读取.json');
  });

  it('读取/解析期间：data-parsing 高亮、输入与解析按钮禁用、显示本机处理提示', async () => {
    const onParsed = renderPanel();
    let release: (text: string) => void = () => {};
    const slow = withText(
      jsonFile('慢速材料.json', '{}'),
      () => new Promise<string>((resolve) => { release = resolve; }),
    );

    await chooseFile(slow);
    expect(dropzone().getAttribute('data-parsing')).toBe('true');
    expect(dropzone().getAttribute('aria-busy')).toBe('true');
    expect((screen.getByTestId('json-file-input') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByTestId('parse-ai-material') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('json-file-parsing').textContent).toContain('正在本机读取并解析文件');
    expect(screen.queryByTestId('parse-hint')).toBeNull();
    expect(onParsed).not.toHaveBeenCalled();

    await act(async () => { release(EXAM_JSON); });
    await waitForParsed(onParsed);
    expect(dropzone().getAttribute('data-parsing')).toBe('false');
    expect((screen.getByTestId('json-file-input') as HTMLInputElement).disabled).toBe(false);
    expect(screen.queryByTestId('json-file-parsing')).toBeNull();
  });

  it('IngestWorkbench 集成：合法文件自动进入 1 分钟快校台，且不直接写入资料库', async () => {
    const { storedMaterials } = renderWorkbench();
    await chooseFile(jsonFile('材料.json', FENCED_JSON));

    await waitFor(() => expect(screen.getByTestId('quick-edit')).toBeTruthy());
    expect(screen.getByTestId('quick-origin').textContent).toContain('AI 解析草稿');
    expect(screen.queryByTestId('parse-error')).toBeNull();
    await expect(storedMaterials()).resolves.toEqual([]);
  });

  it('手动粘贴回归：解析、字段错误、展开收起均照旧，且不受文件导入影响', () => {
    const onParsed = renderPanel();
    expect((screen.getByTestId('parse-ai-material') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('parse-hint').textContent).toContain('请先粘贴 AI 返回的 JSON 内容');

    fireEvent.change(rawInput(), { target: { value: EXAM_JSON } });
    fireEvent.click(screen.getByTestId('parse-ai-material'));
    expect(onParsed).toHaveBeenCalledTimes(1);
    expect(parsedCall(onParsed)[0].title).toBe('七题阅读小测');

    fireEvent.change(rawInput(), { target: { value: '{"title":"缺少 blocks"}' } });
    fireEvent.click(screen.getByTestId('parse-ai-material'));
    expect(screen.getByTestId('parse-error-summary').textContent).toBe('校验失败：共 1 处字段不符合格式');
    expect(screen.getAllByTestId(/^parse-error-item-\d+$/)).toHaveLength(1);
    expect(screen.getByTestId('parse-error-item-0').textContent).toContain('blocks');

    const raw = JSON.stringify({
      title: '多错误材料', sourceType: 'exam',
      blocks: [{ id: 'b', type: 'reading_mcq', title: '阅读',
        paragraphs: [{ id: 'p1', en: 'A small habit can change a day.' }],
        questions: [{ id: 'q0' }, { id: 'q1' }, { id: 'q2' }] }],
    });
    fireEvent.change(rawInput(), { target: { value: raw } });
    fireEvent.click(screen.getByTestId('parse-ai-material'));
    expect(screen.getAllByTestId(/^parse-error-item-\d+$/)).toHaveLength(10);
    expect(screen.getByTestId('parse-error-toggle').textContent).toContain('展开全部 15 条错误');
    fireEvent.click(screen.getByTestId('parse-error-toggle'));
    expect(screen.getAllByTestId(/^parse-error-item-\d+$/)).toHaveLength(15);
    fireEvent.click(screen.getByTestId('parse-error-toggle'));
    expect(screen.getAllByTestId(/^parse-error-item-\d+$/)).toHaveLength(10);
    expect(onParsed).toHaveBeenCalledTimes(1);
  });
});
