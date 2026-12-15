import { GapMatchingBlockSchema } from '../../core/schema/material';
import { options } from './fixture-builders';

export const GAP_P1 =
  'However, the benefits of reading are clear. {{36}} Many students still prefer screens.';
export const GAP_P2 =
  'In addition, teachers report better focus. {{37}} Therefore, the school keeps a quiet reading hour. {{38}} Some classes even start a book club. {{39}}';
export const GAP_OPTION_C = 'Reading aloud helps students remember new words.';
export const GAP_OPTION_F = 'As a result, the library is open every afternoon.';
export const GAP_OPTION_G = 'They also invite parents to join the reading night.';

/** Seven-out-of-five fixture: gaps 36-39, unrated gap-4, answers C/E/F/G. */
export const gapBlock = GapMatchingBlockSchema.parse({
  id: 'gap-block-1',
  type: 'gap_matching',
  title: '七选五专项练习',
  subtitle: 'Reading habits',
  structureNodes: [{ label: '总—分', summary: '先总述阅读好处，再分述课堂做法' }],
  keyExpressions: [{ en: 'in addition', zh: '此外', usage: '递进' }],
  paragraphs: [
    { id: 'p1', en: GAP_P1, zh: '然而，阅读的好处显而易见。……许多学生仍然更喜欢屏幕。' },
    { id: 'p2', en: GAP_P2, zh: '此外，老师反馈学生注意力更集中。……' },
  ],
  options: options(
    ['A', 'It is a habit that takes years to build.'],
    ['B', 'However, some students find it hard to concentrate.'],
    ['C', GAP_OPTION_C],
    ['D', 'For example, many students prefer screens to paper.'],
    ['E', 'They also learn to share ideas with classmates.'],
    ['F', GAP_OPTION_F],
    ['G', GAP_OPTION_G],
  ),
  gaps: [
    {
      id: 'gap-1',
      number: '36',
      answer: 'C',
      cohesionSignals: ['however', 'moreover'],
      knowledgeTag: 'discourse_cohesion',
      analysis: '前句说阅读好处明显，后句说学生仍喜欢屏幕，需要转折衔接。',
    },
    {
      id: 'gap-2',
      number: '37',
      answer: 'E',
      cohesionSignals: ['in addition', 'therefore'],
      knowledgeTag: 'discourse_cohesion',
      analysis: '本段继续列举课堂变化，E 项 "They also..." 与前句衔接。',
    },
    {
      id: 'gap-3',
      number: '38',
      answer: 'F',
      cohesionSignals: ['therefore', 'as a result'],
      knowledgeTag: 'discourse_cohesion',
      analysis: '前句说学校保留阅读时间，F 项说明结果：图书馆每天下午开放。',
    },
    {
      id: 'gap-4',
      number: '39',
      answer: 'G',
      cohesionSignals: [],
      knowledgeTag: 'discourse_cohesion',
      analysis: '末句补充活动，G 项 "They also invite parents..." 收束本段。',
    },
  ],
});
