#!/usr/bin/env node
// 从仓库根目录的 3100.md 生成离线课标词汇表 JSON（零第三方依赖）。
// 用法：npm run build:curriculum-dict
// 输出：src/core/services/dict/curriculum-dict.json
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(scriptDir, '..');
const srcFile = join(root, '3100.md');
const outFile = join(root, 'src/core/services/dict/curriculum-dict.json');

const CURLY_APOSTROPHES = /[\u2018\u2019\u02bc\u2032\u0060]/g;
const EDGE_PUNCTUATION = /^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu;
const HAS_CJK = /[\u3400-\u9fff]/;

const SINGLE_POS_RE =
  /^((?:n|v|vt|vi|adj|adv|prep|conj|pron|num|art|int|aux|a)\.(?:\s*[&/]\s*(?:n|v|vt|vi|adj|adv|prep|conj|pron|num|art|int|aux|a)\.)*)\s+(.+)$/;
const SECONDARY_POS_RE =
  /(?:^|[\s；;])(?:n|v|vt|vi|adj|adv|prep|conj|pron|num|art|int|aux|a)\.\s/i;

const SKIP_PAREN_BASES = new Set([
  'be',
  'have',
  'according',
  'bce',
  'ce',
  'mr',
  'mrs',
  'ms',
]);

const VALID_LEVELS = new Set(['b', 'c', 's', 'r']);
const COUNTRY_SOURCE = '课标附表（国家与国籍）';
const CLASSIFIED_SOURCE = '课标义务教育基础分类词（人教版教材）';

function normalizeKey(raw) {
  return raw
    .replace(CURLY_APOSTROPHES, "'")
    .trim()
    .toLowerCase()
    .replace(EDGE_PUNCTUATION, '');
}

