import type { PDFDocumentProxy } from 'pdfjs-dist';

export const MAX_IMAGE_COUNT = 6;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_PDF_BYTES = 30 * 1024 * 1024;
export const MAX_IMAGE_EDGE = 1600;
export const IMAGE_JPEG_QUALITY = 0.82;
export const DEFAULT_PDF_RANGE = '1-6';
export const MAX_PDF_PAGES = 20;
/** 平均每页有效字符低于该值即判定为疑似扫描版。 */
export const SCANNED_PDF_CHAR_THRESHOLD = 20;

export const IMAGE_ACCEPT = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';
export const API_FILE_ACCEPT = `${IMAGE_ACCEPT},.pdf,application/pdf`;

const SUPPORTED_IMAGE_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];

export function isSupportedImageFile(file: File): boolean {
  if (SUPPORTED_IMAGE_TYPES.includes(file.type)) return true;
  return /\.(jpe?g|png|webp)$/i.test(file.name);
}

export function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

export interface ImageSelectionResult {
  accepted: File[];
  errors: string[];
}

/** 校验所选图片：仅 JPG/PNG/WebP、单张 ≤ 10MB、单次最多 6 张。 */
export function validateImageSelection(files: readonly File[]): ImageSelectionResult {
  const accepted: File[] = [];
  const errors: string[] = [];
  for (const file of files) {
    if (!isSupportedImageFile(file)) {
      errors.push(`${file.name} 不是支持的图片格式（仅支持 JPG / PNG / WebP）。`);
      continue;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      errors.push(`${file.name} 超过 10MB 上限。`);
      continue;
    }
    if (accepted.length >= MAX_IMAGE_COUNT) {
      errors.push(`单次最多选择 ${MAX_IMAGE_COUNT} 张图片，超出的文件已忽略。`);
      continue;
    }
    accepted.push(file);
  }
  return { accepted, errors };
}

function base64FromBytes(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
  }
  return btoa(binary);
}

function readAsDataUrl(file: File): Promise<string> {
  if (typeof file.arrayBuffer === 'function') {
    return file.arrayBuffer().then((buffer) => {
      const mime = file.type || 'application/octet-stream';
      return `data:${mime};base64,${base64FromBytes(new Uint8Array(buffer))}`;
    });
  }
  return new Promise<string>((resolve, reject) => {
    if (typeof FileReader === 'undefined') {
      reject(new Error(`当前环境无法读取文件：${file.name}`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error(`读取文件失败：${file.name}`));
    reader.readAsDataURL(file);
  });
}

interface Canvas2D {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

/** 无 Canvas 2D 的环境（如 jsdom 测试环境）返回 null，由调用方优雅回退。 */
function createCanvas2D(): Canvas2D | null {
  if (typeof document === 'undefined') return null;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return null;
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (ctx === null) return null;
    return { canvas, ctx };
  } catch {
    return null;
  }
}

function loadImage(dataUrl: string, name: string): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    if (typeof Image === 'undefined') {
      reject(new Error(`当前环境不支持图片压缩：${name}`));
      return;
    }
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`图片解码失败：${name}`));
    image.src = dataUrl;
  });
}

export interface CompressImageOptions {
  maxEdge?: number;
  quality?: number;
}

/**
 * 纯前端压缩图片：长边 ≤ 1600px、JPEG 0.82 输出 data URL。
 * 无 Canvas 2D 时回退为原图 data URL，不影响功能链路。
 */
export async function compressImageFile(file: File, options: CompressImageOptions = {}): Promise<string> {
  if (!isSupportedImageFile(file)) {
    throw new Error(`${file.name} 不是支持的图片格式（仅支持 JPG / PNG / WebP）。`);
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error(`${file.name} 超过 10MB 上限。`);
  }
  const original = await readAsDataUrl(file);
  const target = createCanvas2D();
  if (target === null) return original;

  const image = await loadImage(original, file.name);
  const maxEdge = options.maxEdge ?? MAX_IMAGE_EDGE;
  const quality = options.quality ?? IMAGE_JPEG_QUALITY;
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  if (sourceWidth <= 0 || sourceHeight <= 0) return original;

  const scale = Math.min(1, maxEdge / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  target.canvas.width = width;
  target.canvas.height = height;
  // PNG 透明底转 JPEG 时铺白，避免透明区域变黑。
  target.ctx.fillStyle = '#ffffff';
  target.ctx.fillRect(0, 0, width, height);
  target.ctx.drawImage(image, 0, 0, width, height);
  try {
    const dataUrl = target.canvas.toDataURL('image/jpeg', quality);
    return dataUrl.startsWith('data:image/jpeg') ? dataUrl : original;
  } catch {
    return original;
  }
}

export interface PageRangeSuccess {
  ok: true;
  pages: number[];
}

export interface PageRangeFailure {
  ok: false;
  error: string;
}

export type PageRangeResult = PageRangeSuccess | PageRangeFailure;

/** 解析页码范围（如 1-6 或 1,3,5），默认 1-6；自动去重、升序并裁剪到总页数内。 */
export function parsePageRange(input: string, totalPages: number): PageRangeResult {
  const trimmed = input.trim() === '' ? DEFAULT_PDF_RANGE : input.trim();
  const normalized = trimmed
    .replace(/[，、;；]/g, ',')
    .replace(/[–—~～]/g, '-')
    .replace(/\s+/g, '');
  if (!/^\d+(-\d+)?(,\d+(-\d+)?)*$/.test(normalized)) {
    return { ok: false, error: '页码范围格式不正确，请输入如 1-6 或 1,3,5。' };
  }
  const pages = new Set<number>();
  for (const segment of normalized.split(',')) {
    const [startRaw, endRaw] = segment.split('-');
    const start = Number(startRaw);
    const end = endRaw === undefined ? start : Number(endRaw);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start) {
      return { ok: false, error: `页码范围包含无效区间：${segment}` };
    }
    if (end - start + 1 > MAX_PDF_PAGES) {
      return { ok: false, error: `单次最多解析 ${MAX_PDF_PAGES} 页，请缩小页码范围。` };
    }
    for (let page = start; page <= end; page += 1) {
      if (page <= totalPages) pages.add(page);
      if (pages.size > MAX_PDF_PAGES) {
        return { ok: false, error: `单次最多解析 ${MAX_PDF_PAGES} 页，请缩小页码范围。` };
      }
    }
  }
  if (pages.size === 0) {
    return { ok: false, error: `指定的页码超出了 PDF 总页数（共 ${totalPages} 页）。` };
  }
  return { ok: true, pages: Array.from(pages).sort((a, b) => a - b) };
}

