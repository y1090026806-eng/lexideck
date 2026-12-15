import { InlineFillBlockSchema } from '../../core/schema/material';

export const FILL_P1 = 'She {{36}} to school yesterday, and she {{37}} happy.';
export const FILL_P2 = 'The teacher asked her {{38}} the homework on time.';
export const FILL_P3 = 'Everyone {{39}} proud of her.';

/** Plain texts rendered by the fill views: every gap becomes `____`. */
export const FILL_P1_PLAIN = 'She ____ to school yesterday, and she ____ happy.';
export const FILL_P2_PLAIN = 'The teacher asked her ____ the homework on time.';
export const FILL_P3_PLAIN = 'Everyone ____ proud of her.';

/** Inline-fill fixture: blanks 36-39, unrated fill-b4, three paragraphs. */
export const fillBlock = InlineFillBlockSchema.parse({
  id: 'fill-block-1',
  type: 'inline_fill',
  title: '语法填空：A Morning Routine',
  subtitle: 'Unit 3 语法填空',
  paragraphs: [
    { id: 'p1', en: FILL_P1, zh: '她昨天步行去上学，而且她很高兴。' },
    { id: 'p2', en: FILL_P2, zh: '老师让她按时交作业。' },
    { id: 'p3', en: FILL_P3, zh: '大家都为她感到骄傲。' },
  ],
  blanks: [
    {
      id: 'fill-b1',
      number: '36',
      hint: 'walk',
      acceptedAnswers: ['walked'],
      knowledgeTag: 'grammar_tense',
      analysis: 'yesterday 提示一般过去时，walk 的过去式为 walked。',
    },
    {
      id: 'fill-b2',
      number: '37',
      hint: 'be',
      acceptedAnswers: ['was', 'felt'],
      knowledgeTag: 'grammar_tense',
      analysis: '主语 she 为第三人称单数，be 动词用 was。',
    },
    {
      id: 'fill-b3',
      number: '38',
      hint: 'hand in',
      acceptedAnswers: ['to hand in', 'to hand'],
      knowledgeTag: 'grammar_non_finite',
      analysis: 'ask sb. to do sth. 结构中用动词不定式。',
    },
    {
      id: 'fill-b4',
      number: '39',
      hint: 'be',
      acceptedAnswers: ['was'],
      knowledgeTag: 'grammar_tense',
      analysis: 'Everyone 作主语视为第三人称单数，be 动词用 was。',
    },
  ],
});
