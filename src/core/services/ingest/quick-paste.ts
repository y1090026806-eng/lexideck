import { CURRENT_SCHEMA_VERSION } from '../../schema/common';
import { MaterialSchema, type Material } from '../../schema/material';

export interface QuickPasteInput {
  title: string;
  sourceType: Material['sourceType'];
  englishText: string;
  chineseText?: string;
  tags?: string[];
}

export interface QuickPasteOptions {
  now?: number;
  idFactory?: () => string;
}

let idCounter = 0;

function fallbackId(prefix: string): string {
  idCounter += 1;
  const time = Date.now().toString(36);
  const seq = idCounter.toString(36);
  const rand = Math.floor(Math.random() * 36 ** 3).toString(36);
  return `${prefix}-${time}-${seq}${rand}`;
}

/** 生成唯一 id：优先 idFactory，重复时追加 `-2`、`-3` 后缀。 */
function createIdAllocator(idFactory?: () => string): (prefix: string) => string {
  const used = new Set<string>();
  return (prefix: string): string => {
    const base = idFactory ? idFactory() : fallbackId(prefix);
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate)) {
      candidate = `${base}-${suffix}`;
      suffix += 1;
    }
    used.add(candidate);
    return candidate;
  };
}

/**
 * 按空行切分自然段：统一 CRLF/CR，空行可含空白与多个换行；每段 trim 后丢弃空段。
 * 段内单个换行保留为同一段。
 */
export function splitParagraphs(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n+/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph !== '');
}

/**
 * 30 秒建课：把「英文原文 + 可选中文译文」直接组装为只含 reading_mcq 原文精读块的资料。
 * 标题/正文为空时抛出中文 Error；返回经 MaterialSchema.parse 校验与补默认值的 Material。
 */
export function buildQuickPasteMaterial(input: QuickPasteInput, options: QuickPasteOptions = {}): Material {
  const title = input.title.trim();
  if (title === '') throw new Error('请填写资料标题');
  if (input.englishText === '') throw new Error('请粘贴英文正文');
  const paragraphs = splitParagraphs(input.englishText);
  if (paragraphs.length === 0) throw new Error('未解析到英文段落');
  const zhParagraphs = input.chineseText === undefined ? [] : splitParagraphs(input.chineseText);
  const now = options.now ?? Date.now();
  const allocate = createIdAllocator(options.idFactory);
  const materialId = allocate('mat');
  const blockId = allocate('block');
  const material = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: materialId,
    title,
    sourceType: input.sourceType,
    tags: input.tags ?? [],
    contextVocab: [],
    blocks: [
      {
        id: blockId,
        type: 'reading_mcq' as const,
        title: '原文精读',
        subtitle: title,
        paragraphs: paragraphs.map((en, index) => {
          const zh = zhParagraphs[index];
          return {
            id: `p${index + 1}`,
            en,
            ...(zh !== undefined && zh !== '' ? { zh } : {}),
            anchors: [],
          };
        }),
        questions: [],
        structureNodes: [],
        keyExpressions: [],
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
  return MaterialSchema.parse(material);
}
