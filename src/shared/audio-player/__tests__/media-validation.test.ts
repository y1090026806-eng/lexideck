import { describe, expect, it } from 'vitest';
import {
  AUDIO_FORMATS_LABEL,
  AUDIO_MIME_BY_EXTENSION,
  generateMediaAssetId,
  getFileExtension,
  isAllowedAudioExtension,
  isAllowedAudioMimeType,
  isMimeCompatibleWithExtension,
  mimeTypeForFileName,
  resolveAudioMimeType,
  validateAudioFile,
} from '../media-validation';
import { AUDIO_EXTENSIONS, AUDIO_MIME_TYPES, MAX_AUDIO_BYTES } from '../types';

/** Creates a File whose reported size is overridden (no huge allocation). */
function fileWithSize(name: string, type: string, size: number): File {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { configurable: true, value: size });
  return file;
}

describe('extension / MIME helpers', () => {
  it('extracts lower-cased extensions and rejects names without one', () => {
    expect(getFileExtension('lecture.MP3')).toBe('.mp3');
    expect(getFileExtension('dir.with.dots/part1.wav')).toBe('.wav');
    expect(getFileExtension('noext')).toBe('');
    expect(getFileExtension('.hidden')).toBe('');
    expect(getFileExtension('trailing.')).toBe('');
  });

  it('recognizes exactly the allowed audio extensions', () => {
    for (const extension of AUDIO_EXTENSIONS) {
      expect(isAllowedAudioExtension(`clip${extension}`)).toBe(true);
      expect(isAllowedAudioExtension(`clip${extension.toUpperCase()}`)).toBe(true);
    }
    expect(isAllowedAudioExtension('clip.txt')).toBe(false);
    expect(isAllowedAudioExtension('clip.mp3.exe')).toBe(false);
    expect(isAllowedAudioExtension('clip')).toBe(false);
  });

  it('recognizes known audio MIME types (case-insensitive, trimmed)', () => {
    for (const mime of AUDIO_MIME_TYPES) {
      expect(isAllowedAudioMimeType(mime)).toBe(true);
    }
    expect(isAllowedAudioMimeType('AUDIO/MPEG')).toBe(true);
    expect(isAllowedAudioMimeType('  audio/ogg  ')).toBe(true);
    expect(isAllowedAudioMimeType('')).toBe(false);
    expect(isAllowedAudioMimeType('video/mp4')).toBe(false);
    expect(isAllowedAudioMimeType('text/plain')).toBe(false);
  });

  it('derives canonical MIME types from the extension', () => {
    expect(mimeTypeForFileName('a.mp3')).toBe('audio/mpeg');
    expect(mimeTypeForFileName('a.wav')).toBe('audio/wav');
    expect(mimeTypeForFileName('a.m4a')).toBe('audio/mp4');
    expect(mimeTypeForFileName('a.ogg')).toBe('audio/ogg');
    expect(mimeTypeForFileName('a.aac')).toBe('audio/aac');
    expect(mimeTypeForFileName('a.webm')).toBe('audio/webm');
    expect(mimeTypeForFileName('a.txt')).toBe('application/octet-stream');
  });

  it('keeps a declared MIME type and falls back to the extension when empty', () => {
    expect(resolveAudioMimeType(new File(['x'], 'a.mp3', { type: 'audio/mpeg' }))).toBe(
      'audio/mpeg',
    );
    expect(resolveAudioMimeType(new File(['x'], 'a.mp3', { type: '' }))).toBe('audio/mpeg');
    expect(resolveAudioMimeType(new File(['x'], 'a.M4A', { type: '   ' }))).toBe('audio/mp4');
  });
});

describe('MIME / extension compatibility', () => {
  it('maps every allowed extension to its accepted MIME types', () => {
    expect(Object.keys(AUDIO_MIME_BY_EXTENSION).sort()).toEqual([...AUDIO_EXTENSIONS].sort());
    for (const extension of AUDIO_EXTENSIONS) {
      const allowed = AUDIO_MIME_BY_EXTENSION[extension];
      expect(allowed).toBeDefined();
      for (const mime of allowed ?? []) {
        expect(isAllowedAudioMimeType(mime)).toBe(true);
        expect(isMimeCompatibleWithExtension(mime, `clip${extension}`)).toBe(true);
      }
    }
  });

  it('treats an empty MIME type as compatible (extension is authoritative)', () => {
    expect(isMimeCompatibleWithExtension('', 'clip.mp3')).toBe(true);
    expect(isMimeCompatibleWithExtension('   ', 'clip.wav')).toBe(true);
  });

  it('rejects cross-format mismatches and non-audio MIME types', () => {
    expect(isMimeCompatibleWithExtension('audio/ogg', 'clip.mp3')).toBe(false);
    expect(isMimeCompatibleWithExtension('audio/mpeg', 'clip.wav')).toBe(false);
    expect(isMimeCompatibleWithExtension('audio/webm', 'clip.ogg')).toBe(false);
    expect(isMimeCompatibleWithExtension('text/plain', 'clip.mp3')).toBe(false);
    expect(isMimeCompatibleWithExtension('audio/mpeg', 'clip.txt')).toBe(false);
  });

  it('accepts common MIME aliases for the same container', () => {
    expect(isMimeCompatibleWithExtension('audio/mp3', 'clip.mp3')).toBe(true);
    expect(isMimeCompatibleWithExtension('audio/x-wav', 'clip.wav')).toBe(true);
    expect(isMimeCompatibleWithExtension('audio/x-m4a', 'clip.m4a')).toBe(true);
  });
});