function stripDiacritics(key) {
  return key.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function cleanMeaning(raw) {
  const withoutNoise = raw.replace(/中文释义:\s*/g, '');
  const seen = new Set();
  const parts = [];
  for (const seg of withoutNoise.split('；')) {
    const trimmed = seg.trim();
    if (trimmed.length === 0 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    parts.push(trimmed);
  }
  return parts.join('；');
}

function extractPos(meaning) {
  const match = SINGLE_POS_RE.exec(meaning);
  if (match === null) return { pos: '', meaning };
  const rawPos = match[1];
  const rest = match[2].trim();
  if (rest.length === 0 || SECONDARY_POS_RE.test(rest)) {
    return { pos: '', meaning };
  }
  const pos = rawPos.replace(/(^|[\s&/])a\./g, '$1adj.');
  return { pos, meaning: rest };
}

function fullMeaningOf(entry) {
  return entry.pos.length > 0 ? `${entry.pos} ${entry.meaning}` : entry.meaning;
}

function mergeSources(existing, incoming) {
  const seen = new Set();
  const parts = [];
  for (const src of [existing, incoming]) {
    for (const part of src.split('、')) {
      const trimmed = part.trim();
      if (trimmed.length === 0 || seen.has(trimmed)) continue;
      seen.add(trimmed);
      parts.push(trimmed);
    }
  }
  return parts.join('、');
}

function parseLevel(cell) {
  if (cell.includes('**')) return 's';
  if (cell.includes('*')) return 'c';
  return 'b';
}

function addToMap(map, key, rawMeaning, level, source, originalLabel) {
  if (key.length === 0) return;
  const cleaned = cleanMeaning(rawMeaning);
  if (cleaned.length === 0) return;
  const existing = map.get(key);
  if (existing === undefined) {
    const extracted = extractPos(cleaned);
    map.set(key, {
      meaning: extracted.meaning,
      pos: extracted.pos,
      level,
      source,
      originalLabel,
    });
    return;
  }
  // Merge case-duplicate primary headwords (e.g. China/china, Miss/miss) without losing either sense.
  const prevFull = fullMeaningOf(existing);
  const prevLabel =
    existing.originalLabel &&
    existing.originalLabel !== key &&
    !prevFull.startsWith(`（${existing.originalLabel}）`)
      ? `（${existing.originalLabel}）`
      : '';
  const nextLabel = originalLabel && originalLabel !== key ? `（${originalLabel}）` : '';
  const combined =
    prevFull === cleaned
      ? prevFull
      : cleanMeaning(`${prevLabel}${prevFull}；${nextLabel}${cleaned}`);
  const extracted = extractPos(combined);
  existing.meaning = extracted.meaning;
  existing.pos = extracted.pos;
  existing.source = mergeSources(existing.source, source);
}

function addAlias(aliasMap, primaryMap, key, entry) {
  if (key.length === 0 || primaryMap.has(key) || aliasMap.has(key)) return;
  aliasMap.set(key, {
    meaning: entry.meaning,
    pos: entry.pos,
    level: entry.level,
    source: entry.source,
    originalLabel: entry.originalLabel,
  });
}

function splitSlashMeaning(leftWord, rightWord, rawMeaning) {
  const parts = rawMeaning.split(' / ');
  if (parts.length !== 2) return null;
  const leftRe = new RegExp(`^${escapeRegExp(leftWord)}\\s*[:：]\\s*`, 'i');
  const rightRe = new RegExp(`^${escapeRegExp(rightWord)}\\s*[:：]\\s*`, 'i');
  return [parts[0].replace(leftRe, '').trim(), parts[1].replace(rightRe, '').trim()];
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseMainSection(sectionText, primaryMap, aliasQueue) {
  let rowCount = 0;
  for (const line of sectionText.split(/\r?\n/)) {
    if (!/^\|\s*\d+\s*\|/.test(line)) continue;
    const cols = line.split('|').map((c) => c.trim());
    if (cols.length < 6 || !cols[2].startsWith('**') || !cols[2].endsWith('**')) {
      continue;
    }
    rowCount += 1;
    const rawHead = cols[2].slice(2, -2).trim();
    const level = parseLevel(cols[3]);
    const rawMeaning = cols[4];
    const source = cols[5];

    if (rawHead.includes('/')) {
      const [leftRaw, rightRaw] = rawHead.split('/').map((s) => s.trim());
      if (rawHead === 'a/an') {
        const cleaned = cleanMeaning(rawMeaning);
        const extracted = extractPos(cleaned);
        for (const w of [leftRaw, rightRaw]) {
          const k = normalizeKey(w);
          addToMap(primaryMap, k, cleaned, level, source, w);
          aliasQueue.push({ key: k, entry: { ...extracted, level, source, originalLabel: w } });
        }
        continue;
      }
      const splitMeanings = splitSlashMeaning(leftRaw, rightRaw, rawMeaning);
      if (splitMeanings === null) {
        throw new Error(`Unable to split slash entry "${rawHead}": ${rawMeaning}`);
      }
      addToMap(primaryMap, normalizeKey(leftRaw), splitMeanings[0], level, source, leftRaw);
      addToMap(primaryMap, normalizeKey(rightRaw), splitMeanings[1], level, source, rightRaw);
      continue;
    }

    const parenMatch = /^(.+?)\s*\((.+)\)$/.exec(rawHead);
    if (parenMatch !== null) {
      const baseRaw = parenMatch[1].trim();
      const parenContent = parenMatch[2].trim();
      const baseKey = normalizeKey(baseRaw);
      const cleaned = cleanMeaning(rawMeaning);
      const extracted = extractPos(cleaned);
      addToMap(primaryMap, baseKey, cleaned, level, source, baseRaw);

      if (!SKIP_PAREN_BASES.has(baseKey)) {
        const stripped = parenContent.replace(/^=\s*/, '');
        for (const variantRaw of stripped.split(',')) {
          const variantKey = normalizeKey(variantRaw);
          if (variantKey.length > 0 && variantKey !== baseKey) {
            aliasQueue.push({
              key: variantKey,
              entry: { ...extracted, level, source, originalLabel: variantRaw.trim() },
            });
          }
          const asciiVariant = stripDiacritics(variantKey);
          if (asciiVariant !== variantKey) {
            aliasQueue.push({
              key: asciiVariant,
              entry: { ...extracted, level, source, originalLabel: variantRaw.trim() },
            });
          }
        }
      }
      const asciiBase = stripDiacritics(baseKey);
      if (asciiBase !== baseKey) {
        aliasQueue.push({
          key: asciiBase,
          entry: { ...extracted, level, source, originalLabel: baseRaw },
        });
      }
      continue;
    }

    const key = normalizeKey(rawHead);
    const cleaned = cleanMeaning(rawMeaning);
    const extracted = extractPos(cleaned);
    addToMap(primaryMap, key, cleaned, level, source, rawHead);

    const asciiKey = stripDiacritics(key);
    if (asciiKey !== key) {
      aliasQueue.push({
        key: asciiKey,
        entry: { ...extracted, level, source, originalLabel: rawHead },
      });
    }
  }
  return rowCount;
}

function addAggregated(map, key, label, kind) {
  if (key.length === 0) return;
  let bucket = map.get(key);
  if (bucket === undefined) {
    bucket = { persons: [], adjs: [] };
    map.set(key, bucket);
  }
  const list = kind === 'person' ? bucket.persons : bucket.adjs;
  if (!list.includes(label)) list.push(label);
}

function parseCountrySection(sectionText, primaryMap, aliasMap, referenceMap) {
  let rowCount = 0;
  const countries = new Map();
  const peopleAndAdjs = new Map();

  for (const line of sectionText.split(/\r?\n/)) {
    if (!/^\|\s*\d+\s*\|/.test(line)) continue;
    const cols = line.split('|').map((c) => c.trim());
    if (cols.length < 6) continue;
    rowCount += 1;
    const cnName = cols[2];
    const countryCol = cols[3];
    const personCol = cols[4];
    const adjCol = cols[5];

    if (countryCol.includes('—')) {
      const [fullRaw, abbrRaw] = countryCol.split('—').map((s) => s.trim());
      const abbrKey = normalizeKey(abbrRaw);
      const fullKey = normalizeKey(fullRaw.replace(/^the\s+/i, ''));
      countries.set(abbrKey, `n. ${cnName}（${fullRaw}）`);
      countries.set(fullKey, `n. ${cnName}`);
    } else {
      const cKey = normalizeKey(countryCol);
      countries.set(cKey, `n. ${cnName}`);
      const asciiKey = stripDiacritics(cKey);
      if (asciiKey !== cKey) {
        countries.set(asciiKey, `n. ${cnName}`);
      }
    }

    for (const pRaw of personCol.split('/')) {
      const pKey = normalizeKey(pRaw);
      addAggregated(peopleAndAdjs, pKey, `${cnName}人`, 'person');
    }
    const adjKey = normalizeKey(adjCol);
    addAggregated(peopleAndAdjs, adjKey, `${cnName}的`, 'adj');
  }

  for (const [key, meaning] of countries) {
    if (key === 'china' || key === 'chinese') continue;
    if (primaryMap.has(key) || aliasMap.has(key)) continue;
    addToMap(referenceMap, key, meaning, 'r', COUNTRY_SOURCE, key);
  }

  for (const [key, bucket] of peopleAndAdjs) {
    if (key === 'china' || key === 'chinese') continue;
    const parts = [];
    if (bucket.persons.length > 0) parts.push(`n. ${bucket.persons.join('；')}`);
    if (bucket.adjs.length > 0) parts.push(`adj. ${bucket.adjs.join('；')}`);
    const meaning = parts.join('；');

    if (key === 'polish') {
      const existing = primaryMap.get('polish');
      if (existing !== undefined) {
        const merged = cleanMeaning(`${fullMeaningOf(existing)}；（Polish）${meaning}`);
        const extracted = extractPos(merged);
        existing.meaning = extracted.meaning;
        existing.pos = extracted.pos;
        existing.source = mergeSources(existing.source, COUNTRY_SOURCE);
      }
      continue;
    }
    if (primaryMap.has(key) || aliasMap.has(key)) continue;
    addToMap(referenceMap, key, meaning, 'r', COUNTRY_SOURCE, key);
  }

  return rowCount;
}

function parseClassifiedSection(sectionText, primaryMap) {
  let count = 0;
  for (const line of sectionText.split(/\r?\n/)) {
    if (!line.startsWith('- **')) continue;
    const re = /([A-Za-z]+)（([^）]+)）/g;
    let match = re.exec(line);
    while (match !== null) {
      count += 1;
      const rawWord = match[1];
      const cnMeaning = match[2].trim();
      const key = normalizeKey(rawWord);
      const existing = primaryMap.get(key);
      if (existing !== undefined) {
        const merged = cleanMeaning(`${fullMeaningOf(existing)}；（${rawWord}）${cnMeaning}`);
        const extracted = extractPos(merged);
        existing.meaning = extracted.meaning;
        existing.pos = extracted.pos;
        existing.source = mergeSources(existing.source, CLASSIFIED_SOURCE);
      } else {
        addToMap(primaryMap, key, cnMeaning, 'b', CLASSIFIED_SOURCE, rawWord);
      }
      match = re.exec(line);
    }
  }
  return count;
}

function main() {
  const md = readFileSync(srcFile, 'utf8');
  const sec3Idx = md.indexOf('## 三、');
  const sec4Idx = md.indexOf('## 四、');
  const sec5Idx = md.indexOf('## 五、');
  if (sec3Idx === -1 || sec4Idx === -1 || sec5Idx === -1) {
    throw new Error('Could not locate sections 三 / 四 / 五 in 3100.md');
  }

  const sec3 = md.slice(sec3Idx, sec4Idx);
  const sec4 = md.slice(sec4Idx, sec5Idx);
  const sec5 = md.slice(sec5Idx);

  const primaryMap = new Map();
  const aliasQueue = [];
  const mainRowCount = parseMainSection(sec3, primaryMap, aliasQueue);

  const aliasMap = new Map();
  for (const { key, entry } of aliasQueue) {
    addAlias(aliasMap, primaryMap, key, entry);
  }

  const referenceMap = new Map();
  const countryRowCount = parseCountrySection(sec4, primaryMap, aliasMap, referenceMap);
  const classifiedCount = parseClassifiedSection(sec5, primaryMap);

  const combined = new Map();
  for (const [k, v] of primaryMap) combined.set(k, v);
  for (const [k, v] of aliasMap) {
    if (!combined.has(k)) combined.set(k, v);
  }
  for (const [k, v] of referenceMap) {
    if (!combined.has(k)) combined.set(k, v);
  }

  const errors = [];
  if (mainRowCount !== 3099) {
    errors.push(`Expected 3099 main rows, got ${mainRowCount}`);
  }
  if (countryRowCount !== 56) {
    errors.push(`Expected 56 country rows, got ${countryRowCount}`);
  }
  if (classifiedCount !== 61) {
    errors.push(`Expected 61 classified words, got ${classifiedCount}`);
  }
  if (combined.size < 3250) {
    errors.push(`Expected at least 3250 total keys, got ${combined.size}`);
  }

  const sources = [];
  const sourceIndex = new Map();
  const getSourceId = (src) => {
    let idx = sourceIndex.get(src);
    if (idx === undefined) {
      idx = sources.length;
      sources.push(src);
      sourceIndex.set(src, idx);
    }
    return idx;
  };

  const sortedKeys = [...combined.keys()].sort();
  const entries = {};
  const levelCounts = { b: 0, c: 0, s: 0, r: 0 };

  for (const key of sortedKeys) {
    const entry = combined.get(key);
    if (entry.meaning.trim().length === 0 || !HAS_CJK.test(entry.meaning)) {
      errors.push(`Entry "${key}" missing valid Chinese meaning: ${JSON.stringify(entry.meaning)}`);
    }
    if (!VALID_LEVELS.has(entry.level)) {
      errors.push(`Entry "${key}" has invalid level: ${JSON.stringify(entry.level)}`);
    }
    const srcIdx = getSourceId(entry.source);
    if (!Number.isInteger(srcIdx) || srcIdx < 0 || srcIdx >= sources.length) {
      errors.push(`Entry "${key}" has invalid source index: ${srcIdx}`);
    }
    levelCounts[entry.level] = (levelCounts[entry.level] ?? 0) + 1;
    entries[key] = [entry.meaning, entry.level, srcIdx, entry.pos];
  }

  if (errors.length > 0) {
    console.error(`[build-curriculum-dict] FAILED (${errors.length} errors):`);
    for (const err of errors.slice(0, 40)) console.error(`  - ${err}`);
    process.exit(1);
  }

  const sourceLines = sources.map((s) => `    ${JSON.stringify(s)}`).join(',\n');
  const entryLines = sortedKeys
    .map((k) => `    ${JSON.stringify(k)}: ${JSON.stringify(entries[k])}`)
    .join(',\n');
  const jsonText = `{\n  "sources": [\n${sourceLines}\n  ],\n  "entries": {\n${entryLines}\n  }\n}\n`;

  writeFileSync(outFile, jsonText, 'utf8');
  console.log(
    `[build-curriculum-dict] main=${mainRowCount}, countries=${countryRowCount}, classified=${classifiedCount}, totalKeys=${sortedKeys.length}, levels=${JSON.stringify(levelCounts)}, sources=${sources.length}`,
  );
  console.log(`[build-curriculum-dict] wrote ${outFile}`);
}

main();
