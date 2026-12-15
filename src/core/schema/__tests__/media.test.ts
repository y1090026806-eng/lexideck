import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import {
  CURRENT_SCHEMA_VERSION, MediaAssetMetaSchema, MediaAssetSchema, isBlobLike,
  mediaAssetFromMeta, mediaAssetToMeta, type MediaAssetMeta,
} from '../index';

const T = 1_700_000_000_000;
const BYTES = new Uint8Array([0x49, 0x44, 0x33, 0x04]);
const blob = new Blob([BYTES], { type: 'audio/mpeg' });
const base = { id: 'a1', materialId: 'm1', fileName: 'listening-1.mp3', mimeType: 'audio/mpeg', createdAt: T };
const meta: MediaAssetMeta = { schemaVersion: 1, ...base, size: BYTES.byteLength };

describe('isBlobLike：Blob/File 结构边界', () => {
  it('接受真实 Blob/File；拒绝原始值、普通对象、伪 tag 形状与 Object.create(Blob.prototype)', () => {
    expect(isBlobLike(blob)).toBe(true);
    expect(isBlobLike(new File(['abc'], 'clip.mp3', { type: 'audio/mpeg' }))).toBe(true);
    const fakeTag = (tag: string, shape: Record<string, unknown>) => ({ [Symbol.toStringTag]: tag, ...shape });
    const invalid: Array<[string, unknown]> = [
      ['undefined', undefined], ['null', null], ['字符串', 'blob'], ['数字', 42], ['布尔', true],
      ['数组', []], ['空对象', {}], ['Uint8Array', new Uint8Array([1, 2])], ['ArrayBuffer', new ArrayBuffer(4)],
      ['无 tag 的 Blob 形状', { size: 4, type: 'audio/mpeg', slice: () => blob }],
      ['伪 Blob tag', fakeTag('Blob', { size: 2, type: 'text/plain', slice: () => blob })],
      ['伪 File tag', fakeTag('File', { size: 2, type: 'text/plain', slice: () => blob })],
      ['缺 slice', fakeTag('Blob', { size: 2, type: 'text/plain' })],
      ['slice 非函数', fakeTag('Blob', { size: 2, type: 'text/plain', slice: 1 })],
      ['size 非数字', fakeTag('Blob', { size: '2', type: 'text/plain', slice: () => blob })],
      ['type 非字符串', fakeTag('Blob', { size: 2, type: 3, slice: () => blob })],
      ['错误 tag', fakeTag('ArrayBuffer', { size: 2, type: 'text/plain', slice: () => blob })],
      ['Object.create(Blob.prototype)', Object.create(Blob.prototype)],
    ];
    for (const [name, value] of invalid) expect(isBlobLike(value), name).toBe(false);
  });
});