describe('validateAudioFile', () => {
  it('accepts a valid MP3 with a matching MIME type', () => {
    expect(validateAudioFile(new File(['id3-bytes'], 'lecture.mp3', { type: 'audio/mpeg' }))).toEqual(
      { ok: true },
    );
  });

  it.each(AUDIO_EXTENSIONS.map((extension) => [extension, mimeTypeForFileName(`clip${extension}`)] as const))(
    'accepts %s with its canonical MIME type (%s)',
    (extension, mime) => {
      expect(validateAudioFile(new File(['audio'], `clip${extension}`, { type: mime }))).toEqual(
        { ok: true },
      );
    },
  );

  it('accepts an empty MIME type when the extension is allowed', () => {
    expect(validateAudioFile(new File(['audio'], 'lecture.mp3', { type: '' }))).toEqual({
      ok: true,
    });
  });

  it('accepts a file at exactly the size limit and rejects one byte more', () => {
    expect(validateAudioFile(fileWithSize('at-limit.mp3', 'audio/mpeg', MAX_AUDIO_BYTES))).toEqual({
      ok: true,
    });
    const tooBig = validateAudioFile(
      fileWithSize('too-big.mp3', 'audio/mpeg', MAX_AUDIO_BYTES + 1),
    );
    expect(tooBig.ok).toBe(false);
    if (!tooBig.ok) {
      expect(tooBig.message).toContain('100 MB');
    }
  });

  it('rejects an empty file before looking at its type', () => {
    const result = validateAudioFile(new File([], 'empty.mp3', { type: 'audio/mpeg' }));
    expect(result).toEqual({ ok: false, message: '音频文件为空，请重新选择有效文件' });
  });

  it('rejects disallowed and missing extensions', () => {
    for (const name of ['notes.txt', 'recording', 'archive.mp3.zip']) {
      const result = validateAudioFile(new File(['data'], name, { type: 'audio/mpeg' }));
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.message).toContain('仅支持');
        expect(result.message).toContain(AUDIO_FORMATS_LABEL);
      }
    }
  });

  it('rejects unknown, generic and non-audio MIME types', () => {
    for (const type of ['text/plain', 'video/mp4', 'application/octet-stream', 'application/pdf']) {
      const result = validateAudioFile(new File(['data'], 'lecture.mp3', { type }));
      expect(result).toEqual({
        ok: false,
        message: '音频文件类型不受支持或与扩展名不匹配，请选择有效的音频文件',
      });
    }
  });

  it('rejects a MIME type that contradicts the extension', () => {
    const cases: ReadonlyArray<readonly [string, string]> = [
      ['lecture.mp3', 'audio/ogg'],
      ['lecture.wav', 'audio/mpeg'],
      ['lecture.ogg', 'audio/webm'],
      ['lecture.m4a', 'audio/mpeg'],
      ['lecture.aac', 'audio/mp4'],
      ['lecture.webm', 'audio/wav'],
    ];
    for (const [name, type] of cases) {
      const result = validateAudioFile(new File(['data'], name, { type }));
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.message).toBe('音频文件类型不受支持或与扩展名不匹配，请选择有效的音频文件');
      }
    }
  });
});

describe('generateMediaAssetId', () => {
  it('returns unique ids with the required audio- prefix', () => {
    const ids = new Set<string>();
    for (let index = 0; index < 50; index += 1) {
      const id = generateMediaAssetId();
      expect(id.startsWith('audio-')).toBe(true);
      expect(id).toMatch(/^audio-[a-z0-9-]+$/);
      expect(id.length).toBeGreaterThan('audio-'.length);
      ids.add(id);
    }
    expect(ids.size).toBe(50);
  });
});
