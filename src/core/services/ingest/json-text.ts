/**
 * AI 输出 JSON 的纯文本容错修复（不依赖 Zod / schema）：
 * 去 BOM → 提取 Markdown 代码块 → 去前后说明文字 → 字符串外全角符号归一化 → 去尾逗号。
 */

/** 允许出现在闭合引号之后的结构字符（用于判断全角引号是否结束字符串）。 */
const STRUCTURAL_AFTER_QUOTE = new Set([':', ',', '}', ']', '：', '，', '｝', '］']);

function isParseableJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

function extractFencedContent(text: string): string | null {
  const jsonFence = /```[ \t]*json[ \t]*\r?\n?([\s\S]*?)```/i.exec(text);
  if (jsonFence?.[1] !== undefined) return jsonFence[1];
  const taggedFence = /```[^\n]*\r?\n([\s\S]*?)```/.exec(text);
  if (taggedFence?.[1] !== undefined) return taggedFence[1];
  const inlineFence = /```[ \t]*([\s\S]*?)```/.exec(text);
  if (inlineFence?.[1] !== undefined) return inlineFence[1];
  return null;
}

function stripUnclosedFence(text: string): string {
  const trimmed = text.trim();
  if (!trimmed.startsWith('```')) return text;
  const firstBreak = trimmed.indexOf('\n');
  if (firstBreak === -1) return '';
  return trimmed.slice(firstBreak + 1).replace(/```[ \t]*$/, '').trim();
}

function firstIndexOfAny(text: string, chars: readonly string[]): number {
  let best = -1;
  for (const ch of chars) {
    const index = text.indexOf(ch);
    if (index !== -1 && (best === -1 || index < best)) best = index;
  }
  return best;
}

function lastIndexOfAny(text: string, chars: readonly string[]): number {
  let best = -1;
  for (const ch of chars) {
    const index = text.lastIndexOf(ch);
    if (index > best) best = index;
  }
  return best;
}

/**
 * 去掉 JSON 前后的说明文字：以 `{`/`｛` 开头则截取到最后一个 `}`/`｝`；
 * 以 `[` 开头的数组原样保留，交给上层给出“必须是对象”的错误。
 */
function stripProse(text: string): string {
  const trimmed = text.trim();
  if (trimmed === '') return '';
  if (trimmed.startsWith('[')) {
    const lastBracket = trimmed.lastIndexOf(']');
    return lastBracket === -1 ? trimmed : trimmed.slice(0, lastBracket + 1);
  }
  const start = firstIndexOfAny(trimmed, ['{', '｛']);
  const end = lastIndexOfAny(trimmed, ['}', '｝']);
  if (start === -1) return trimmed;
  if (end === -1 || end < start) return trimmed.slice(start);
  return trimmed.slice(start, end + 1);
}

function followedByStructure(input: string, from: number): boolean {
  let i = from;
  while (i < input.length && /\s/.test(input.charAt(i))) i += 1;
  if (i >= input.length) return true;
  return STRUCTURAL_AFTER_QUOTE.has(input.charAt(i));
}

/**
 * 字符串外的全角引号/冒号/逗号/花括号归一化为 ASCII；字符串内部原样保留，
 * 因此英文撇号与中文引号（如 “你好”）不会被破坏。
 * 全角引号作为定界符时，仅在闭引号后紧跟结构字符（或文本结束）时才结束字符串，
 * 从而允许字符串值内部出现成对的中文引号。
 */
function normalizeOutsideStrings(input: string): string {
  const out: string[] = [];
  let quote: '"' | 'full' | null = null;
  let i = 0;
  while (i < input.length) {
    const ch = input.charAt(i);
    if (quote === '"') {
      if (ch === '\\') {
        const next = input.charAt(i + 1);
        out.push(ch);
        if (next !== '') out.push(next);
        i += next === '' ? 1 : 2;
        continue;
      }
      out.push(ch);
      if (ch === '"') quote = null;
      i += 1;
      continue;
    }
    if (quote === 'full') {
      if ((ch === '”' || ch === '＂' || ch === '"') && followedByStructure(input, i + 1)) {
        out.push('"');
        quote = null;
        i += 1;
        continue;
      }
      out.push(ch);
      i += 1;
      continue;
    }
    if (ch === '"') {
      out.push('"');
      quote = '"';
    } else if (ch === '“' || ch === '”' || ch === '＂') {
      out.push('"');
      quote = 'full';
    } else if (ch === '：') {
      out.push(':');
    } else if (ch === '，') {
      out.push(',');
    } else if (ch === '｛') {
      out.push('{');
    } else if (ch === '｝') {
      out.push('}');
    } else {
      out.push(ch);
    }
    i += 1;
  }
  return out.join('');
}

/** 删除字符串外、紧邻 `}` 或 `]` 的尾逗号。 */
function stripTrailingCommas(input: string): string {
  const out: string[] = [];
  let inString = false;
  let i = 0;
  while (i < input.length) {
    const ch = input.charAt(i);
    if (inString) {
      out.push(ch);
      if (ch === '\\') {
        const next = input.charAt(i + 1);
        if (next !== '') {
          out.push(next);
          i += 2;
          continue;
        }
      } else if (ch === '"') {
        inString = false;
      }
      i += 1;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out.push(ch);
      i += 1;
      continue;
    }
    if (ch === ',') {
      let j = i + 1;
      while (j < input.length && /\s/.test(input.charAt(j))) j += 1;
      const next = j < input.length ? input.charAt(j) : '';
      if (next === '}' || next === ']') {
        i += 1;
        continue;
      }
    }
    out.push(ch);
    i += 1;
  }
  return out.join('');
}

/**
 * 容错修复 AI 输出文本并返回待解析的 JSON 文本。
 * 若整体已是合法 JSON 则原样返回（保留数组形态供上层报“必须是对象”）；
 * 返回值不保证合法，语法错误交给 JSON.parse 报告。
 */
export function repairJsonText(raw: string): string {
  const withoutBom = raw.replace(/^\uFEFF/, '');
  const whole = withoutBom.trim();
  // 整体已是合法 JSON 时直接返回，避免把字符串值里的三反引号误当代码块。
  if (whole !== '' && isParseableJson(whole)) return whole;
  const fenced = extractFencedContent(withoutBom);
  const body = fenced ?? stripUnclosedFence(withoutBom);
  const trimmed = body.trim();
  if (trimmed !== '' && isParseableJson(trimmed)) return trimmed;
  return stripTrailingCommas(normalizeOutsideStrings(stripProse(body)));
}
