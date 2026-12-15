import type { BlockOfType, BlockPlugin, BlockStepContext, StepTarget } from '../index';

/**
 * Shared real fixtures for the registry tests: two distinct `BlockType` plugins
 * with pure `getStepTargets` implementations and empty view components. No
 * mocking of the registry or of the plugin contract happens here.
 */
export const ReadingTeachView = () => null;
export const ReadingEditView = () => null;
export const ReadingPrintView = () => null;
export const WritingTeachView = () => null;
export const WritingEditView = () => null;
export const WritingPrintView = () => null;

export const readingBlock: BlockOfType<'reading_mcq'> = {
  id: 'reading-1',
  title: '阅读理解 A 篇',
  type: 'reading_mcq',
  structureNodes: [],
  keyExpressions: [],
  paragraphs: [
    {
      id: 'para-1',
      en: 'The library opens at nine.',
      anchors: [{ id: 'anchor-1', quote: 'opens at nine', questionId: 'q-1' }],
    },
  ],
  questions: [
    {
      id: 'q-1',
      number: '1',
      stem: 'When does the library open?',
      options: [
        { label: 'A', text: 'At nine.' },
        { label: 'B', text: 'At ten.' },
      ],
      answer: 'A',
      evidenceAnchorId: 'anchor-1',
      knowledgeTag: 'reading_detail',
      analysis: { whyCorrect: 'The text says nine.', distractors: [] },
    },
    {
      id: 'q-2',
      number: '2',
      stem: 'What is the passage mainly about?',
      options: [
        { label: 'A', text: 'A library.' },
        { label: 'B', text: 'A park.' },
      ],
      answer: 'A',
      knowledgeTag: 'reading_main_idea',
      analysis: {
        whyCorrect: 'It describes a library.',
        distractors: [{ label: 'B', reason: 'No park is mentioned.' }],
      },
    },
  ],
};

export const writingBlock: BlockOfType<'writing_lab'> = {
  id: 'writing-1',
  title: '应用文写作',
  type: 'writing_lab',
  structureNodes: [],
  keyExpressions: [],
  genre: 'applied',
  promptText: 'Write a letter of advice.',
  scaffoldingSteps: [
    { title: 'Opening', detail: 'State the purpose.' },
    { title: 'Body', detail: 'Give two suggestions.' },
  ],
  themeTags: [],
};

export const readingPlugin: BlockPlugin<'reading_mcq'> = {
  type: 'reading_mcq',
  displayName: '阅读理解',
  description: '阅读理解选择题',
  getStepTargets: (block, ctx) => {
    const targets: StepTarget[] = [];
    for (const question of block.questions) {
      if (ctx.onlyDifficult && ctx.questionResults[question.id]?.difficulty !== 'critical') {
        continue;
      }
      const paragraph = block.paragraphs.find((item) =>
        item.anchors.some((anchor) => anchor.id === question.evidenceAnchorId),
      );
      targets.push({
        questionId: question.id,
        questionNumber: question.number,
        evidenceAnchorId: question.evidenceAnchorId,
        paragraphId: paragraph?.id,
      });
    }
    return targets;
  },
  TeachView: ReadingTeachView,
  QuickEditView: ReadingEditView,
  PrintView: ReadingPrintView,
};

export const writingPlugin: BlockPlugin<'writing_lab'> = {
  type: 'writing_lab',
  displayName: '写作实验室',
  getStepTargets: (block) =>
    block.scaffoldingSteps.map((step, index) => ({
      questionId: `writing-step-${index + 1}`,
      questionNumber: step.title,
    })),
  TeachView: WritingTeachView,
  QuickEditView: WritingEditView,
  PrintView: WritingPrintView,
};

export const allQuestionsContext: BlockStepContext = { onlyDifficult: false, questionResults: {} };

export function captureError(action: () => void): unknown {
  try {
    action();
  } catch (error) {
    return error;
  }
  return undefined;
}
