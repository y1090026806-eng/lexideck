'use strict';

// 纯 Node 生成「试题工坊」桌面图标（32/64/256 PNG + Windows .ico），零外部图片工具依赖。

const zlib = require('zlib');

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, crcInput, crcBuf]);
}

function insideRoundedRect(x, y, left, top, right, bottom, radius) {
  if (x < left || x > right || y < top || y > bottom) return false;
  const cx = x < left + radius ? left + radius : x > right - radius ? right - radius : x;
  const cy = y < top + radius ? top + radius : y > bottom - radius ? bottom - radius : y;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}

/**
 * 绘制「试题工坊」图标：天蓝渐变圆角底板 + 白色试卷卡片 + 标题栏与试题横线 + 琥珀色聚光灯徽标。
 */
function generateAppPng(size) {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  const pad = Math.round(size * 0.06);
  const radius = Math.round(size * 0.22);

  const sheetLeft = Math.round(size * 0.23);
  const sheetRight = Math.round(size * 0.77);
  const sheetTop = Math.round(size * 0.19);
  const sheetBottom = Math.round(size * 0.81);
  const sheetRadius = Math.max(2, Math.round(size * 0.06));

  for (let y = 0; y < size; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    const ny = y / size;

    for (let x = 0; x < size; x += 1) {
      const offset = rowStart + 1 + x * 4;
      const nx = x / size;

      if (!insideRoundedRect(x, y, pad, pad, size - 1 - pad, size - 1 - pad, radius)) {
        raw[offset] = 0;
        raw[offset + 1] = 0;
        raw[offset + 2] = 0;
        raw[offset + 3] = 0;
        continue;
      }

      // 天蓝至深蓝渐变底板 (#0284c7 → #1e3a8a)
      const t = Math.min(1, Math.max(0, nx * 0.35 + ny * 0.65));
      let r = Math.round(2 * (1 - t) + 30 * t);
      let g = Math.round(132 * (1 - t) + 58 * t);
      let b = Math.round(199 * (1 - t) + 138 * t);

      if (insideRoundedRect(x, y, sheetLeft, sheetTop, sheetRight, sheetBottom, sheetRadius)) {
        // 白色试卷主体
        r = 255;
        g = 255;
        b = 255;

        const isHeaderBar = nx >= 0.30 && nx <= 0.56 && ny >= 0.28 && ny <= 0.35;
        const isGoldTag = nx >= 0.60 && nx <= 0.70 && ny >= 0.28 && ny <= 0.35;
        const isLine1 = nx >= 0.30 && nx <= 0.70 && ny >= 0.43 && ny <= 0.485;
        const isLine2 = nx >= 0.30 && nx <= 0.70 && ny >= 0.54 && ny <= 0.595;
        const isLine3 = nx >= 0.30 && nx <= 0.58 && ny >= 0.65 && ny <= 0.705;

        if (isHeaderBar) {
          r = 2;
          g = 132;
          b = 199;
        } else if (isGoldTag) {
          r = 245;
          g = 158;
          b = 11;
        } else if (isLine1 || isLine2 || isLine3) {
          r = 148;
          g = 163;
          b = 184;
        }
      }

      raw[offset] = r;
      raw[offset + 1] = g;
      raw[offset + 2] = b;
      raw[offset + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function generateAppIco() {
  const sizes = [32, 64, 256];
  const pngs = sizes.map((s) => ({ size: s, buf: generateAppPng(s) }));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);

  const dirEntries = [];
  let dataOffset = 6 + pngs.length * 16;

  for (const item of pngs) {
    const entry = Buffer.alloc(16);
    entry[0] = item.size === 256 ? 0 : item.size;
    entry[1] = item.size === 256 ? 0 : item.size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(item.buf.length, 8);
    entry.writeUInt32LE(dataOffset, 12);
    dirEntries.push(entry);
    dataOffset += item.buf.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngs.map((p) => p.buf)]);
}

module.exports = {
  generateAppPng,
  generateAppIco,
};
