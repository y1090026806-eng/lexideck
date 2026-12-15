import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const chunksDir = join(root, 'dict-chunks');
const outFile = join(root, 'src/core/services/dict/core-dict.json');

const CHUNK_RANGES = {
  'a-c.json': /^[a-c]/,
  'd-h.json': /^[d-h]/,
  'i-o.json': /^[i-o]/,
  'p-r.json': /^[p-r]/,
  's-z.json': /^[s-z]/,
};

const MIN_CHUNK_COUNTS = {
  'a-c.json': 180,
  'd-h.json': 180,
  'i-o.json': 170,
  'p-r.json': 170,
  's-z.json': 200,
};

const TOTAL_MIN = 850;

// Inflected / comparative forms that must be resolved by the lemmatizer, not
// stored as headwords. `people` is intentionally not listed: it is a lexical
// headword in its own right and a valid dictionary entry.
const BANNED_HEADS = new Set([
  'felt', 'went', 'gone', 'studies', 'studied', 'running', 'stopped', 'better',
  // `found` is a base verb (found-founded-founded, 建立/创办), not only the past of find.
  'best', 'worse', 'worst', 'left', 'children', 'feet', 'teeth', 'men',
  'women', 'mice', 'geese', 'taken', 'gave', 'given', 'saw', 'seen', 'came',
  'made', 'knew', 'known', 'bought', 'brought', 'taught', 'caught',
  'chose', 'chosen', 'spoke', 'spoken', 'broke', 'broken', 'drove', 'driven',
  'ate', 'eaten', 'fell', 'fallen', 'flew', 'flown', 'forgot', 'forgotten',
  'grew', 'grown', 'heard', 'hid', 'hidden', 'held', 'kept', 'led', 'lent',
  // `lay` is a base verb (lay-laid-laid, 放置/下蛋), not only the past of lie.
  'laid', 'lain', 'lost', 'meant', 'met', 'paid', 'rode', 'ridden', 'rang',
  'rung', 'rose', 'risen', 'ran', 'said', 'sold', 'sent', 'shook', 'shaken',
  'shone', 'shown', 'sang', 'sung', 'sank', 'sunk', 'sat', 'slept', 'spent',
  'stood', 'stole', 'stolen', 'swam', 'swum', 'told', 'threw', 'thrown',
  'understood', 'woke', 'woken', 'wore', 'worn', 'won', 'wrote', 'written',
  'was', 'were', 'been', 'being', 'did', 'done', 'does', 'had', 'has',
]);

const errors = [];
const warnings = [];
const required = JSON.parse(readFileSync(join(chunksDir, '00-required.json'), 'utf8'));
const merged = { ...required };
const sourceOf = new Map(Object.keys(required).map((key) => [key, '00-required.json']));

const files = readdirSync(chunksDir)
  .filter((name) => CHUNK_RANGES[name] !== undefined)
  .sort();

for (const name of Object.keys(CHUNK_RANGES)) {
  if (!files.includes(name)) errors.push(`missing chunk file: ${name}`);
}

for (const file of files) {
  const range = CHUNK_RANGES[file];
  const data = JSON.parse(readFileSync(join(chunksDir, file), 'utf8'));
  const count = Object.keys(data).length;
  if (count < MIN_CHUNK_COUNTS[file]) {
    errors.push(`${file}: only ${count} entries, expected at least ${MIN_CHUNK_COUNTS[file]}`);
  }
  for (const [key, entry] of Object.entries(data)) {
    if (!range.test(key)) {
      errors.push(`${file}: key "${key}" is outside the chunk letter range`);
    }
    if (sourceOf.has(key)) {
      errors.push(`${file}: duplicate key "${key}" (already in ${sourceOf.get(key)})`);
      continue;
    }
    sourceOf.set(key, file);
    merged[key] = entry;
  }
}

function hasCjk(text) {
  return /[\u3400-\u9fff]/.test(text);
}

for (const [key, entry] of Object.entries(merged)) {
  const where = sourceOf.get(key);
  if (!/^[a-z][a-z' -]*$/.test(key)) errors.push(`${where}: invalid key "${key}"`);
  if (BANNED_HEADS.has(key)) errors.push(`${where}: inflected form must not be a headword: "${key}"`);
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
    errors.push(`${where}: entry "${key}" must be an object`);
    continue;
  }
  if (entry.word !== key) errors.push(`${where}: "${key}".word must equal key (got ${JSON.stringify(entry.word)})`);
  if (typeof entry.phonetic !== 'string' || !/^\/.+\/$/.test(entry.phonetic)) {
    errors.push(`${where}: "${key}".phonetic must be a non-empty /.../ IPA string`);
  }
  if (typeof entry.pos !== 'string' || entry.pos.trim().length === 0) {
    errors.push(`${where}: "${key}".pos must be non-empty`);
  }
  if (typeof entry.meaning !== 'string' || entry.meaning.trim().length === 0 || !hasCjk(entry.meaning)) {
    errors.push(`${where}: "${key}".meaning must be non-empty Chinese`);
  }
  if (!Array.isArray(entry.collocations) || entry.collocations.length < 1 || entry.collocations.length > 3) {
    errors.push(`${where}: "${key}".collocations must contain 1–3 items`);
  } else if (entry.collocations.some((item) => typeof item !== 'string' || item.trim().length === 0)) {
    errors.push(`${where}: "${key}".collocations has an empty item`);
  }
  if (typeof entry.isFamiliarWordNewMeaning !== 'boolean') {
    errors.push(`${where}: "${key}".isFamiliarWordNewMeaning must be boolean`);
  }
}

for (const key of Object.keys(required)) {
  if (!(key in merged)) errors.push(`required key "${key}" missing from merged dictionary`);
}

if (Object.keys(merged).length < TOTAL_MIN) {
  errors.push(`merged dictionary only has ${Object.keys(merged).length} entries, expected at least ${TOTAL_MIN}`);
}

const byLetter = {};
for (const key of Object.keys(merged)) {
  const letter = key[0];
  byLetter[letter] = (byLetter[letter] ?? 0) + 1;
}

console.log(`chunk files: ${files.join(', ') || '(none)'}`);
console.log(`required: ${Object.keys(required).length}; total: ${Object.keys(merged).length}`);
console.log('by first letter:', JSON.stringify(byLetter));
if (warnings.length > 0) {
  console.log('warnings:');
  for (const warning of warnings) console.log(`  - ${warning}`);
}
if (errors.length > 0) {
  console.error(`ERRORS (${errors.length}):`);
  for (const error of errors.slice(0, 80)) console.error(`  - ${error}`);
  if (errors.length > 80) console.error(`  ... ${errors.length - 80} more`);
  process.exit(1);
}

const sorted = Object.fromEntries(Object.keys(merged).sort().map((key) => [key, merged[key]]));
writeFileSync(outFile, `${JSON.stringify(sorted, null, 2)}\n`, 'utf8');
console.log(`wrote ${outFile} (${Object.keys(sorted).length} entries)`);