describe('MediaAssetMetaSchema：JSON 元数据', () => {
  it('缺省 schemaVersion=CURRENT_SCHEMA_VERSION，接受 size=0 且输出键集合精确', () => {
    const parsed = MediaAssetMetaSchema.parse({ ...base, size: 0 });
    expect(parsed).toEqual({ schemaVersion: 1, ...base, size: 0 });
    expect(parsed.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(Object.keys(parsed).sort()).toEqual(['createdAt', 'fileName', 'id', 'materialId', 'mimeType', 'schemaVersion', 'size']);
    expect(MediaAssetMetaSchema.parse({ ...meta, schemaVersion: 7 }).schemaVersion).toBe(7);
  });

  it('size 接受非负整数（含 0 与大整数）', () => {
    for (const size of [0, 1, 4, 2_147_483_647]) {
      expect(MediaAssetMetaSchema.safeParse({ ...base, size }).success, `size=${size}`).toBe(true);
    }
  });

  it.each([
    ['size 缺失', base, ['size']], ['size undefined', { ...base, size: undefined }, ['size']],
    ['size 负数', { ...base, size: -1 }, ['size']], ['size 浮点', { ...base, size: 1.5 }, ['size']],
    ['size NaN', { ...base, size: Number.NaN }, ['size']], ['size Infinity', { ...base, size: Number.POSITIVE_INFINITY }, ['size']],
    ['size 字符串', { ...base, size: '4' }, ['size']], ['size null', { ...base, size: null }, ['size']],
    ['缺 id', { ...base, id: undefined, size: 4 }, ['id']],
    ['缺 materialId', { ...base, materialId: undefined, size: 4 }, ['materialId']],
    ['缺 fileName', { ...base, fileName: undefined, size: 4 }, ['fileName']],
    ['缺 mimeType', { ...base, mimeType: undefined, size: 4 }, ['mimeType']],
    ['缺 createdAt', { ...base, createdAt: undefined, size: 4 }, ['createdAt']],
    ['fileName 非字符串', { ...base, fileName: 7, size: 4 }, ['fileName']],
    ['createdAt 非数字', { ...base, createdAt: '1700', size: 4 }, ['createdAt']],
  ] as Array<[string, unknown, Array<string | number>]>)('拒绝非法元数据：%s（定位 %j）', (_name, value, path) => {
    const res = MediaAssetMetaSchema.safeParse(value);
    expect(res.success).toBe(false);
    if (!res.success) expect(res.error.issues[0]?.path).toEqual(path);
  });

  it('只输出 JSON 元数据：blob 与未知键全部剥离', () => {
    const res = MediaAssetMetaSchema.safeParse({ ...meta, blob, extra: 'x', nested: { a: 1 } });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data).toEqual(meta);
      expect(Object.keys(res.data).sort()).toEqual(['createdAt', 'fileName', 'id', 'materialId', 'mimeType', 'schemaVersion', 'size']);
      expect('blob' in res.data).toBe(false);
      expect('extra' in res.data).toBe(false);
      expect('nested' in res.data).toBe(false);
    }
  });
});

