/**
 * Data wiring of the listening teach view: word lookups through the global
 * word engine (stem, plain transcript and evidence-highlighted transcript),
 * `定位原文` jumping to the owning segment, and difficulty-rating callbacks.
 */
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContextVocabItem } from '../../../core/schema/common';
import {
  lookupEvent,
  waitForEvents,
} from '../../../shared/word-engine/__tests__/harness';
import {
  buttonByTestId,
  createTeachHarness,
  disposeTeachHarnesses,
  installMediaPlaybackStubs,
  installObjectUrlStubs,
  renderTeachView,
  restoreObjectUrlStubs,
  wordToken,
  type TeachHarness,
} from './teach-harness';
import {
  CLASS_ID,
  MATERIAL_ID,
  Q1_EVIDENCE,
  SEG2_ID,
  SEG2_TRANSCRIPT,
  makeListeningBlock,
  spotlightOn,
} from './teach-fixtures';

let harness: TeachHarness;

beforeEach(() => {
  harness = createTeachHarness('teach-data');
  installMediaPlaybackStubs();
  installObjectUrlStubs();
});

afterEach(async () => {
  cleanup();
  restoreObjectUrlStubs();
  vi.restoreAllMocks();
  await disposeTeachHarnesses();
});

const LOOKUP_FILTER = {
  classId: CLASS_ID,
  materialId: MATERIAL_ID,
  type: 'WORD_LOOKUP',
} as const;

const CONTEXT_VOCAB: ContextVocabItem[] = [
  { word: 'library', lemma: 'library', contextMeaning: '图书馆', isFamiliarWordNewMeaning: false },
  { word: 'museum', lemma: 'museum', contextMeaning: '博物馆', isFamiliarWordNewMeaning: false },
];

describe('TeachView data wiring', () => {
  it('records a stem word lookup with the whole stem as its sentence', async () => {
    const block = makeListeningBlock();
    renderTeachView(harness.adapter, { block });

    fireEvent.click(wordToken(screen.getByTestId('stem-q1'), 'weekend'));
    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 1);
    const event = lookupEvent(events);
    expect(event.word).toBe('weekend');
    expect(event.sentence).toBe('Where is Tom going this weekend?');
    expect(event.blockId).toBe(block.id);
    expect(event.classId).toBe(CLASS_ID);
    expect(event.materialId).toBe(MATERIAL_ID);
  });

  it('records a transcript word lookup with the full original sentence', async () => {
    renderTeachView(harness.adapter, { block: makeListeningBlock() });

    const transcript = screen.getByTestId('listening-transcript');
    expect(transcript.querySelector('mark')).toBeNull();
    fireEvent.click(wordToken(transcript, 'library'));

    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 1);
    const event = lookupEvent(events);
    expect(event.word).toBe('library');
    expect(event.sentence).toBe('I plan to visit the city library with my sister.');
  });

  it('keeps the full sentence for a word clicked inside the evidence highlight', async () => {
    const block = makeListeningBlock();
    const { rerender } = renderTeachView(harness.adapter, { block });
    rerender({ spotlight: spotlightOn(block, 'q1', 'evidence') });

    const mark = screen.getByTestId('listening-evidence-mark');
    expect(mark.textContent).toBe(Q1_EVIDENCE);
    fireEvent.click(wordToken(mark, 'science'));

    const events = await waitForEvents(harness.adapter, LOOKUP_FILTER, 1);
    const event = lookupEvent(events);
    expect(event.word).toBe('science');
    expect(event.sentence).toBe('I will go to the science museum instead.');
  });

  it('applies material contextVocab marks through the shared ClickableText, including inside the highlight', () => {
    const block = makeListeningBlock();
    const { rerender } = renderTeachView(harness.adapter, { block }, { contextVocab: CONTEXT_VOCAB });

    const library = wordToken(screen.getByTestId('listening-transcript'), 'library');
    expect(library.dataset.contextVocab).toBe('true');
    expect(library.className).toContain('underline');

    rerender({ spotlight: spotlightOn(block, 'q1', 'evidence') });
    const mark = screen.getByTestId('listening-evidence-mark');
    const museum = wordToken(mark, 'museum');
    expect(museum.dataset.contextVocab).toBe('true');
    expect(museum.className).toContain('decoration-sky-400');
    // The highlight itself stays a <mark>; vocab styling is layered on the token, not a second mark.
    expect(mark.querySelectorAll('mark')).toHaveLength(0);
  });

  it('jumps the focused segment to the question owner when 定位原文 is clicked', () => {
    const block = makeListeningBlock();
    const onSpotlightJump = vi.fn();
    renderTeachView(harness.adapter, { block, onSpotlightJump });

    // Initially focused on the first segment (Text 1).
    expect(screen.getByTestId('listening-segment-panel')).toHaveAttribute(
      'data-segment-id',
      'seg-listening-1',
    );
    expect(screen.getByTestId('listening-segment-badge')).toHaveTextContent('00:00–00:12');

    fireEvent.click(buttonByTestId('listening-locate-q3'));

    expect(onSpotlightJump).toHaveBeenCalledWith('q3', 'evidence');
    expect(screen.getByTestId('listening-segment-panel')).toHaveAttribute(
      'data-segment-id',
      SEG2_ID,
    );
    expect(screen.getByTestId('listening-transcript')).toHaveTextContent(SEG2_TRANSCRIPT);
    expect(screen.getByTestId('listening-segment-badge')).toHaveTextContent('00:20–00:34');
    // The spotlight snapshot is still idle, so merely locating must not fabricate a highlight.
    expect(screen.queryByTestId('listening-evidence-mark')).toBeNull();
  });

  it('shows the current rating + accuracy badge and forwards rating clicks', () => {
    const onRateQuestion = vi.fn();
    const onSpotlightJump = vi.fn();
    renderTeachView(harness.adapter, {
      block: makeListeningBlock(),
      questionResults: { q1: { difficulty: 'critical', accuracyRate: 42.5 } },
      onRateQuestion,
      onSpotlightJump,
    });

    const card = screen.getByTestId('listening-question-q1');
    expect(within(card).getByTestId('knowledge-tag-q1')).toHaveTextContent('听力细节');
    const critical = within(card).getByTestId('difficulty-critical');
    expect(critical).toHaveAttribute('aria-pressed', 'true');
    expect(critical).toHaveAttribute('data-active', 'true');
    expect(within(card).getByTestId('difficulty-mastered')).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(within(card).getByTestId('accuracy-badge')).toHaveTextContent('正确率 42.5%');
    // q2 is unrated: no accuracy badge, no active difficulty button.
    const otherCard = screen.getByTestId('listening-question-q2');
    expect(within(otherCard).queryByTestId('accuracy-badge')).toBeNull();
    expect(within(otherCard).getByTestId('difficulty-warning')).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    fireEvent.click(within(card).getByTestId('difficulty-mastered'));
    expect(onRateQuestion).toHaveBeenCalledTimes(1);
    expect(onRateQuestion).toHaveBeenCalledWith('q1', '1', 'listening_detail', 'mastered');
    expect(onSpotlightJump).not.toHaveBeenCalled();
  });
});
