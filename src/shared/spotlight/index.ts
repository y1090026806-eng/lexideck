/**
 * Public surface of the presenter / spotlight engine.
 *
 * `spotlight` is shared classroom infrastructure: the pure stepper state
 * machine, its React keyboard binding, anchor-quote matching and the
 * spotlight-aware paragraph. Blocks never re-implement any of this; they only
 * hand `StepTarget[]` to the stepper through their registry plugin.
 */
export { SpotlightParagraph, default } from './SpotlightParagraph';
export type { SpotlightParagraphProps } from './SpotlightParagraph';
export * from './anchor-matcher';
export * from './stepper';
export * from './usePresenterStepper';