describe('MediaAssetSchema：运行时记录（含 Blob）', () => {
  it('真实 Blob 记录通过：默认 schemaVersion、blob 引用保留、缺省 size 不输出', () => {
    const parsed = MediaAssetSchema.parse({ ...base, blob });
    expect(parsed.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(parsed).toEqual({ schemaVersion: 1, ...base, blob });
    expect(parsed.blob).toBe(blob);
    expect(parsed.blob.size).toBe(BYTES.byteLength);
    expect(parsed.blob.type).toBe('audio/mpeg');
    expect('size' in parsed).toBe(false);
    expect(Object.keys(parsed).sort()).toEqual(['blob', 'createdAt', 'fileName', 'id', 'materialId', 'mimeType', 'schemaVersion']);
  });

  it('接受显式 size、File 与零字节 Blob', () => {
    const sized = MediaAssetSchema.parse({ ...base, size: BYTES.byteLength, blob });
    expect(sized.size).toBe(BYTES.byteLength);
    const zero = new Blob([], { type: 'audio/mpeg' });
    expect(MediaAssetSchema.parse({ ...base, size: 0, blob: zero }).size).toBe(0);
    const file = new File(['abc'], 'clip.mp3', { type: 'audio/mpeg' });
    const parsedFile = MediaAssetSchema.parse({ ...base, blob: file });
    expect(parsedFile.blob).toBe(file);
    expect(parsedFile.blob.size).toBe(3);
    expect(isBlobLike(parsedFile.blob)).toBe(true);
    expect('size' in parsedFile).toBe(false);
  });

  it.each([
    ['缺 id', { ...base, id: undefined, blob }, ['id']],
    ['缺 materialId', { ...base, materialId: undefined, blob }, ['materialId']],
    ['缺 fileName', { ...base, fileName: undefined, blob }, ['fileName']],
    ['缺 mimeType', { ...base, mimeType: undefined, blob }, ['mimeType']],
    ['缺 createdAt', { ...base, createdAt: undefined, blob }, ['createdAt']],
    ['mimeType 非字符串', { ...base, mimeType: null, blob }, ['mimeType']],
    ['createdAt 非数字', { ...base, createdAt: '1700', blob }, ['createdAt']],
    ['size 负数', { ...base, size: -1, blob }, ['size']],
    ['size 浮点', { ...base, size: 1.5, blob }, ['size']],
    ['size 字符串', { ...base, size: '4', blob }, ['size']],
  ] as Array<[string, unknown, Array<string | number>]>)('元数据字段类型/size 非法时拒绝并定位字段：%s', (_name, value, path) => {
    const res = MediaAssetSchema.safeParse(value);
    expect(res.success).toBe(false);
    if (!res.success) expect(res.error.issues[0]?.path).toEqual(path);
  });

  it('非法 blob 一律以 Expected a Blob 拒绝在 blob 字段，缺 blob 键同样拒绝', () => {
    const invalid: Array<[string, unknown]> = [
      ['字符串', 'not-a-blob'], ['null', null], ['undefined', undefined], ['空对象', {}], ['数组', []],
      ['数字', 42], ['无 tag 的 Blob 形状', { size: 4, type: 'audio/mpeg', slice: () => blob }],
      ['伪 Blob tag', { [Symbol.toStringTag]: 'Blob', size: 4, type: 'audio/mpeg', slice: () => blob }],
      ['缺 slice 的 tag 对象', { [Symbol.toStringTag]: 'Blob', size: 4, type: 'audio/mpeg' }],
      ['Uint8Array', new Uint8Array([1, 2, 3])],
    ];
    for (const [name, value] of invalid) {
      const res = MediaAssetSchema.safeParse({ ...base, blob: value });
      expect(res.success, name).toBe(false);
      if (!res.success) {
        expect(res.error.issues[0]?.path, name).toEqual(['blob']);
        expect(res.error.issues[0]?.message, name).toBe('Expected a Blob');
      }
    }
    const absent = MediaAssetSchema.safeParse(base);
    expect(absent.success).toBe(false);
    if (!absent.success) {
      expect(absent.error).toBeInstanceOf(ZodError);
      expect([absent.error.issues[0]?.path, absent.error.issues[0]?.message]).toEqual([['blob'], 'Expected a Blob']);
    }
  });
});

describe('mediaAssetToMeta / mediaAssetFromMeta：往返与派生 size', () => {
  it('toMeta 以 blob.size 为权威 size（忽略记录中过期的 size），且不含 blob', () => {
    const staleAsset = MediaAssetSchema.parse({ ...base, size: 999, blob });
    const derived = mediaAssetToMeta(staleAsset);
    expect(staleAsset.size).toBe(999);
    expect(derived).toEqual(meta);
    expect(derived.size).toBe(blob.size);
    expect(derived.size).toBe(BYTES.byteLength);
    expect(MediaAssetMetaSchema.safeParse(derived).success).toBe(true);
    expect(MediaAssetMetaSchema.parse(derived)).toEqual(derived);
    expect(Object.keys(derived).sort()).toEqual(['createdAt', 'fileName', 'id', 'materialId', 'mimeType', 'schemaVersion', 'size']);
    expect('blob' in derived).toBe(false);
  });

  it('meta + blob 往返保持一致，blob 引用保留，输出键精确；fromMeta 拒绝非 Blob', () => {
    const restored = mediaAssetFromMeta(meta, blob);
    expect(restored).toEqual({ ...meta, blob });
    expect(restored.blob).toBe(blob);
    expect(restored.blob.size).toBe(restored.size);
    expect(Object.keys(restored).sort()).toEqual(['blob', 'createdAt', 'fileName', 'id', 'materialId', 'mimeType', 'schemaVersion', 'size']);
    expect(MediaAssetSchema.safeParse(restored).success).toBe(true);
    expect(mediaAssetToMeta(restored)).toEqual(meta);
    expect(mediaAssetFromMeta(mediaAssetToMeta(restored), restored.blob)).toEqual(restored);
    const snapshot = { ...meta };
    expect(() => mediaAssetFromMeta(meta, 'not-a-blob' as unknown as Blob)).toThrow(ZodError);
    expect(meta).toEqual(snapshot);
    expect(mediaAssetFromMeta(meta, new Blob(['x'], { type: 'audio/mpeg' })).blob.size).toBe(1);
  });
});
