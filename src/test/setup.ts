import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';

/**
 * Vitest runs the unit tests in jsdom. jsdom's Blob is not structured-cloneable
 * the way browsers clone it: `structuredClone(new Blob(...))` produces `{}` and
 * `fake-indexeddb` therefore loses the bytes. Node's Blob works natively, so
 * this shim only patches the jsdom environment and leaves Node/real browsers
 * untouched.
 *
 * Two gaps are bridged here:
 * 1. `structuredClone` recognises jsdom Blobs/File objects, extracts their
 *    internal bytes into a plain envelope, and rehydrates them after cloning.
 * 2. jsdom's Blob prototype lacks `text()` / `arrayBuffer()` (and modern
 *    helpers), which tests commonly use to assert stored bytes.
 */
const BLOB_MARKER = '__lexideck_blob_envelope__';

interface BlobEnvelope {
  [BLOB_MARKER]: true;
  type: string;
  bytes: Uint8Array;
  name?: string;
  lastModified?: number;
}

function blobTag(value: object): string {
  return Object.prototype.toString.call(value);
}

function isBlobOrFile(value: object): boolean {
  const tag = blobTag(value);
  return tag === '[object Blob]' || tag === '[object File]';
}

/**
 * Extracts bytes from jsdom's internal Blob implementation. Node/browser Blobs
 * do not expose a `_buffer` on their own symbol properties and return null.
 */
function readJsdomBlobBytes(blob: object): Uint8Array | null {
  for (const symbol of Object.getOwnPropertySymbols(blob)) {
    const impl = (blob as Record<symbol, unknown>)[symbol];
    if (typeof impl !== 'object' || impl === null) {
      continue;
    }
    const buffer = (impl as { _buffer?: unknown })._buffer;
    // `ArrayBuffer.isView` is realm-safe; jsdom and Node can disagree on
    // `instanceof Uint8Array` for the same underlying Buffer.
    if (ArrayBuffer.isView(buffer)) {
      return new Uint8Array(
        buffer.buffer,
        buffer.byteOffset,
        buffer.byteLength,
      );
    }
    if (
      buffer instanceof ArrayBuffer ||
      Object.prototype.toString.call(buffer) === '[object ArrayBuffer]'
    ) {
      return new Uint8Array(buffer as ArrayBuffer);
    }
  }
  return null;
}

function decodeUtf8(bytes: Uint8Array): string {
  if (typeof TextDecoder === 'function') {
    return new TextDecoder().decode(bytes);
  }
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return binary;
}

function isPlainObject(value: object): value is Record<string, unknown> {
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isBlobEnvelope(value: unknown): value is BlobEnvelope {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    record[BLOB_MARKER] === true &&
    typeof record.type === 'string' &&
    ArrayBuffer.isView(record.bytes)
  );
}

function prepareForClone(
  value: unknown,
  seen: WeakMap<object, unknown>,
): unknown {
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  if (isBlobOrFile(value)) {
    const bytes = readJsdomBlobBytes(value);
    if (bytes) {
      const envelope: BlobEnvelope = {
        [BLOB_MARKER]: true,
        type: (value as Blob).type,
        bytes: bytes.slice(),
      };
      if (blobTag(value) === '[object File]') {
        const file = value as File;
        envelope.name = file.name;
        envelope.lastModified = file.lastModified;
      }
      return envelope;
    }
    return value;
  }
  const existing = seen.get(value);
  if (existing !== undefined) {
    return existing;
  }
  if (Array.isArray(value)) {
    const result: unknown[] = [];
    seen.set(value, result);
    for (const item of value) {
      result.push(prepareForClone(item, seen));
    }
    return result;
  }
  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    seen.set(value, result);
    for (const [key, item] of Object.entries(value)) {
      result[key] = prepareForClone(item, seen);
    }
    return result;
  }
  return value;
}

function rehydrateAfterClone(
  value: unknown,
  seen: WeakMap<object, unknown>,
): unknown {
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  if (isBlobEnvelope(value)) {
    const view = value.bytes as unknown as ArrayBufferView;
    // Copy into a fresh ArrayBuffer-backed view: `BlobPart` does not accept
    // views whose buffer may be a SharedArrayBuffer.
    const bytes = new Uint8Array(view.byteLength);
    bytes.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
    if (typeof value.name === 'string' && typeof File === 'function') {
      return new File([bytes], value.name, {
        type: value.type,
        lastModified: value.lastModified ?? Date.now(),
      });
    }
    return new Blob([bytes], { type: value.type });
  }
  const existing = seen.get(value);
  if (existing !== undefined) {
    return existing;
  }
  if (Array.isArray(value)) {
    const result: unknown[] = [];
    seen.set(value, result);
    for (const item of value) {
      result.push(rehydrateAfterClone(item, seen));
    }
    return result;
  }
  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    seen.set(value, result);
    for (const [key, item] of Object.entries(value)) {
      result[key] = rehydrateAfterClone(item, seen);
    }
    return result;
  }
  return value;
}

function patchJsdomBlobPrototype(): void {
  if (typeof Blob === 'undefined') {
    return;
  }
  const prototype = Blob.prototype as Blob & {
    text?: unknown;
    arrayBuffer?: unknown;
  };
  if (typeof prototype.text !== 'function') {
    Object.defineProperty(prototype, 'text', {
      configurable: true,
      writable: true,
      value: function text(this: Blob): Promise<string> {
        const bytes = readJsdomBlobBytes(this) ?? new Uint8Array(0);
        return Promise.resolve(decodeUtf8(bytes));
      },
    });
  }
  if (typeof prototype.arrayBuffer !== 'function') {
    Object.defineProperty(prototype, 'arrayBuffer', {
      configurable: true,
      writable: true,
      value: function arrayBuffer(this: Blob): Promise<ArrayBuffer> {
        const bytes = readJsdomBlobBytes(this) ?? new Uint8Array(0);
        return Promise.resolve(bytes.slice().buffer);
      },
    });
  }
}

function installJsdomCompat(): void {
  if (typeof window === 'undefined') {
    return;
  }
  patchJsdomBlobPrototype();
  if (typeof structuredClone !== 'function') {
    return;
  }
  const nativeStructuredClone = structuredClone;
  const shim = <T>(
    value: T,
    options?: Parameters<typeof structuredClone>[1],
  ): T => {
    const prepared = prepareForClone(value, new WeakMap());
    const cloned = nativeStructuredClone(prepared, options);
    return rehydrateAfterClone(cloned, new WeakMap()) as T;
  };
  Object.defineProperty(globalThis, 'structuredClone', {
    configurable: true,
    writable: true,
    value: shim,
  });
}

installJsdomCompat();
