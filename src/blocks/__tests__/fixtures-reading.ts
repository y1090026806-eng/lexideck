import { ReadingMcqBlockSchema } from '../../core/schema/material';
import { analysis, options } from './fixture-builders';

/**
 * Reading fixture with deliberate evidence coverage:
 * - q-1: `evidenceAnchorId` resolves by anchor id on p-1;
 * - q-2: `evidenceAnchorId` resolves by anchor id on p-2 (anchor has no questionId);
 * - q-3: no `evidenceAnchorId`, falls back to `anchor.questionId === 'q-3'` on p-3;
 * - q-4: no evidence at all.
 */
export const readingBlock = ReadingMcqBlockSchema.parse({
  id: 'reading-block-1',
  type: 'reading_mcq',
  title: '阅读理解 A 篇：The School Garden',
  subtitle: '校园菜园里的劳动课',
  structureNodes: [
    {
      label: '引入',
      summary: '学校开辟菜园作为劳动课程。',
      quote: 'Students at River High School plant vegetables every spring.',
    },
  ],
  keyExpressions: [{ en: 'take care of', zh: '照顾；照料', usage: 'take care of the garden' }],
  paragraphs: [
    {
      id: 'p-1',
      en: 'Students at River High School plant vegetables every spring. They take care of the garden after class.',
      zh: '河高中的学生每年春天都在校园菜园里种菜。',
      anchors: [{ id: 'anchor-q1', quote: 'plant vegetables every spring', questionId: 'q-1' }],
    },
    {
      id: 'p-2',
      en: 'They water the plants twice a week and record their growth in a notebook.',
      anchors: [{ id: 'anchor-q2', quote: 'water the plants twice a week' }],
    },
    {
      id: 'p-3',
      en: 'The project teaches them patience and team spirit.',
      anchors: [{ id: 'anchor-q3', quote: 'teaches them patience and team spirit', questionId: 'q-3' }],
    },
  ],
  questions: [
    {
      id: 'q-1',
      number: '1',
      stem: 'What do the students do every spring?',
      options: options(
        ['A', 'They plant vegetables in the school garden.'],
        ['B', 'They sell vegetables at the market.'],
        ['C', 'They visit a farm outside the city.'],
        ['D', 'They clean the school library.'],
      ),
      answer: 'A',
      evidenceAnchorId: 'anchor-q1',
      knowledgeTag: 'reading_detail',
      analysis: analysis(
        '第一段第一句直接说明学生每年春天在校园菜园种菜。',
        [{ label: 'B', reason: '文中没有提到在市场卖菜。' }],
        '细节题先定位题干关键词 every spring。',
      ),
    },
    {
      id: 'q-2',
      number: '2',
      stem: 'How often do the students water the plants?',
      options: options(
        ['A', 'Once a week.'],
        ['B', 'Twice a week.'],
        ['C', 'Every day.'],
        ['D', 'Every month.'],
      ),
      answer: 'B',
      evidenceAnchorId: 'anchor-q2',
      knowledgeTag: 'reading_detail',
      analysis: analysis('第二段第一句提到 twice a week。', [
        { label: 'A', reason: '原文是 twice a week，不是 once a week。' },
      ]),
    },
    {
      id: 'q-3',
      number: '3',
      stem: 'What does the school garden project teach the students?',
      options: options(
        ['A', 'Patience and team spirit.'],
        ['B', 'Cooking and shopping.'],
        ['C', 'Drawing and singing.'],
        ['D', 'Reading and writing.'],
      ),
      answer: 'A',
      knowledgeTag: 'reading_main_idea',
      analysis: analysis('第三段说明项目教会学生耐心和团队精神。', [], '主旨题关注结尾段的总结句。'),
    },
    {
      id: 'q-4',
      number: '4',
      stem: 'Which word best describes the students?',
      options: options(
        ['A', 'Lazy.'],
        ['B', 'Careless.'],
        ['C', 'Hard-working.'],
        ['D', 'Shy.'],
      ),
      answer: 'C',
      knowledgeTag: 'reading_inference',
      analysis: analysis('学生坚持照料菜园并记录生长过程，说明他们勤奋。', [
        { label: 'B', reason: '他们认真记录，并不粗心。' },
      ]),
    },
  ],
});
