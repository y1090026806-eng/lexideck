/**
 * Prep-mode phrase collector: selection → fixed trigger button → save form.
 * Covers enabled=false passthrough, jsdom zero-rect fallback, success/failure/
 * cancel flows, saving lock, UI mouseup retention and outside selection.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PhraseCollector } from '../teach/PhraseCollector';
import type { PhraseSaveInput, PhraseSaveOutcome } from '../teach/PhraseCollector';
import type { PhraseRect } from '../teach/phrase-selection';

const READING_TEXT = 'Students feel confident in class.';

interface FakeSelection {
  rangeCount: number;
  getRangeAt(index: number): Range;
}

const originalGetSelection = window.getSelection.bind(window);

afterEach(() => {
  cleanup();
  Object.defineProperty(window, 'getSelection', {
    configurable: true,
    writable: true,
    value: originalGetSelection,
  });
});

function mockSelection(selection: FakeSelection | null): void {
  Object.defineProperty(window, 'getSelection', {
    configurable: true,
    writable: true,
    value: () => selection,
  });
}

function readingNode(): HTMLElement {
  return screen.getByTestId('reading');
}

function rangeFor(element: HTMLElement, phrase: string, rect?: PhraseRect): Range {
  const node = element.firstChild;
  if (!(node instanceof Text)) throw new Error('reading text node missing');
  const start = node.data.indexOf(phrase);
  if (start < 0) throw new Error(`phrase not found: ${phrase}`);
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, start + phrase.length);
  if (rect !== undefined) {
    Object.defineProperty(range, 'getBoundingClientRect', { configurable: true, value: () => rect });
  }
  return range;
}

function selectPhrase(phrase: string, rect?: PhraseRect): void {
  const range = rangeFor(readingNode(), phrase, rect);
  mockSelection({ rangeCount: 1, getRangeAt: () => range });
}

interface RenderOptions {
  enabled?: boolean;
  onSave?: (input: PhraseSaveInput) => Promise<PhraseSaveOutcome> | PhraseSaveOutcome;
}

function renderCollector(options: RenderOptions = {}): void {
  render(
    <PhraseCollector enabled={options.enabled ?? true} onSave={options.onSave ?? (() => ({ ok: true }))}>
      <p data-testid="reading">{READING_TEXT}</p>
    </PhraseCollector>,
  );
}

function openForm(phrase: string, rect?: PhraseRect): void {
  selectPhrase(phrase, rect);
  fireEvent.mouseUp(readingNode());
  fireEvent.click(screen.getByTestId('phrase-collect-button'));
}

function fillForm(zh: string, usage?: string): void {
  fireEvent.change(screen.getByTestId('phrase-zh-input'), { target: { value: zh } });
  if (usage !== undefined) {
    fireEvent.change(screen.getByTestId('phrase-usage-input'), { target: { value: usage } });
  }
}

describe('PhraseCollector', () => {
  it('enabled=false 时透传 children 且不显示任何采集 UI', () => {
    renderCollector({ enabled: false });
    expect(screen.getByTestId('phrase-collector')).toHaveAttribute('data-enabled', 'false');
    expect(screen.getByTestId('reading')).toHaveTextContent(READING_TEXT);

    selectPhrase('Students feel confident');
    fireEvent.mouseUp(readingNode());

    expect(screen.queryByTestId('phrase-collect-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('phrase-form')).not.toBeInTheDocument();
    expect(screen.queryByText('存为重点短语')).not.toBeInTheDocument();
  });

  it('合法选区 → 固定按钮（零矩形回退安全坐标）→ 表单 → 保存成功', async () => {
    const onSave = vi.fn((_input: PhraseSaveInput): PhraseSaveOutcome => ({ ok: true, message: '已保存修改' }));
    renderCollector({ onSave });
    selectPhrase('Students feel confident');
    fireEvent.mouseUp(readingNode());

    const button = screen.getByTestId('phrase-collect-button');
    expect(button).toHaveTextContent('＋ 存为重点短语');
    expect(button).toHaveStyle({ position: 'fixed', left: '8px', top: '8px' });
    expect(screen.queryByTestId('phrase-form')).not.toBeInTheDocument();

    fireEvent.mouseUp(button);
    expect(screen.getByTestId('phrase-collect-button')).toBeInTheDocument();
    fireEvent.click(button);

    expect(screen.getByTestId('phrase-form')).toBeInTheDocument();
    expect(screen.getByTestId('phrase-preview')).toHaveTextContent('Students feel confident');
    expect(screen.queryByTestId('phrase-error')).not.toBeInTheDocument();

    fillForm('学生感到自信', 'feel confident in class');
    fireEvent.mouseUp(screen.getByTestId('phrase-zh-input'));
    expect(screen.getByTestId('phrase-form')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('phrase-save'));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith({
      en: 'Students feel confident',
      zh: '学生感到自信',
      usage: 'feel confident in class',
    });
    expect(await screen.findByTestId('phrase-saved')).toHaveTextContent('已保存修改');
    expect(screen.queryByTestId('phrase-form')).not.toBeInTheDocument();
    expect(screen.queryByTestId('phrase-collect-button')).not.toBeInTheDocument();
  });

  it('有矩形时按钮贴近选区下方', () => {
    renderCollector();
    selectPhrase('feel confident', { left: 120, top: 200, right: 260, bottom: 220, width: 140, height: 20 });
    fireEvent.mouseUp(readingNode());

    expect(screen.getByTestId('phrase-collect-button')).toHaveStyle({ left: '120px', top: '228px' });
  });

  it('中文释义必填；表单内 mouseup/mousedown 不重置 pending；取消后清理', () => {
    const onSave = vi.fn(() => ({ ok: true }));
    renderCollector({ onSave });
    openForm('Students feel confident');

    fireEvent.click(screen.getByTestId('phrase-save'));
    expect(screen.getByTestId('phrase-error')).toHaveTextContent('请填写中文释义');
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByTestId('phrase-form')).toBeInTheDocument();

    fillForm('学生感到自信');
    fireEvent.mouseDown(screen.getByTestId('phrase-zh-input'));
    fireEvent.mouseUp(screen.getByTestId('phrase-form'));
    expect(screen.getByTestId('phrase-form')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('phrase-cancel'));
    expect(screen.queryByTestId('phrase-form')).not.toBeInTheDocument();
    expect(screen.queryByTestId('phrase-collect-button')).not.toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('点击外部清理 pending 表单与按钮', () => {
    renderCollector();
    openForm('Students feel confident');
    expect(screen.getByTestId('phrase-form')).toBeInTheDocument();

    fireEvent.mouseDown(document.body);

    expect(screen.queryByTestId('phrase-form')).not.toBeInTheDocument();
    expect(screen.queryByTestId('phrase-collect-button')).not.toBeInTheDocument();
  });

  it('onSave 返回 ok:false 时显示 message 并保留表单；重试成功且 usage 为空时不传 usage', async () => {
    const onSave = vi.fn((_input: PhraseSaveInput): Promise<PhraseSaveOutcome> => Promise.resolve({ ok: true }));
    onSave.mockResolvedValueOnce({ ok: false, message: '保存失败：磁盘已满' });
    renderCollector({ onSave });
    openForm('feel confident');
    fillForm('感到自信');

    fireEvent.click(screen.getByTestId('phrase-save'));
    expect(await screen.findByTestId('phrase-error')).toHaveTextContent('保存失败：磁盘已满');
    expect(screen.getByTestId('phrase-form')).toBeInTheDocument();
    expect(screen.getByTestId('phrase-zh-input')).toHaveValue('感到自信');

    fireEvent.click(screen.getByTestId('phrase-save'));
    expect(await screen.findByTestId('phrase-saved')).toHaveTextContent('已保存重点短语：feel confident');
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(onSave.mock.calls[1]?.[0]).toStrictEqual({ en: 'feel confident', zh: '感到自信' });
    expect(screen.queryByTestId('phrase-form')).not.toBeInTheDocument();
  });

  it('onSave 同步抛异常时显示通用中文错误并保留表单', async () => {
    const onSave = vi.fn((_input: PhraseSaveInput): PhraseSaveOutcome => {
      throw new Error('kaboom');
    });
    renderCollector({ onSave });
    openForm('Students feel confident');
    fillForm('学生感到自信');

    fireEvent.click(screen.getByTestId('phrase-save'));
    const error = await screen.findByTestId('phrase-error');
    expect(error).toHaveTextContent('保存失败，请稍后重试');
    expect(error).not.toHaveTextContent('kaboom');
    expect(screen.getByTestId('phrase-form')).toBeInTheDocument();
    expect(screen.getByTestId('phrase-save')).toBeEnabled();
  });

  it('保存中禁用输入与按钮，完成后显示成功态', async () => {
    let resolveSave: (outcome: PhraseSaveOutcome) => void = () => undefined;
    const onSave = vi.fn(
      (_input: PhraseSaveInput): Promise<PhraseSaveOutcome> =>
        new Promise<PhraseSaveOutcome>((resolve) => {
          resolveSave = resolve;
        }),
    );
    renderCollector({ onSave });
    openForm('Students feel confident');
    fillForm('学生感到自信');

    fireEvent.click(screen.getByTestId('phrase-save'));
    expect(screen.getByTestId('phrase-save')).toBeDisabled();
    expect(screen.getByTestId('phrase-cancel')).toBeDisabled();
    expect(screen.getByTestId('phrase-zh-input')).toBeDisabled();
    expect(screen.getByTestId('phrase-usage-input')).toBeDisabled();
    expect(screen.getByTestId('phrase-save')).toHaveTextContent('保存中…');

    await act(async () => {
      resolveSave({ ok: true, message: '已保存修改' });
    });
    expect(await screen.findByTestId('phrase-saved')).toHaveTextContent('已保存修改');
    expect(screen.queryByTestId('phrase-form')).not.toBeInTheDocument();
  });

  it('容器外选区与不合法选区（1 词、空选区）不显示按钮', () => {
    render(
      <>
        <PhraseCollector enabled onSave={() => ({ ok: true })}>
          <p data-testid="reading">{READING_TEXT}</p>
        </PhraseCollector>
        <p data-testid="outside">Students feel confident</p>
      </>,
    );

    const outsideRange = rangeFor(screen.getByTestId('outside'), 'Students feel confident');
    mockSelection({ rangeCount: 1, getRangeAt: () => outsideRange });
    fireEvent.mouseUp(readingNode());
    expect(screen.queryByTestId('phrase-collect-button')).not.toBeInTheDocument();

    selectPhrase('confident');
    fireEvent.mouseUp(readingNode());
    expect(screen.queryByTestId('phrase-collect-button')).not.toBeInTheDocument();

    mockSelection(null);
    fireEvent.mouseUp(readingNode());
    expect(screen.queryByTestId('phrase-collect-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('phrase-form')).not.toBeInTheDocument();
  });
});
