/**
 * Public entry point for the shared audio player (Task 07.1).
 *
 * `listening-sync` blocks, `EditAudioBinding` and page shells import from
 * `src/shared/audio-player`; internal modules are exported too so tests and
 * pure-logic consumers can use `validateSliceBounds` / `formatTime` directly.
 */
export * from './types';
export * from './slice-controller';
export * from './media-validation';
export * from './media-element';
export * from './audio-player-view';
export { MediaAssetProvider, useMediaAsset } from './MediaAssetProvider';
export type { MediaAssetProviderProps } from './MediaAssetProvider';
export { AudioPlayerBar } from './AudioPlayerBar';
export { AudioPlayerControls } from './AudioPlayerControls';
export type { AudioPlayerControlsProps } from './AudioPlayerControls';
export { AudioUnboundPanel } from './AudioUnboundPanel';
export type { AudioUnboundPanelProps } from './AudioUnboundPanel';
export { useAudioPlayer } from './use-audio-player';
export type { AudioPlayerModel, AudioPlayerOptions } from './use-audio-player';
export { useAudioAssetUrl } from './use-audio-asset-url';
export type { AudioAssetUrlState } from './use-audio-asset-url';
