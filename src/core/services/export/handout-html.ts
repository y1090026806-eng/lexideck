/**
 * Pure builder for a standalone, offline-printable A4 handout.
 *
 * The returned string is a complete HTML document with inline CSS only — no
 * external fonts, icons, scripts or CDN references — so a teacher can save it,
 * carry it to the print room, or forward it through WeChat.
 */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const BLOCKED_TAGS = [
  'script',
  'iframe',
  'object',
  'embed',
  'link',
  'meta',
  'base',
  'style',
  'form',
  'noscript',
];

function stripTag(html: string, tag: string): string {
  const paired = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
  const unpaired = new RegExp(`<\\/?${tag}\\b[^>]*>`, 'gi');
  return html.replace(paired, '').replace(unpaired, '');
}

/** Remove script-capable markup and external-resource references from body HTML. */
export function sanitizeBodyHtml(html: string): string {
  let safe = html;
  for (const tag of BLOCKED_TAGS) {
    safe = stripTag(safe, tag);
  }
  safe = safe.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  safe = safe.replace(/\s(?:href|src|xlink:href)\s*=\s*(?:"\s*(?:https?:)?\/\/[^"]*"|'\s*(?:https?:)?\/\/[^']*'|[^\s>]*)/gi, '');
  safe = safe.replace(/javascript\s*:/gi, '#');
  safe = safe.replace(/url\(\s*(['"]?)(?:https?:)?\/\/[^)]*\1\s*\)/gi, 'none');
  return safe;
}

const PRINT_CSS = `
@page { size: A4 portrait; margin: 12mm; }
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: #ffffff;
  color: #111827;
  font-family: "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, -apple-system, "Segoe UI", sans-serif;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.print-sheet {
  width: 100%;
  max-width: 820px;
  margin: 0 auto;
  padding: 28px 24px;
  background: #ffffff;
  color: #111827;
  font-size: 13px;
  line-height: 1.65;
  box-shadow: none;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
}
.print-sheet * { max-width: 100%; }
.print-sheet img { max-width: 100%; height: auto; }
.print-sheet h1, .print-sheet h2, .print-sheet h3 { color: #111827; break-after: avoid; }
.print-sheet table { width: 100%; border-collapse: collapse; }
.print-sheet li, .print-sheet article > section, .print-sheet .break-avoid {
  break-inside: avoid;
  page-break-inside: avoid;
}
.print-toolbar {
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  justify-content: center;
  padding: 10px;
  background: #f1f5f9;
  border-bottom: 1px solid #cbd5e1;
}
.print-toolbar button {
  padding: 8px 18px;
  border: 1px solid #0369a1;
  border-radius: 8px;
  background: #0284c7;
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
@media print {
  html, body { background: #ffffff; }
  .no-print, .print-toolbar { display: none !important; }
  .print-sheet {
    width: 100%;
    max-width: none !important;
    margin: 0 !important;
    padding: 0 !important;
    border: 0 !important;
    border-radius: 0 !important;
    box-shadow: none !important;
    font-size: 12pt;
    line-height: 1.55;
  }
  .print-sheet article,
  .print-sheet section {
    max-width: none !important;
    width: 100% !important;
    margin-left: 0 !important;
    margin-right: 0 !important;
    box-shadow: none !important;
  }
}
`;

/**
 * Wrap preview DOM HTML in a complete A4 print document.
 * Only the inline `<style>`/`<main>` shell and the “打印” button are generated
 * here; `title` is escaped and `bodyHtml` is sanitized before insertion.
 */
export function buildStandalonePrintHtml(title: string, bodyHtml: string): string {
  const safeTitle = escapeHtml(title.trim() === '' ? 'LexiDeck 打印页' : title.trim());
  const safeBody = sanitizeBodyHtml(bodyHtml);
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${safeTitle}</title>
<style>${PRINT_CSS}</style>
</head>
<body>
<div class="print-toolbar no-print">
  <button type="button" onclick="window.print()">打印 / 存为 PDF</button>
</div>
<main class="print-sheet">${safeBody}</main>
</body>
</html>`;
}

/** Local-date Chinese label, e.g. 2026年12月16日. */
export function formatDateLabel(date: Date): string {
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/** Local-date file stamp, e.g. 20261216. */
export function formatFileStamp(date: Date): string {
  return `${date.getFullYear()}${twoDigits(date.getMonth() + 1)}${twoDigits(date.getDate())}`;
}

/** Build `高一(3)班-复盘讲义-YYYYMMDD.html` with filesystem-unsafe chars removed. */
export function buildHandoutFileName(className: string, kind: string, date: Date): string {
  const cleanClass = className.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '').trim() || '班级';
  const cleanKind = kind.replace(/[\\/:*?"<>|]/g, '').trim() || '打印页';
  return `${cleanClass}-${cleanKind}-${formatFileStamp(date)}.html`;
}

/**
 * Trigger an offline .html download via Blob. Throws a friendly error when the
 * runtime lacks Blob/object-URL support, so the UI can surface it.
 */
export function downloadHtmlFile(fileName: string, html: string): void {
  if (typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new Error('当前环境不支持文件下载，请使用“打印 / 存为 PDF”');
  }
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    if (typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  }
}