/** 动态懒加载 pdfjs-dist 主包与本地打包的 Worker（严禁顶层静态导入或外链 CDN）。 */
let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null;

function loadPdfJs(): Promise<typeof import('pdfjs-dist')> {
  if (pdfjsPromise === null) {
    pdfjsPromise = (async () => {
      const [pdfjs, workerModule] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      ]);
      pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;
      return pdfjs;
    })().catch((error: unknown) => {
      pdfjsPromise = null;
      throw error;
    });
  }
  return pdfjsPromise;
}

async function openPdfDocument(file: File): Promise<PDFDocumentProxy> {
  if (!isPdfFile(file)) {
    throw new Error(`${file.name} 不是 PDF 文件。`);
  }
  if (file.size > MAX_PDF_BYTES) {
    throw new Error(`${file.name} 超过 30MB 上限。`);
  }
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  return pdfjs.getDocument({ data }).promise;
}

export interface PdfTextResult {
  text: string;
  pageCount: number;
  pagesRead: number[];
  averageCharsPerPage: number;
  likelyScanned: boolean;
  warnings: string[];
}

/** 智能文字提取：逐页抽取文本；平均有效字符过少时提示切换页面转图模式。 */
export async function extractPdfText(
  file: File,
  rangeInput: string = DEFAULT_PDF_RANGE,
): Promise<PdfTextResult> {
  const doc = await openPdfDocument(file);
  try {
    const range = parsePageRange(rangeInput, doc.numPages);
    if (!range.ok) throw new Error(range.error);
    const parts: string[] = [];
    let totalChars = 0;
    for (const pageNumber of range.pages) {
      const page = await doc.getPage(pageNumber);
      try {
        const content = await page.getTextContent();
        const lines: string[] = [];
        let current = '';
        for (const item of content.items) {
          if (!('str' in item)) continue;
          const str = item.str;
          if (str === '') continue;
          current += str;
          totalChars += str.replace(/\s/g, '').length;
          if (item.hasEOL) {
            lines.push(current);
            current = '';
          } else {
            current += ' ';
          }
        }
        if (current.trim() !== '') lines.push(current);
        parts.push(`【第 ${pageNumber} 页】\n${lines.join('\n').trim()}`);
      } finally {
        page.cleanup();
      }
    }
    const averageCharsPerPage = totalChars / range.pages.length;
    const likelyScanned = averageCharsPerPage < SCANNED_PDF_CHAR_THRESHOLD;
    const warnings: string[] = [];
    if (likelyScanned) {
      warnings.push(
        `该 PDF 平均每页仅 ${Math.round(averageCharsPerPage)} 个有效字符，疑似扫描版/图片版；请开启「页面转图（视觉识图模式）」后重试。`,
      );
    }
    return {
      text: parts.join('\n\n'),
      pageCount: doc.numPages,
      pagesRead: range.pages,
      averageCharsPerPage,
      likelyScanned,
      warnings,
    };
  } finally {
    await doc.loadingTask.destroy();
  }
}

export interface PdfPageImage {
  pageNumber: number;
  dataUrl: string;
}

/** 页面转图模式：把指定页渲染到离屏 Canvas 并压缩为 JPEG data URL。 */
export async function renderPdfPagesToImages(
  file: File,
  rangeInput: string = DEFAULT_PDF_RANGE,
): Promise<PdfPageImage[]> {
  const doc = await openPdfDocument(file);
  try {
    const range = parsePageRange(rangeInput, doc.numPages);
    if (!range.ok) throw new Error(range.error);
    const results: PdfPageImage[] = [];
    for (const pageNumber of range.pages) {
      const page = await doc.getPage(pageNumber);
      try {
        const baseViewport = page.getViewport({ scale: 1 });
        const longest = Math.max(baseViewport.width, baseViewport.height, 1);
        const scale = Math.min(2, MAX_IMAGE_EDGE / longest);
        const viewport = page.getViewport({ scale });
        const target = createCanvas2D();
        if (target === null) {
          throw new Error('当前环境不支持 Canvas 2D，无法把 PDF 页面转为图片。');
        }
        const canvas = target.canvas;
        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));
        await page.render({ canvas, viewport }).promise;
        const dataUrl = canvas.toDataURL('image/jpeg', IMAGE_JPEG_QUALITY);
        if (!dataUrl.startsWith('data:image/')) {
          throw new Error(`第 ${pageNumber} 页渲染结果无效。`);
        }
        results.push({ pageNumber, dataUrl });
      } finally {
        page.cleanup();
      }
    }
    return results;
  } finally {
    await doc.loadingTask.destroy();
  }
}
