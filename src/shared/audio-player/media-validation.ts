/**
 * Pure validation + naming helpers for local audio uploads (Task 07.1).
 *
 * Kept separate from `MediaAssetProvider` so the rules stay small, reusable
 * and directly testable: a file must be non-empty, at most 100 MB, carry an
 * allowed audio extension and either no MIME type or a known audio MIME type
 * compatible with that extension.
 *
 * Audio bytes never leave the browser and are never embedded in `Material`
 * JSON: only the returned `audio-...` asset id is stored on the material.
 */
import { AUDIO_EXTENSIONS, AUDIO_MIME_TYPES, MAX_AUDIO_BYTES } from './types';

export type AudioFileValidation = { ok: true } | { ok: false; message: string };

const MAX_AUDIO_MB = Math.round(MAX_AUDIO_BYTES / (1024 * 1024));

/** Human-readable list used in error messages. */
export const AUDIO_FORMATS_LABEL = 'MP3 / WAV / M4A / OGG / AAC / WEBM';

/**
 * Accepted MIME types per allowed extension. A declared MIME type is only
 * accepted when it is compatible with the file extension, so a renamed
 * non-audio file (e.g. `.mp3` with `text/plain`) or a cross-format mismatch is
 * rejected instead of being silently stored. The first entry is the canonical
 * MIME type used when `File.type` is empty.
 */
export const AUDIO_MIME_BY_EXTENSION: Readonly<Record<string, readonly string[]>> = {
  '.mp3': ['audio/mpeg', 'audio/mp3'],
  '.wav': ['audio/wav', 'audio/x-wav', 'audio/wave'],
  '.m4a': ['audio/mp4', 'audio/x-m4a', 'audio/m4a'],
  '.ogg': ['audio/ogg'],
  '.aac': ['audio/aac'],
  '.webm': ['audio/webm'],
};

/** Returns the lower-cased extension including the dot, or `''` when absent. */
export function getFileExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  if (dot <= 0 || dot === fileName.length - 1) {
    return '';
  }
  return fileName.slice(dot).toLowerCase();
}

export function isAllowedAudioExtension(fileName: string): boolean {
  const extension = getFileExtension(fileName);
  return extension !== '' && (AUDIO_EXTENSIONS as readonly string[]).includes(extension);
}

export function isAllowedAudioMimeType(mimeType: string): boolean {
  const normalized = mimeType.trim().toLowerCase();
  return normalized !== '' && (AUDIO_MIME_TYPES as readonly string[]).includes(normalized);
}

/** Canonical MIME type for an allowed extension (`application/octet-stream` otherwise). */
export function mimeTypeForFileName(fileName: string): string {
  return AUDIO_MIME_BY_EXTENSION[getFileExtension(fileName)]?.[0] ?? 'application/octet-stream';
}

/**
 * Whether a declared MIME type is compatible with the file extension. An empty
 * MIME type is always compatible (the extension is authoritative then); any
 * declared type must be in the extension's accepted list.
 */
export function isMimeCompatibleWithExtension(mimeType: string, fileName: string): boolean {
  const normalized = mimeType.trim().toLowerCase();
  if (normalized === '') {
    return true;
  }
  const allowed = AUDIO_MIME_BY_EXTENSION[getFileExtension(fileName)];
  return allowed !== undefined && allowed.includes(normalized);
}

/**
 * Resolves the MIME type persisted with the asset. Browsers sometimes report
 * an empty `File.type` for valid local audio, so fall back to the extension;
 * an explicitly declared type is preserved.
 */
export function resolveAudioMimeType(file: File): string {
  const declared = file.type.trim().toLowerCase();
  return declared !== '' ? declared : mimeTypeForFileName(file.name);
}

/**
 * Validates a local audio file before it is persisted.
 * Extension is mandatory; a non-empty MIME type must be a known audio type
 * compatible with that extension (so renamed or cross-format files are
 * rejected instead of being stored under a misleading type).
 */
export function validateAudioFile(file: File): AudioFileValidation {
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, message: '音频文件为空，请重新选择有效文件' };
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return { ok: false, message: `音频文件不能超过 ${MAX_AUDIO_MB} MB，请压缩后重试` };
  }
  if (!isAllowedAudioExtension(file.name)) {
    return { ok: false, message: `仅支持 ${AUDIO_FORMATS_LABEL} 音频文件，请重新选择` };
  }
  const mime = file.type.trim().toLowerCase();
  if (
    mime !== '' &&
    (!isAllowedAudioMimeType(mime) || !isMimeCompatibleWithExtension(mime, file.name))
  ) {
    return { ok: false, message: '音频文件类型不受支持或与扩展名不匹配，请选择有效的音频文件' };
  }
  return { ok: true };
}

/** Generates a collision-resistant asset id with the required `audio-` prefix. */
export function generateMediaAssetId(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi !== undefined && typeof cryptoApi.randomUUID === 'function') {
    return `audio-${cryptoApi.randomUUID()}`;
  }
  const random = Math.random().toString(36).slice(2, 10);
  return `audio-${Date.now().toString(36)}-${random}`;
}
