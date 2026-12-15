import { describe, expect, it } from 'vitest';
import { createBlockRegistry, type BlockPlugin } from '../index';
import { captureError, readingPlugin, writingPlugin } from './fixtures';

interface InvalidPluginCase {
  label: string;
  plugin: unknown;
  expected: RegExp;
}

/**
 * Malformed values a JavaScript caller (or a cast) could pass to `register`.
 * Each case has a distinct type or is checked before storage, so a fresh
 * registry holding `writingPlugin` must stay untouched.
 */
const invalidPluginCases: InvalidPluginCase[] = [
  { label: 'a null plugin', plugin: null, expected: /expected an object, received null/ },
  {
    label: 'a primitive plugin',
    plugin: 'reading_mcq',
    expected: /expected an object, received string/,
  },
  {
    label: 'an empty type',
    plugin: { ...readingPlugin, type: '' },
    expected: /"type" must be a non-empty string/,
  },
  {
    label: 'a blank type',
    plugin: { ...readingPlugin, type: '   ' },
    expected: /"type" must be a non-empty string/,
  },
  {
    label: 'a blank displayName',
    plugin: { ...readingPlugin, displayName: '  ' },
    expected: /"displayName" must be a non-empty string/,
  },
  {
    label: 'a non-string description',
    plugin: { ...readingPlugin, description: 42 },
    expected: /"description" must be a string/,
  },
  {
    label: 'a missing getStepTargets',
    plugin: { ...readingPlugin, getStepTargets: undefined },
    expected: /"getStepTargets" must be a function/,
  },
  {
    label: 'a missing TeachView',
    plugin: { ...readingPlugin, TeachView: undefined },
    expected: /"TeachView" must be a React component/,
  },
  {
    label: 'a missing QuickEditView',
    plugin: { ...readingPlugin, QuickEditView: undefined },
    expected: /"QuickEditView" must be a React component/,
  },
  {
    label: 'a missing PrintView',
    plugin: { ...readingPlugin, PrintView: undefined },
    expected: /"PrintView" must be a React component/,
  },
];

describe('BlockRegistry validation', () => {
  for (const { label, plugin, expected } of invalidPluginCases) {
    it(`rejects ${label} without polluting existing registrations`, () => {
      const registry = createBlockRegistry();
      registry.register(writingPlugin);
      const error = captureError(() => registry.register(plugin as BlockPlugin<'reading_mcq'>));

      expect(error).toBeInstanceOf(Error);
      expect(error instanceof Error ? error.message : '').toMatch(expected);
      expect(registry.list()).toEqual([writingPlugin]);
      expect(registry.has('reading_mcq')).toBe(false);
      expect(registry.get('reading_mcq')).toBeUndefined();
      expect(registry.get('writing_lab')).toBe(writingPlugin);
    });
  }
});
