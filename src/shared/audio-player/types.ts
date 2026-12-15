/**
 * Public contracts for the shared audio player (Task 07).
 *
 * Kept in a dedicated type module so `listening-sync` and the audio provider
 * can be developed in parallel against one stable surface.
 */
import type { MediaAssetMeta } from '../../core/schema/media';

/** Upload limit for one local audio file (100 MB). */
export const MAX_AUDIO_BYTES = 100 * 1024 * 1024;

export const AUDIO_EXTENSIONS = ['.mp3', '.wav', '.m4a', '.ogg', '.aac', '.webm'] as const;

export const AUDIO_MIME_TYPES = [
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/ogg',
  'audio/aac',
  'audio/webm',
] as const;

/** Playback-rate cycle for the classroom audio bar. */
export const PLAYBACK_RATES = [0.8, 1.0, 1.25, 1.5] as const;
export type PlaybackRate = (typeof PLAYBACK_RATES)[number];

/** A validated slice range in seconds. */
export interface AudioSliceRange {
  label?: string;
  startSec: number;
  endSec: number;
}

/** Imperative controls exposed by `AudioPlayerBar` (via `ref`). */
export interface AudioPlayerHandle {
  /** Jump to `startSec`, play, and auto-pause/reset once `endSec` is reached. */
  playSlice: (startSec: number, endSec: number, label?: string) => void;
  play: () => void;
  pause: () => void;
  seek: (sec: number) => void;
  getCurrentTime: () => number;
}

export interface AudioPlayerBarProps {
  /** `Material.audioAssetId` / block-level `audioAssetId`; falsy shows the honest empty state. */
  audioAssetId?: string;
  /** Label of the currently focused segment, shown when no slice is active. */
  activeSegmentLabel?: string;
  /** Upload handler; when provided, the unbound state offers a local file picker. */
  onUpload?: (file: File) => void | Promise<void>;
  uploadBusy?: boolean;
  uploadError?: string | null;
  onTimeUpdate?: (currentSec: number) => void;
  onSliceEnd?: () => void;
  onRemove?: () => void;
  className?: string;
}

/**
 * Context value for `useMediaAsset()`. The provider is mounted once per page
 * (`TeachStagePage`, `IngestWorkbench`) and scoped to the active material.
 */
export interface MediaAssetContextValue {
  materialId: string;
  /** Validate + persist a local audio file into `media_assets`; returns the new asset id. */
  uploadAudio: (file: File) => Promise<string>;
  /** Resolve an asset id to a cached object URL; null when missing/foreign/deleted. */
  getAudioUrl: (assetId: string) => Promise<string | null>;
  /** Read JSON-safe metadata (fileName/size/mimeType) for an asset of this material. */
  getAudioMeta: (assetId: string) => Promise<MediaAssetMeta | null>;
  /** Revoke the object URL and delete the asset row from storage. */
  removeAudio: (assetId: string) => Promise<void>;
  /** Revoke every cached URL (also called on material switch and unmount). */
  revokeAll: () => void;
}
